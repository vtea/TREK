/**
 * Trim and strip trailing slashes from an OpenAI-compatible API base URL.
 * Does not modify the path — enter the exact prefix your provider expects
 * (e.g. `https://host/v1` or `https://host` if completions live at `/chat/completions`).
 */
export function normalizeOpenAiBaseUrl(
  baseUrl: string | undefined,
  defaultUrl = 'https://api.openai.com/v1',
): string {
  return (baseUrl?.trim() || defaultUrl).replace(/\/+$/, '');
}
