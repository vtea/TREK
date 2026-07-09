import { Injectable } from '@nestjs/common';
import type { CollabAiAction, CollabAiChatRequest } from '@trek/shared';
import { resolveLlmConfig } from '../llm-parse/llm-config.resolver';
import { isCollabAiEnabled } from '../../services/adminService';
import {
  createMessage,
  deleteMessage,
  getTrekBotUserId,
  listMessages,
} from '../../services/collabService';
import { buildTripContext, COLLAB_AI_SYSTEM_PROMPT } from './collab-ai-context';
import { chatCompletion, chatCompletionStream, type ChatMessage } from './collab-ai-chat.client';
import { COLLAB_AI_TOOLS, executeCollabAiTool } from './collab-ai-tools';
import { formatLlmErrorEvent } from './collab-ai-errors';

export {
  extractLlmErrorDetail,
  formatLlmErrorEvent,
  logLlmFailure,
  mapLlmError,
} from './collab-ai-errors';

const MAX_TOOL_ROUNDS = 5;
const HISTORY_LIMIT = 10;

/** Tools for every round except the last (forces a final text reply). Always-on — no keyword gate. */
export function toolsForRound(round: number, maxRounds = MAX_TOOL_ROUNDS) {
  return round === maxRounds - 1 ? undefined : COLLAB_AI_TOOLS;
}

export type AiStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'tool'; name: string; status: 'running' | 'done'; label?: string; error?: boolean }
  | { type: 'done'; userMessage: unknown; aiMessage: unknown }
  | { type: 'error'; error: string; detail?: string };

@Injectable()
export class CollabAiService {
  isAvailable(userId: number): boolean {
    return isCollabAiEnabled() && resolveLlmConfig(userId) !== null;
  }

  private buildHistory(tripId: number, userId: number, visibility: 'team' | 'private'): ChatMessage[] {
    const filter = visibility === 'private' ? 'private' as const : 'team' as const;
    const all = listMessages(tripId, undefined, userId, filter);
    const relevant = all.filter(m => {
      if (visibility === 'private') {
        return m.source === 'ai' || m.source === 'human';
      }
      return m.source === 'ai' || (m.source === 'human' && m.visibility !== 'private');
    });
    const recent = relevant.slice(-HISTORY_LIMIT);
    return recent.map(m => ({
      role: m.source === 'ai' ? 'assistant' as const : 'user' as const,
      content: m.text,
    }));
  }

  async *chatStream(
    tripId: number,
    userId: number,
    body: CollabAiChatRequest,
    signal?: AbortSignal,
  ): AsyncGenerator<AiStreamEvent> {
    const abortIfNeeded = () => {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    };
    if (!isCollabAiEnabled()) {
      yield { type: 'error', error: 'collab.ai.notEnabled' };
      return;
    }
    const config = resolveLlmConfig(userId);
    if (!config) {
      yield { type: 'error', error: 'collab.ai.notConfigured' };
      return;
    }
    if (config.provider === 'anthropic') {
      yield { type: 'error', error: 'collab.ai.anthropicUnsupported' };
      return;
    }

    const visibility = body.visibility;
    const text = body.text.trim();
    const tripContext = buildTripContext(tripId);
    const botId = getTrekBotUserId();

    const history = this.buildHistory(tripId, userId, visibility);
    const messages: ChatMessage[] = [
      { role: 'system', content: `${COLLAB_AI_SYSTEM_PROMPT}\n\n--- Trip Context ---\n${tripContext}` },
      ...history,
      { role: 'user', content: text },
    ];

    const actions: CollabAiAction[] = [];
    let finalContent = '';
    let emptyStreamFallbackAttempted = false;

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      abortIfNeeded();
      let content = '';
      let toolCalls: { id: string; name: string; arguments: Record<string, unknown> }[] = [];
      const roundTools = toolsForRound(round);

      if (round === 0) {
        try {
          for await (const ev of chatCompletionStream(config, messages, roundTools, { signal })) {
            if (ev.type === 'delta') {
              content += ev.text;
              yield { type: 'delta', text: ev.text };
            } else if (ev.type === 'done') {
              content = ev.content || content;
              toolCalls = ev.toolCalls;
            }
          }
        } catch (err) {
          if (signal?.aborted) return;
          yield formatLlmErrorEvent(err, `stream round ${round}`);
          return;
        }

        if (!toolCalls.length && !content.trim() && !emptyStreamFallbackAttempted) {
          emptyStreamFallbackAttempted = true;
          try {
            const fallback = await chatCompletion(config, messages, COLLAB_AI_TOOLS, { signal });
            content = fallback.content;
            toolCalls = fallback.toolCalls;
            if (content) yield { type: 'delta', text: content };
          } catch (err) {
            if (signal?.aborted) return;
            yield formatLlmErrorEvent(err, 'empty-stream fallback');
            return;
          }
        }
      } else {
        try {
          const result = await chatCompletion(config, messages, roundTools, { signal });
          content = result.content;
          toolCalls = result.toolCalls;
          if (content) yield { type: 'delta', text: content };
        } catch (err) {
          if (signal?.aborted) return;
          yield formatLlmErrorEvent(err, `completion round ${round}`);
          return;
        }
      }

      if (!toolCalls.length) {
        finalContent = content;
        break;
      }

      messages.push({
        role: 'assistant',
        content: content || null,
        ...({
          tool_calls: toolCalls.map(tc => ({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
          })),
        } as object),
      } as ChatMessage);

      for (const tc of toolCalls) {
        yield { type: 'tool', name: tc.name, status: 'running' };
        const { result, action } = await executeCollabAiTool(tc.name, tc.arguments, userId, tripId, {
          broadcast: visibility !== 'private',
        });
        if (action) {
          actions.push(action);
          yield { type: 'tool', name: tc.name, status: 'done', label: action.label };
        } else {
          yield { type: 'tool', name: tc.name, status: 'done', label: '', error: true };
        }
        messages.push({
          role: 'tool',
          content: JSON.stringify(result),
          tool_call_id: tc.id,
          name: tc.name,
        });
      }
    }

    if (!finalContent.trim()) {
      const errKey = actions.length ? 'collab.ai.partialComplete' : 'collab.ai.failed';
      console.error(
        `[collab-ai] empty final reply trip=${tripId} user=${userId} actions=${actions.length} key=${errKey}`,
      );
      yield { type: 'error', error: errKey };
      return;
    }

    const userResult = createMessage(tripId, userId, text, body.reply_to ?? null, {
      source: 'human',
      visibility,
      ai_requester_id: visibility === 'private' ? userId : null,
    });
    if (userResult.error || !userResult.message) {
      yield { type: 'error', error: userResult.error || 'common.error' };
      return;
    }

    const aiResult = createMessage(tripId, botId, finalContent, userResult.message.id, {
      source: 'ai',
      visibility,
      ai_requester_id: visibility === 'private' ? userId : null,
      ai_actions: actions.length ? actions : null,
    });

    if (!aiResult.message) {
      deleteMessage(tripId, userResult.message.id, userId);
      yield { type: 'error', error: 'common.error' };
      return;
    }

    yield {
      type: 'done',
      userMessage: userResult.message,
      aiMessage: aiResult.message,
    };
  }
}
