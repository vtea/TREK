import { normalizeOpenAiBaseUrl, isHtmlLlmResponse, LLM_BAD_BASE_URL, type ResolvedLlmConfig } from '../../services/llmConfig';
import {
  buildChatCompletionExtras,
  buildOutputTokenParams,
  defaultMaxTokensForModel,
  resolveMaxTokens,
  type LlmTokenScenario,
} from '../../services/llmTokenParams';
import { safeFetchLlm } from '../../utils/ssrfGuard';
import type { AiToolDefinition } from './collab-ai-tools';
import { toOpenAiTools } from './collab-ai-tools';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_call_id?: string;
  name?: string;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

const TIMEOUT_MS = 120_000;

/** Hard cap for Collab chat — huge admin maxTokens (e.g. 128k) inflate gateway pre-charge. */
const COLLAB_MAX_TOKENS_CAP = 16_384;

function tokenParams(config: ResolvedLlmConfig, scenario: LlmTokenScenario = 'collab') {
  let max = resolveMaxTokens(config, defaultMaxTokensForModel(config.model, scenario));
  if (scenario === 'collab') max = Math.min(max, COLLAB_MAX_TOKENS_CAP);
  return buildOutputTokenParams(config.model, max);
}

function buildRequestBody(
  config: ResolvedLlmConfig,
  messages: ChatMessage[],
  tools: AiToolDefinition[] | undefined,
  stream: boolean,
  tokenScenario: LlmTokenScenario = 'collab',
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: config.model,
    ...tokenParams(config, tokenScenario),
    ...buildChatCompletionExtras(config.model),
    messages,
  };
  if (stream) body.stream = true;
  if (tools?.length) {
    body.tools = toOpenAiTools(tools);
    body.tool_choice = 'auto';
  }
  return body;
}

export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'tool_start'; name: string }
  | {
      type: 'done';
      content: string;
      toolCalls: ToolCall[];
      finishReason?: string | null;
      reasoningChars?: number;
    };

type StreamChoice = {
  delta?: {
    content?: string;
    reasoning_content?: string;
    reasoning?: string;
    tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[];
  };
  message?: { content?: string | null };
  finish_reason?: string | null;
};

function applyMessageContent(content: string, messageContent: string | null | undefined): string {
  if (typeof messageContent !== 'string' || !messageContent) return content;
  if (!content || messageContent.length > content.length) return messageContent;
  return content;
}

function parseStreamChoice(
  choice: StreamChoice | undefined,
  state: {
    content: string;
    reasoningChars: number;
    finishReason: string | null;
    toolCalls: Record<number, ToolCall & { _args?: string }>;
  },
): { deltaText?: string } {
  if (!choice) return {};

  if (choice.finish_reason) state.finishReason = choice.finish_reason;

  const delta = choice.delta;
  if (delta?.reasoning_content) state.reasoningChars += delta.reasoning_content.length;
  if (delta?.reasoning) state.reasoningChars += delta.reasoning.length;

  state.content = applyMessageContent(state.content, choice.message?.content);

  let deltaText: string | undefined;
  if (delta?.content) {
    state.content += delta.content;
    deltaText = delta.content;
  }

  if (delta?.tool_calls) {
    for (const tc of delta.tool_calls) {
      const idx = tc.index ?? 0;
      if (!state.toolCalls[idx]) state.toolCalls[idx] = { id: tc.id || '', name: '', arguments: {} };
      if (tc.id) state.toolCalls[idx].id = tc.id;
      if (tc.function?.name) state.toolCalls[idx].name = tc.function.name;
      if (tc.function?.arguments) {
        const prev = state.toolCalls[idx]._args || '';
        state.toolCalls[idx]._args = prev + tc.function.arguments;
      }
    }
  }

  return { deltaText };
}

/** Non-streaming chat completion with optional tools (OpenAI-compatible). */
export async function chatCompletion(
  config: ResolvedLlmConfig,
  messages: ChatMessage[],
  tools?: AiToolDefinition[],
  options?: { signal?: AbortSignal; tokenScenario?: LlmTokenScenario },
): Promise<{ content: string; toolCalls: ToolCall[] }> {
  const base = normalizeOpenAiBaseUrl(config.baseUrl);
  const url = `${base}/chat/completions`;
  const body = buildRequestBody(config, messages, tools, false, options?.tokenScenario);

  const controller = new AbortController();
  if (options?.signal) {
    if (options.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    options.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await safeFetchLlm(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`LLM request failed (${res.status}): ${detail.slice(0, 300)}`);
  }

  const raw = await res.text();
  if (isHtmlLlmResponse(res.headers.get('content-type'), raw)) {
    throw new Error(LLM_BAD_BASE_URL);
  }

  let data: {
    choices?: {
      message?: {
        content?: string | null;
        tool_calls?: { id: string; function: { name: string; arguments: string } }[];
      };
      finish_reason?: string | null;
    }[];
  };
  try {
    data = JSON.parse(raw) as typeof data;
  } catch {
    throw new Error(LLM_BAD_BASE_URL);
  }

  const choice = data.choices?.[0];
  const message = choice?.message;
  const toolCalls: ToolCall[] = (message?.tool_calls || []).map(tc => ({
    id: tc.id,
    name: tc.function.name,
    arguments: parseToolArgs(tc.function.arguments),
  }));

  const content = typeof message?.content === 'string' ? message.content : '';
  if (choice?.finish_reason === 'length' && !content.trim() && !toolCalls.length) {
    throw new Error('collab.ai.maxTokensTooLow');
  }

  return { content, toolCalls };
}

/** Streaming chat completion — yields text deltas; tool calls collected at end. */
export async function* chatCompletionStream(
  config: ResolvedLlmConfig,
  messages: ChatMessage[],
  tools?: AiToolDefinition[],
  options?: { signal?: AbortSignal; tokenScenario?: LlmTokenScenario },
): AsyncGenerator<StreamEvent> {
  const base = normalizeOpenAiBaseUrl(config.baseUrl);
  const url = `${base}/chat/completions`;
  const body = buildRequestBody(config, messages, tools, true, options?.tokenScenario);

  const controller = new AbortController();
  if (options?.signal) {
    if (options.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    options.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await safeFetchLlm(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => '');
    throw new Error(`LLM request failed (${res.status}): ${detail.slice(0, 300)}`);
  }

  const ct = res.headers.get('content-type');
  if (isHtmlLlmResponse(ct, '')) {
    await res.body.cancel().catch(() => {});
    throw new Error(LLM_BAD_BASE_URL);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const peek = await reader.read();
  if (peek.done) {
    reader.releaseLock();
    throw new Error(LLM_BAD_BASE_URL);
  }
  buffer += decoder.decode(peek.value, { stream: true });
  if (isHtmlLlmResponse(ct, buffer)) {
    reader.releaseLock();
    throw new Error(LLM_BAD_BASE_URL);
  }
  const state = {
    content: '',
    reasoningChars: 0,
    finishReason: null as string | null,
    toolCalls: {} as Record<number, ToolCall & { _args?: string }>,
  };
  let firstChunk: string | null = null;
  let lastChunk: string | null = null;

  const processSseLines = function* (lines: string[]): Generator<{ type: 'delta'; text: string }> {
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') continue;
      if (firstChunk === null) firstChunk = payload;
      lastChunk = payload;

      let parsed: { choices?: StreamChoice[] };
      try {
        parsed = JSON.parse(payload);
      } catch {
        continue;
      }

      const { deltaText } = parseStreamChoice(parsed.choices?.[0], state);
      if (deltaText) yield { type: 'delta', text: deltaText };
    }
  };

  const flushBuffer = function* (): Generator<{ type: 'delta'; text: string }> {
    if (!buffer) return;
    const trailing = buffer;
    buffer = '';
    yield* processSseLines(trailing.split('\n'));
  };

  try {
    {
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      yield* processSseLines(lines);
    }
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      yield* processSseLines(lines);
    }
    yield* flushBuffer();
  } finally {
    reader.releaseLock();
  }

  const finalToolCalls = Object.values(state.toolCalls).map(tc => {
    const raw = tc._args || '{}';
    return { id: tc.id, name: tc.name, arguments: parseToolArgs(raw) };
  });

  // Reasoning-only / truncated streams often leave visible content empty.
  // Map those to maxTokensTooLow so the UI points at the token budget instead of a generic failure.
  if (!state.content.trim() && !finalToolCalls.length
    && (state.finishReason === 'length' || state.reasoningChars > 0)) {
    const debug = `reasoningChars=${state.reasoningChars} finish=${state.finishReason} first=${firstChunk?.slice(0, 120)} last=${lastChunk?.slice(0, 120)}`;
    throw new Error(`collab.ai.maxTokensTooLow (${debug})`);
  }

  yield {
    type: 'done',
    content: state.content,
    toolCalls: finalToolCalls,
    finishReason: state.finishReason,
    reasoningChars: state.reasoningChars,
  };
}

function parseToolArgs(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw || '{}') as Record<string, unknown>;
  } catch {
    return {};
  }
}
