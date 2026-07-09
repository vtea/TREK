/**
 * Runnable with: node --test tests/unit/collab-ai/toolsForRound.test.cjs
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');

const rootNodeModules = path.resolve(__dirname, '../../../../node_modules');
let ts;
try {
  ts = require(path.join(rootNodeModules, 'typescript'));
} catch {
  ts = null;
}

function loadToolsForRoundFromSource() {
  const abs = path.resolve(__dirname, '../../../src/nest/collab-ai/collab-ai.service.ts');
  const source = fs.readFileSync(abs, 'utf8');
  // Extract the pure helper without loading Nest/DB deps.
  const match = source.match(
    /export function toolsForRound\(round: number, maxRounds = MAX_TOOL_ROUNDS\) \{[\s\S]*?\n\}/,
  );
  assert.ok(match, 'toolsForRound export not found in collab-ai.service.ts');
  const stub = `
    const COLLAB_AI_TOOLS = [{ name: 'stub' }];
    const MAX_TOOL_ROUNDS = 5;
    ${match[0]}
    module.exports = { toolsForRound, COLLAB_AI_TOOLS, MAX_TOOL_ROUNDS };
  `;
  const module = { exports: {} };
  const js = ts
    ? ts.transpileModule(stub, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
      }).outputText
    : stub
        .replace(/: number/g, '')
        .replace(/ = MAX_TOOL_ROUNDS/g, ' = MAX_TOOL_ROUNDS');
  vm.runInNewContext(js, { module, exports: module.exports, require: Module.createRequire(abs) });
  return module.exports;
}

const { toolsForRound, COLLAB_AI_TOOLS, MAX_TOOL_ROUNDS } = loadToolsForRoundFromSource();

describe('toolsForRound (always-on)', () => {
  it('attaches tools on round 0 (short confirm like 加)', () => {
    const tools = toolsForRound(0);
    assert.ok(Array.isArray(tools));
    assert.equal(tools.length, COLLAB_AI_TOOLS.length);
  });

  it('attaches tools on middle rounds', () => {
    assert.equal(toolsForRound(1), COLLAB_AI_TOOLS);
    assert.equal(toolsForRound(2), COLLAB_AI_TOOLS);
    assert.equal(toolsForRound(3), COLLAB_AI_TOOLS);
  });

  it('strips tools on last round', () => {
    assert.equal(toolsForRound(MAX_TOOL_ROUNDS - 1), undefined);
  });
});

describe('system prompt / context source checks', () => {
  it('mentions short confirmations and day id', () => {
    const ctx = fs.readFileSync(
      path.resolve(__dirname, '../../../src/nest/collab-ai/collab-ai-context.ts'),
      'utf8',
    );
    assert.match(ctx, /short reply/);
    assert.match(ctx, /id=\$\{/);
    assert.match(ctx, /create_and_assign_place/);
  });

  it('service no longer has keyword gate', () => {
    const svc = fs.readFileSync(
      path.resolve(__dirname, '../../../src/nest/collab-ai/collab-ai.service.ts'),
      'utf8',
    );
    assert.doesNotMatch(svc, /ACTION_KEYWORDS/);
    assert.doesNotMatch(svc, /shouldIncludeTools/);
    assert.match(svc, /chatCompletion\(config, messages, COLLAB_AI_TOOLS/);
  });
});
