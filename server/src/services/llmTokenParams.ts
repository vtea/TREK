import type { ResolvedLlmConfig } from './llmConfig';

/** Default max output tokens per use-case when config omits maxTokens. */
export const LLM_MAX_TOKENS_DEFAULTS = {
  test: 64,
  collab: 2048,
  parse: 4096,
  travelPlan: 16384,
} as const;

export type LlmTokenScenario = keyof typeof LLM_MAX_TOKENS_DEFAULTS;

/**
 * OpenAI gpt-5 / o-series — these expect `max_completion_tokens` and accept
 * `reasoning_effort: 'none'` (supported: none|low|medium|high|xhigh; not `minimal`).
 * Do not apply these params to DeepSeek/other OpenAI-compatible reasoners.
 */
export function isOpenAiReasoningModel(model: string): boolean {
  const m = model.trim().toLowerCase();
  return /^gpt-5/.test(m) || /^o[0-9]/.test(m);
}

/** Any reasoning / thinking model (OpenAI + DeepSeek-R1 / *-reasoner / *-r1*). */
export function isReasoningModel(model: string): boolean {
  const m = model.trim().toLowerCase();
  return (
    isOpenAiReasoningModel(model)
    || m.includes('reasoning')
    || m.includes('reasoner')
    || m.includes('deepseek-r1')
    || /-r1(?:$|[-_/])/.test(m)
  );
}

/** Pick the OpenAI-compatible output token parameter name for the model. */
export function buildOutputTokenParams(
  model: string,
  maxTokens: number,
): { max_tokens?: number; max_completion_tokens?: number } {
  const n = Math.max(1, Math.floor(maxTokens));
  if (isOpenAiReasoningModel(model)) return { max_completion_tokens: n };
  return { max_tokens: n };
}

/** Scenario default; reasoning models use a higher collab budget. */
export function defaultMaxTokensForModel(
  model: string,
  scenario: keyof typeof LLM_MAX_TOKENS_DEFAULTS,
): number {
  if (scenario === 'collab' && isReasoningModel(model)) return 8192;
  if (scenario === 'travelPlan' && isReasoningModel(model)) return 16384;
  return LLM_MAX_TOKENS_DEFAULTS[scenario];
}

/** Resolved config maxTokens wins; otherwise use the scenario fallback. */
export function resolveMaxTokens(
  config: Pick<ResolvedLlmConfig, 'maxTokens'>,
  fallback: number,
): number {
  if (typeof config.maxTokens === 'number' && Number.isFinite(config.maxTokens) && config.maxTokens > 0) {
    return Math.floor(config.maxTokens);
  }
  return fallback;
}

/**
 * Extra chat-completion fields.
 * - OpenAI reasoning: `reasoning_effort: none` (no temperature).
 * - Other reasoners (DeepSeek etc.): omit both — they reject OpenAI effort
 *   values and ignore temperature in thinking mode.
 * - Normal chat models: temperature 0.4.
 */
export function buildChatCompletionExtras(model: string): Record<string, unknown> {
  if (isOpenAiReasoningModel(model)) return { reasoning_effort: 'none' };
  if (isReasoningModel(model)) return {};
  return { temperature: 0.4 };
}

/** Map upstream body text mentioning output limits to an i18n key. */
export function mapMaxTokensError(detail: string): string | null {
  const lower = detail.toLowerCase();
  if (
    lower.includes('max_tokens')
    || lower.includes('max_completion_tokens')
    || lower.includes('output limit was reached')
    || lower.includes('model output limit')
  ) {
    return 'collab.ai.maxTokensTooLow';
  }
  return null;
}
