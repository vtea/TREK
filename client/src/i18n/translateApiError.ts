import { extractApiErrorKey, extractApiErrorParams, getTranslatedApiErrorMessage as translateFromUtils } from '../utils/apiError';

/**
 * Resolve a server error whose message may be an i18n key.
 */
export function translateApiError(
  t: (key: string, params?: Record<string, string | number>) => string,
  err: unknown,
  fallbackKey: string,
): string {
  return translateFromUtils(t, err, fallbackKey);
}

export { extractApiErrorKey, extractApiErrorParams, getTranslatedApiErrorMessage } from '../utils/apiError';
