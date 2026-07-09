import { Injectable } from '@nestjs/common';
import {
  trekPlanSchema,
  validateTrekPlanBusinessRules,
  type TravelPlanChatRequest,
  type TravelPlanSseEvent,
  UPDATE_TRAVEL_PLAN_TOOL,
  TRAVEL_PLAN_SYSTEM_PROMPT,
  TRAVEL_PLAN_RESEARCH_FIRST_ADDENDUM,
  userMessageHasTripDates,
  formatTrekPlanValidationError,
} from '@trek/shared';
import { resolveLlmConfig } from '../llm-parse/llm-config.resolver';
import { isTravelPlanAiEnabled } from '../../services/adminService';
import { hasEnabledMcpServer } from '../../services/aiPlanningMcpService';
import { isDemoUser } from '../../services/authService';
import {
  chatCompletionStream,
  type ChatMessage,
  type ToolCall,
} from '../collab-ai/collab-ai-chat.client';
import {
  aggregateMcpTools,
  executeMcpTool,
  UPDATE_TRAVEL_PLAN_TOOL_DEF,
} from '../../services/mcpToolBridge';
import { hasExternalSearchMcp } from '../../services/aiPlanningMcpService';
import type { AiToolDefinition } from '../collab-ai/collab-ai-tools';

const BASE_MAX_ROUNDS = 8;
const LONG_TRIP_MAX_ROUNDS = 10;

function tripDayCountFromPlanOrMessage(draftPlan: TravelPlanChatRequest['draftPlan'], lastUser: string): number {
  if (draftPlan?.days?.length) return draftPlan.days.length;
  const m = lastUser.match(/(\d{4})-?(\d{2})-?(\d{2}).*?(\d{4})-?(\d{2})-?(\d{2})/);
  if (!m) return 0;
  const s = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
  const e = new Date(`${m[4]}-${m[5]}-${m[6]}T00:00:00Z`);
  return Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
}

function toolsForRound(allTools: AiToolDefinition[], round: number, maxRounds: number): AiToolDefinition[] {
  if (round >= maxRounds - 2) return [UPDATE_TRAVEL_PLAN_TOOL_DEF];
  return allTools;
}

function formatToolLabel(name: string, args: Record<string, unknown>): string {
  if (name === UPDATE_TRAVEL_PLAN_TOOL) return 'travelPlan.tool.planUpdated';
  const short = name.includes('::') ? name.split('::').pop()! : name;
  const q = args.query ?? args.q ?? args.name ?? args.city ?? args.from ?? args.to;
  const keys: Record<string, string> = {
    search_place: 'travelPlan.tool.searchPlace',
    search_airports: 'travelPlan.tool.searchAirports',
    get_weather: 'travelPlan.tool.getWeather',
    get_detailed_weather: 'travelPlan.tool.getWeather',
    search_rail_journeys: 'travelPlan.tool.searchRail',
    web_search: 'travelPlan.tool.webSearch',
    brave_web_search: 'travelPlan.tool.webSearch',
    search: 'travelPlan.tool.webSearch',
  };
  const base = keys[short] ?? short;
  return q ? `${base}: ${String(q).slice(0, 40)}` : base;
}

@Injectable()
export class TravelPlanChatService {
  isAvailable(userId: number): boolean {
    return isTravelPlanAiEnabled()
      && resolveLlmConfig(userId) !== null
      && hasEnabledMcpServer(userId);
  }

  async *streamChat(
    userId: number,
    body: TravelPlanChatRequest,
    signal?: AbortSignal,
  ): AsyncGenerator<TravelPlanSseEvent> {
    if (isDemoUser(userId)) {
      yield { type: 'error', error: 'common.demoUploadsDisabled' };
      return;
    }
    if (!isTravelPlanAiEnabled()) {
      yield { type: 'error', error: 'travelPlan.notEnabled' };
      return;
    }

    const config = resolveLlmConfig(userId);
    if (!config) {
      yield { type: 'error', error: 'travelPlan.notConfigured' };
      return;
    }
    if (config.provider === 'anthropic') {
      yield { type: 'error', error: 'travelPlan.anthropicUnsupported' };
      return;
    }

    let mcpTools: AiToolDefinition[];
    try {
      mcpTools = await aggregateMcpTools(userId);
    } catch {
      yield { type: 'error', error: 'travelPlan.mcpToolsFailed' };
      return;
    }

    const lastUser = body.messages.filter(m => m.role === 'user').pop()?.content ?? '';
    const dayCount = tripDayCountFromPlanOrMessage(body.draftPlan, lastUser);
    const maxRounds = dayCount >= 7 ? LONG_TRIP_MAX_ROUNDS : BASE_MAX_ROUNDS;
    const researchFirst = !body.draftPlan && userMessageHasTripDates(lastUser);
    const externalSearch = hasExternalSearchMcp(userId);

    let systemPrompt = TRAVEL_PLAN_SYSTEM_PROMPT;
    if (researchFirst) systemPrompt += TRAVEL_PLAN_RESEARCH_FIRST_ADDENDUM;
    if (!externalSearch) {
      systemPrompt += '\n\nNote: No external web-search MCP configured — all transport must use data_status "estimated" with source_note.';
    }

    const chatMessages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      ...body.messages.map(m => ({ role: m.role, content: m.content })),
    ];
    if (body.draftPlan) {
      chatMessages.push({
        role: 'system',
        content: `Current draft plan JSON:\n${JSON.stringify(body.draftPlan)}`,
      });
    }

    let draftPlan = body.draftPlan;
    const isNewPlanRequest = !body.draftPlan;
    const warnings: string[] = [];
    if (!externalSearch) {
      warnings.push('travelPlan.preview.noExternalSearch');
    }

    let suppressDelta = !draftPlan;
    let round = 0;
    let content = '';
    let planPublished = false;
    let breakAfterTools = false;

    yield { type: 'status', phase: 'analyzing' };

    while (round < maxRounds) {
      if (signal?.aborted) return;
      round++;
      yield { type: 'status', phase: 'round', round, maxRounds };
      const roundTools = toolsForRound(mcpTools, round, maxRounds);
      let toolCalls: ToolCall[] = [];

      for await (const ev of chatCompletionStream(config, chatMessages, roundTools, {
        signal,
        tokenScenario: 'travelPlan',
      })) {
        if (signal?.aborted) return;
        if (ev.type === 'delta') {
          content += ev.text;
          if (!suppressDelta) yield { type: 'delta', text: ev.text };
        } else if (ev.type === 'done') {
          content = ev.content || content;
          toolCalls = ev.toolCalls;
        }
      }

      if (signal?.aborted) return;

      if (!toolCalls.length) {
        if (content.trim()) {
          chatMessages.push({ role: 'assistant', content });
        }
        break;
      }

      chatMessages.push({
        role: 'assistant',
        content: content || '',
        ...({
          tool_calls: toolCalls.map(tc => ({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
          })),
        } as object),
      } as ChatMessage);

      for (const tc of toolCalls) {
        if (signal?.aborted) return;
        const label = formatToolLabel(tc.name, tc.arguments);
        yield { type: 'tool', name: tc.name, status: 'running', label };

        if (tc.name === UPDATE_TRAVEL_PLAN_TOOL) {
          const rawPlan = tc.arguments.plan;
          const parsed = trekPlanSchema.safeParse(rawPlan);
          if (!parsed.success) {
            const formatted = formatTrekPlanValidationError(parsed.error);
            const errMsg = JSON.stringify(formatted);
            chatMessages.push({
              role: 'tool',
              tool_call_id: tc.id,
              name: tc.name,
              content: errMsg,
            });
            yield { type: 'tool', name: tc.name, status: 'error', label };
            continue;
          }
          const bizErr = validateTrekPlanBusinessRules(parsed.data);
          if (bizErr) {
            chatMessages.push({
              role: 'tool',
              tool_call_id: tc.id,
              name: tc.name,
              content: JSON.stringify({ error: bizErr, issues: [{ path: 'plan', message: bizErr }] }),
            });
            yield { type: 'tool', name: tc.name, status: 'error', label };
            continue;
          }
          draftPlan = parsed.data;
          suppressDelta = false;
          yield { type: 'tool', name: tc.name, status: 'done', label };
          yield { type: 'plan', plan: draftPlan, warnings: warnings.length ? warnings : undefined };
          chatMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            name: tc.name,
            content: JSON.stringify({ ok: true, message: 'Plan saved to preview.' }),
          });
          planPublished = true;
          if (isNewPlanRequest) breakAfterTools = true;
          continue;
        }

        try {
          const result = await executeMcpTool(userId, tc.name, tc.arguments);
          chatMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            name: tc.name,
            content: result,
          });
          yield { type: 'tool', name: tc.name, status: 'done', label };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          chatMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            name: tc.name,
            content: JSON.stringify({ error: msg }),
          });
          yield { type: 'tool', name: tc.name, status: 'error', label };
        }
      }

      if (breakAfterTools) break;

      content = '';
      if (draftPlan && round >= maxRounds - 1) break;
    }

    if (!draftPlan) {
      if (content.trim()) {
        if (suppressDelta) yield { type: 'delta', text: content };
      } else {
        yield { type: 'error', error: 'travelPlan.noPlanGenerated' };
      }
    }
    yield { type: 'done' };
  }
}
