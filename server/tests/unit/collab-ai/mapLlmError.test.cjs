/**
 * Runnable with: node --test tests/unit/collab-ai/mapLlmError.test.cjs
 * Keep assertions aligned with src/nest/collab-ai/collab-ai-errors.ts
 * and src/services/llmTokenParams.ts (isReasoningModel).
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadTsModule(relPath) {
  const abs = path.resolve(__dirname, relPath);
  const source = fs.readFileSync(abs, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    fileName: abs,
  });
  const module = { exports: {} };
  const req = (id) => {
    if (id.startsWith('.')) {
      const resolved = path.resolve(path.dirname(abs), id.endsWith('.ts') ? id : `${id}.ts`);
      if (fs.existsSync(resolved)) return loadTsModule(path.relative(__dirname, resolved));
      const js = resolved.replace(/\.ts$/, '.js');
      if (fs.existsSync(js)) return require(js);
    }
    return require(id);
  };
  vm.runInNewContext(outputText, { module, exports: module.exports, require: req, console, Error, String, Number, Math, JSON, Date, RegExp });
  return module.exports;
}

const {
  mapLlmError,
  extractLlmErrorDetail,
  formatLlmErrorEvent,
} = loadTsModule('../../../src/nest/collab-ai/collab-ai-errors.ts');

const {
  isReasoningModel,
  buildOutputTokenParams,
  buildChatCompletionExtras,
  defaultMaxTokensForModel,
} = loadTsModule('../../../src/services/llmTokenParams.ts');

describe('mapLlmError', () => {
  it('maps 401 to unauthorized', () => {
    assert.equal(mapLlmError(new Error('LLM request failed (401): invalid_api_key')), 'collab.ai.unauthorized');
  });
  it('maps 403 to forbidden', () => {
    assert.equal(mapLlmError(new Error('LLM request failed (403): insufficient_quota')), 'collab.ai.forbidden');
  });
  it('maps 404 to badBaseUrl', () => {
    assert.equal(mapLlmError(new Error('LLM request failed (404): not found')), 'collab.ai.badBaseUrl');
  });
  it('maps 429 and rate-limit text to rateLimited', () => {
    assert.equal(mapLlmError(new Error('LLM request failed (429): too many requests')), 'collab.ai.rateLimited');
    assert.equal(mapLlmError(new Error('Rate limit exceeded')), 'collab.ai.rateLimited');
  });
  it('maps AbortError and timeout text to timeout', () => {
    const abort = new Error('Aborted');
    abort.name = 'AbortError';
    assert.equal(mapLlmError(abort), 'collab.ai.timeout');
    assert.equal(mapLlmError(new Error('Request timed out')), 'collab.ai.timeout');
  });
  it('maps network failures to unreachable', () => {
    assert.equal(mapLlmError(new Error('fetch failed')), 'collab.ai.unreachable');
    assert.equal(mapLlmError(new Error('connect ECONNREFUSED 127.0.0.1:11434')), 'collab.ai.unreachable');
    assert.equal(mapLlmError(new Error('getaddrinfo ENOTFOUND api.example.com')), 'collab.ai.unreachable');
  });
  it('maps max tokens errors', () => {
    assert.equal(mapLlmError(new Error('collab.ai.maxTokensTooLow (reasoningChars=0)')), 'collab.ai.maxTokensTooLow');
    assert.equal(mapLlmError(new Error('max_tokens is too low')), 'collab.ai.maxTokensTooLow');
  });
  it('passes through known collab.ai keys', () => {
    assert.equal(mapLlmError(new Error('collab.ai.anthropicUnsupported')), 'collab.ai.anthropicUnsupported');
  });
  it('falls back to failed for unmapped errors', () => {
    assert.equal(mapLlmError(new Error('LLM request failed (500): internal')), 'collab.ai.failed');
    assert.equal(mapLlmError(new Error('LLM request failed (400): model_not_found')), 'collab.ai.failed');
    assert.equal(mapLlmError('weird'), 'collab.ai.failed');
  });
});

describe('extractLlmErrorDetail / formatLlmErrorEvent', () => {
  it('extracts provider body after status', () => {
    assert.equal(
      extractLlmErrorDetail(new Error('LLM request failed (400): {"error":{"message":"model not found"}}')),
      '{"error":{"message":"model not found"}}',
    );
  });
  it('omits i18n keys and abort noise', () => {
    assert.equal(extractLlmErrorDetail(new Error('collab.ai.badBaseUrl')), undefined);
  });
  it('includes detail for generic LLM HTTP errors', () => {
    const event = formatLlmErrorEvent(new Error('LLM request failed (400): model xyz not found'), 'test');
    assert.equal(event.error, 'collab.ai.failed');
    assert.equal(event.detail, 'model xyz not found');
  });
});

describe('isReasoningModel', () => {
  it('detects gpt-5, o-series, and DeepSeek reasoners', () => {
    assert.equal(isReasoningModel('gpt-5'), true);
    assert.equal(isReasoningModel('o3-mini'), true);
    assert.equal(isReasoningModel('deepseek-reasoner'), true);
    assert.equal(isReasoningModel('deepseek-r1'), true);
    assert.equal(isReasoningModel('gpt-4o'), false);
    assert.equal(isReasoningModel('deepseek-chat'), false);
  });
  it('only OpenAI reasoners get max_completion_tokens and reasoning_effort', () => {
    const openai = buildOutputTokenParams('gpt-5', 2048);
    assert.equal(openai.max_completion_tokens, 2048);
    assert.equal(openai.max_tokens, undefined);

    const deepseek = buildOutputTokenParams('deepseek-reasoner', 2048);
    assert.equal(deepseek.max_tokens, 2048);
    assert.equal(deepseek.max_completion_tokens, undefined);

    assert.equal(buildChatCompletionExtras('gpt-5').reasoning_effort, 'none');
    assert.equal(Object.keys(buildChatCompletionExtras('deepseek-reasoner')).length, 0);
    assert.equal(buildChatCompletionExtras('gpt-4o').temperature, 0.4);

    assert.equal(defaultMaxTokensForModel('deepseek-reasoner', 'collab'), 8192);
    assert.equal(defaultMaxTokensForModel('gpt-5', 'collab'), 8192);
  });
});
