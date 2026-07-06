/**
 * Extract the server error field from an axios-style error.
 * May be an i18n key (e.g. `auth.passwordWeak`) or a dynamic third-party message.
 */
export function extractApiErrorKey(err: unknown): string | null {
  const fromResponse = (err as { response?: { data?: { error?: unknown } } })?.response?.data?.error;
  if (typeof fromResponse === 'string' && fromResponse.trim()) return fromResponse;
  if (err instanceof Error && err.message.trim()) return err.message;
  return null;
}

export function extractApiErrorParams(err: unknown): Record<string, string | number> | undefined {
  const params = (err as { response?: { data?: { params?: Record<string, unknown> } } })?.response?.data?.params;
  if (!params || typeof params !== 'object') return undefined;
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(params)) {
    if (typeof v === 'string' || typeof v === 'number') out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

function looksLikeI18nKey(key: string): boolean {
  return key.includes('.') && !key.includes(' ');
}

/** Legacy: raw error string without translation. Prefer getTranslatedApiErrorMessage. */
export function getApiErrorMessage(err: unknown, fallback: string): string {
  return extractApiErrorKey(err) ?? fallback;
}

/** Resolve API errors via t(); server should return i18n keys in `{ error }`. */
export function getTranslatedApiErrorMessage(
  t: (key: string, params?: Record<string, string | number>) => string,
  err: unknown,
  fallbackKey: string,
): string {
  const key = extractApiErrorKey(err);
  if (key) {
    if (!looksLikeI18nKey(key)) return key;
    const params = extractApiErrorParams(err);
    const translated = t(key, params);
    if (translated && translated !== key) return translated;
  }
  return t(fallbackKey);
}
