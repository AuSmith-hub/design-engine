import test from 'node:test';
import assert from 'node:assert/strict';
import { compileContext } from '../orchestration/context.mjs';
test('仅加载所需阶段，不装入全部风格和历史', async () => {
  const result = await compileContext({ stage: 'visual-review', medium: 'web', context: { task: {}, plan: {}, artifact: {}, renders: ['fixture'] }, maxChars: 12000 });
  assert.deepEqual(result.fragments.map(f => f.id), ['core', 'visual-review', 'review-ui-web']);
  assert.ok(result.text.includes('实际渲染')); assert.equal(result.chars, result.text.length);
  assert.equal(result.text.includes('DISCOVERY_STAGE'), false);
});
test('缺必需上下文与超预算明确报错，不能截掉规则', async () => {
  await assert.rejects(compileContext({ stage: 'visual-review', medium: 'web', context: { task: {} }, maxChars: 12000 }), /MISSING_INPUT/);
  await assert.rejects(compileContext({ stage: 'discovery', medium: 'web', context: { conversation: [] }, maxChars: 1 }), /CONTEXT_BUDGET/);
});
test('未知阶段、媒介与非有限预算均拒绝', async () => {
  await assert.rejects(compileContext({ stage: '../secrets', medium: 'web', context: {}, maxChars: 10000 }), /UNKNOWN_STAGE/);
  await assert.rejects(compileContext({ stage: 'discovery', medium: 'unknown', context: { conversation: [] }, maxChars: 10000 }), /UNKNOWN_MEDIUM/);
  await assert.rejects(compileContext({ stage: 'discovery', medium: 'web', context: { conversation: [] }, maxChars: NaN }), /INVALID_BUDGET/);
});

test('按媒介加载具体检查，不混入其他媒介专用检查', async () => {
  const context = { task: {}, plan: {}, artifact: {}, renders: ['fixture'] };
  const ui = await compileContext({ stage: 'visual-review', medium: 'ui', context, maxChars: 16000 });
  const ppt = await compileContext({ stage: 'visual-review', medium: 'ppt', context, maxChars: 16000 });
  const graphic = await compileContext({ stage: 'visual-review', medium: 'graphic', context, maxChars: 16000 });
  assert.ok(ui.text.includes('representation-fit') && ui.text.includes('element-value') && ui.text.includes('redundancy'));
  assert.ok(ui.text.includes('navigation-return')); assert.equal(ui.text.includes('chart-values'), false);
  assert.ok(ppt.text.includes('chart-values')); assert.equal(ppt.text.includes('navigation-return'), false);
  assert.ok(graphic.text.includes('crop-placement')); assert.equal(graphic.text.includes('chart-values'), false);
  assert.ok(ppt.fragments.some(f => f.id === 'review-ppt' && f.version === '1'));
});
test('需求探索不加载细部检查；额外检查片段不能被预算静默截断', async () => {
  const discovery = await compileContext({ stage: 'discovery', medium: 'ui', context: { conversation: [] }, maxChars: 12000 });
  assert.deepEqual(discovery.fragments.map(f => f.id), ['core', 'discovery']);
  const args = { stage: 'visual-review', medium: 'ui', context: { task: {}, plan: {}, artifact: {}, renders: ['fixture'] }, maxChars: 16000 };
  const full = await compileContext(args);
  await assert.rejects(compileContext({ ...args, maxChars: full.chars - 1 }), /CONTEXT_BUDGET/);
});
