const DETAIL_MAX = 200;

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Map upstream body text mentioning output limits to an i18n key. */
function mapMaxTokensError(detail: string): string | null {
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

/** Strip provider body from `LLM request failed (N): …` for a safe UI detail. */
export function extractLlmErrorDetail(err: unknown): string | undefined {
  const msg = errMessage(err).trim();
  if (!msg) return undefined;
  if (msg.startsWith('collab.ai.')) return undefined;

  const llmMatch = msg.match(/^LLM request failed \(\d+\):\s*(.*)$/s);
  let detail = (llmMatch?.[1] ?? msg).trim();
  if (!detail) return undefined;

  // Drop AbortError noise; mapped keys already cover timeout.
  if (detail === 'Aborted' || detail === 'The operation was aborted.') return undefined;

  detail = detail.replace(/\s+/g, ' ');
  if (detail.length > DETAIL_MAX) detail = `${detail.slice(0, DETAIL_MAX)}…`;
  return detail || undefined;
}

export function mapLlmError(err: unknown): string {
  const msg = errMessage(err);
  const lower = msg.toLowerCase();
  const tokenErr = mapMaxTokensError(msg);
  if (tokenErr) return tokenErr;
  if (msg.includes('collab.ai.maxTokensTooLow')) return 'collab.ai.maxTokensTooLow';
  if (msg.includes('(401)')) return 'collab.ai.unauthorized';
  if (msg.includes('(403)')) return 'collab.ai.forbidden';
  if (msg.includes('(404)')) return 'collab.ai.badBaseUrl';
  if (msg.includes('(429)') || lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'collab.ai.rateLimited';
  }
  if (
    (err instanceof Error && err.name === 'AbortError')
    || lower.includes('aborterror')
    || lower.includes('the operation was aborted')
    || lower.includes('timed out')
    || lower.includes('timeout')
  ) {
    return 'collab.ai.timeout';
  }
  if (
    lower.includes('econnrefused')
    || lower.includes('enotfound')
    || lower.includes('econnreset')
    || lower.includes('enetunreach')
    || lower.includes('fetch failed')
    || lower.includes('network')
    || lower.includes('socket hang up')
  ) {
    return 'collab.ai.unreachable';
  }
  if (msg.startsWith('collab.ai.')) return msg;
  return 'collab.ai.failed';
}

export function logLlmFailure(context: string, err: unknown): void {
  const msg = errMessage(err);
  console.error(`[collab-ai] ${context}: ${msg.slice(0, 500)}`);
}

/** Map + log an LLM failure; optionally attach a short safe provider detail for the UI. */
export function formatLlmErrorEvent(err: unknown, context = 'LLM request failed'): {
  type: 'error';
  error: string;
  detail?: string;
} {
  logLlmFailure(context, err);
  const error = mapLlmError(err);
  const detail = extractLlmErrorDetail(err);
  return detail ? { type: 'error', error, detail } : { type: 'error', error };
}
