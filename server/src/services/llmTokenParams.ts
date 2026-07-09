import type { ResolvedLlmConfig } from './llmConfig';

/** Default max output tokens per use-case when config omits maxTokens. */
export const LLM_MAX_TOKENS_DEFAULTS = {
  test: 64,
  collab: 2048,
  parse: 4096,
  travelPlan: 16384,
} as const;

export type LlmTokenScenario = keyof typeof LLM_MAX_TOKENS_DEFAULTS;

/** gpt-5 / o-series and similar reasoning models expect max_completion_tokens. */
export function isReasoningModel(model: string): boolean {
  const m = model.trim().toLowerCase();
  return /^gpt-5/.test(m) || /^o[0-9]/.test(m) || m.includes('reasoning');
}

/** Pick the OpenAI-compatible output token parameter name for the model. */
export function buildOutputTokenParams(
  model: string,
  maxTokens: number,
): { max_tokens?: number; max_completion_tokens?: number } {
  const n = Math.max(1, Math.floor(maxTokens));
  if (isReasoningModel(model)) return { max_completion_tokens: n };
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

/** Reasoning models: minimal effort, no temperature. Others: temperature 0.4. */
export function buildChatCompletionExtras(model: string): Record<string, unknown> {
  if (isReasoningModel(model)) return { reasoning_effort: 'minimal' };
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
