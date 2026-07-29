import { HttpException, Injectable } from '@nestjs/common';
import { db } from '../../db/database';
import { ADDON_IDS } from '../../addons';
import {
  decryptLlmApiKey,
  isHtmlLlmResponse,
  LLM_BAD_BASE_URL,
  MASKED_VALUE,
  normalizeOpenAiBaseUrl,
  type LlmProvider,
  type ResolvedLlmConfig,
} from '../../services/llmConfig';
import {
  buildOutputTokenParams,
  LLM_MAX_TOKENS_DEFAULTS,
  mapMaxTokensError,
  resolveMaxTokens,
} from '../../services/llmTokenParams';
import { LlmLocalService } from './llm-local.service';
import { safeFetchLlm } from '../../utils/ssrfGuard';

export interface LlmTestInput {
  provider?: string;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  maxTokens?: number;
}

export interface LlmTestResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
  detail?: string;
}

@Injectable()
export class LlmTestService {
  constructor(private readonly local: LlmLocalService) {}

  /** Resolve API key from request body, falling back to stored addon config when masked. */
  private resolveApiKey(incoming?: string): string | undefined {
    if (incoming && incoming !== MASKED_VALUE && incoming.trim()) return incoming.trim();
    const row = db.prepare('SELECT config FROM addons WHERE id = ?').get(ADDON_IDS.LLM_PARSING) as
      | { config?: string }
      | undefined;
    if (!row?.config) return undefined;
    try {
      const cfg = JSON.parse(row.config) as { apiKey?: unknown };
      return decryptLlmApiKey(cfg.apiKey);
    } catch {
      return undefined;
    }
  }

  private testConfig(input: LlmTestInput): Pick<ResolvedLlmConfig, 'model' | 'maxTokens'> {
    return {
      model: typeof input.model === 'string' ? input.model.trim() : '',
      maxTokens: typeof input.maxTokens === 'number' && input.maxTokens > 0 ? input.maxTokens : undefined,
    };
  }

  async test(input: LlmTestInput): Promise<LlmTestResult> {
    const provider = input.provider as LlmProvider | undefined;
    const model = typeof input.model === 'string' ? input.model.trim() : '';
    if (!provider || !['local', 'openai', 'anthropic'].includes(provider)) {
      throw new HttpException({ error: 'common.invalidRequest' }, 400);
    }
    if (!model) throw new HttpException({ error: 'common.modelRequired' }, 400);

    const apiKey = this.resolveApiKey(input.apiKey);
    const cfg = this.testConfig(input);
    const maxTokens = resolveMaxTokens(cfg, LLM_MAX_TOKENS_DEFAULTS.test);
    const start = Date.now();

    if (provider === 'local') {
      try {
        await this.local.listModels(input.baseUrl);
        return { ok: true, latencyMs: Date.now() - start };
      } catch (err) {
        if (err instanceof HttpException) {
          const body = err.getResponse() as { error?: string };
          return { ok: false, latencyMs: Date.now() - start, error: body.error ?? 'settings.localLlmUnreachable' };
        }
        return { ok: false, latencyMs: Date.now() - start, error: 'settings.localLlmUnreachable' };
      }
    }

    if (provider === 'anthropic') {
      const base = (input.baseUrl?.trim() || 'https://api.anthropic.com').replace(/\/+$/, '');
      const url = `${base}/v1/messages`;
      try {
        const res = await safeFetchLlm(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'anthropic-version': '2023-06-01',
            ...(apiKey ? { 'x-api-key': apiKey } : {}),
          },
          body: JSON.stringify({
            model,
            max_tokens: maxTokens,
            messages: [{ role: 'user', content: 'hi' }],
          }),
          signal: AbortSignal.timeout(30_000),
        });
        if (!res.ok) {
          const detail = await res.text().catch(() => '');
          const tokenErr = mapMaxTokensError(detail);
          return {
            ok: false,
            latencyMs: Date.now() - start,
            error: tokenErr ? 'admin.llm.test.maxTokensTooLow' : (res.status === 401 ? 'collab.ai.unauthorized' : 'admin.llm.test.failed'),
            detail: detail.slice(0, 200) || undefined,
          };
        }
        return { ok: true, latencyMs: Date.now() - start };
      } catch {
        return { ok: false, latencyMs: Date.now() - start, error: 'admin.llm.test.failed' };
      }
    }

    const base = normalizeOpenAiBaseUrl(input.baseUrl);
    const tokenBody = buildOutputTokenParams(model, maxTokens);
    try {
      const res = await safeFetchLlm(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model,
          ...tokenBody,
          messages: [{ role: 'user', content: 'hi' }],
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        const tokenErr = mapMaxTokensError(detail);
        const errKey =
          tokenErr ? 'admin.llm.test.maxTokensTooLow'
          : res.status === 401 ? 'collab.ai.unauthorized'
            : res.status === 404 ? 'collab.ai.badBaseUrl'
              : 'admin.llm.test.failed';
        return { ok: false, latencyMs: Date.now() - start, error: errKey, detail: detail.slice(0, 200) || undefined };
      }
      const raw = await res.text();
      if (isHtmlLlmResponse(res.headers.get('content-type'), raw)) {
        return { ok: false, latencyMs: Date.now() - start, error: LLM_BAD_BASE_URL };
      }
      try {
        JSON.parse(raw);
      } catch {
        return { ok: false, latencyMs: Date.now() - start, error: LLM_BAD_BASE_URL };
      }
      return { ok: true, latencyMs: Date.now() - start };
    } catch {
      return { ok: false, latencyMs: Date.now() - start, error: 'admin.llm.test.failed' };
    }
  }
}
