import { compareVersions } from '../evaluation/compare.mjs';
import { getReviewProfile } from '../evaluation/review-profile.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, observation } from './fixtures/two-page.mjs';
import { createRun } from '../orchestration/state.mjs';
import { recordEvidence, assess, qualified } from '../evaluation/evidence.mjs';
import { deliveryGate } from '../orchestration/gate.mjs';

const rejects = (mutate, code) => { const input = fixture(); mutate(input); assert.throws(() => createRun(input), code); };

test('维度×场景齐全也不能省略具体评审覆盖', () => rejects(x => { delete x.plan.review; }, /REVIEW_REQUIRED/));
test('每个检查必须说明对象上检查什么及什么结果算失败', () => rejects(x => { delete x.plan.checks[0].criterion; }, /CRITERION_REQUIRED/));
test('场景不能只有边界名称而没有具体输入条件', () => rejects(x => { x.plan.scenarios[1].conditions = {}; }, /CONCRETE_CONDITIONS_REQUIRED/));
test('数值评分缺少位置和等级理由时拒绝；旧观察字符串不足以交差', () => {
  const run = createRun(fixture()), value = observation(run, run.plan.checks[0]);
  delete value.assessment;
  assert.throws(() => recordEvidence(run, value), /ASSESSMENT_REQUIRED/);
});
test('null保留未验证，不能为填满评分表猜分', () => {
  const run = createRun(fixture()), value = observation(run, run.plan.checks[0], null);
  delete value.assessment;
  const next = recordEvidence(run, value);
  assert.equal(assess(next)[0].status, 'unverified');
});
test('低分原样保留，其他高分不能使失败项通过', () => {
  let run = createRun(fixture());
  for (const check of run.plan.checks) run = recordEvidence(run, observation(run, check, check.dimensionId === 'hierarchy' ? 1 : 5));
  assert.equal(assess(run).find(c => c.dimensionId === 'hierarchy').score, 1);
  assert.equal(qualified(assess(run)), false);
  assert.ok(deliveryGate(run).blockers.some(x => x.code === 'CHECK_FAILED'));
});

test('每种媒介的目录具有唯一具体检查和条件', () => {
  for (const medium of ['ui', 'web', 'graphic', 'ppt']) {
    const profile = getReviewProfile(medium);
    assert.equal(new Set(profile.aspects.map(a => a.id)).size, profile.aspects.length);
    assert.equal(new Set(profile.conditions.map(c => c.id)).size, profile.conditions.length);
    assert.ok(profile.aspects.every(a => a.questions.length && a.questions.every(q => q.length > 10)));
    assert.ok(profile.conditions.every(c => c.examples.length));
  }
});
test('缺少目录项、排除理由或最终格式检查均不能伪装覆盖', () => {
  rejects(x => { x.plan.review.coverage.pop(); }, /REVIEW_COVERAGE_GAP/);
  rejects(x => { delete x.plan.review.coverage.find(e => e.status === 'not-applicable').reason; }, /EXCLUSION_REASON_REQUIRED/);
  rejects(x => { const entry = x.plan.review.coverage.find(e => e.status === 'applicable'); entry.checkIds = entry.checkIds.filter(id => id.startsWith('preview')); }, /REVIEW_PHASE_GAP/);
});
test('检查与覆盖关系必须一致，排除项不能同时声明已检查', () => {
  rejects(x => { x.plan.checks[0].criterion.aspectId = 'missing'; }, /UNKNOWN_REVIEW_ASPECT/);
  rejects(x => { const entry = x.plan.review.coverage.find(e => e.status === 'applicable'); entry.checkIds = [x.plan.checks.find(c => c.criterion.aspectId !== entry.aspectId).id]; }, /REVIEW_ASPECT_MISMATCH/);
  rejects(x => { const entry = x.plan.review.coverage.find(e => e.status === 'applicable'); entry.status = 'not-applicable'; entry.reason = '试图把已承诺检查改为不适用'; delete entry.checkIds; }, /EXCLUDED_REVIEW_HAS_CHECKS/);
});
test('检查和场景不能漏列；条件不能挂到未知场景', () => {
  rejects(x => { const entry = x.plan.review.coverage.find(e => e.status === 'applicable'); entry.checkIds.pop(); }, /CHECK_REVIEW_GAP/);
  rejects(x => { x.plan.review.conditions.pop(); }, /REVIEW_COVERAGE_GAP/);
  rejects(x => { x.plan.review.conditions.find(e => e.status === 'applicable').scenarioIds = ['missing']; }, /UNKNOWN_REVIEW_REFERENCE/);
  rejects(x => { x.plan.review.conditions.find(e => e.conditionId === 'content-length').scenarioIds = ['normal']; }, /SCENARIO_REVIEW_GAP/);
});
test('适用情况与目录版本绑定，未知标签不能代替明确判断', () => {
  rejects(x => { x.plan.review.profileVersion = 'old'; }, /REVIEW_PROFILE_MISMATCH/);
  rejects(x => { x.plan.review.coverage[0].status = 'checked'; }, /INVALID_APPLICABILITY/);
  rejects(x => { delete x.plan.checks[0].criterion.failure; }, /FAILURE_SIGNAL_REQUIRED/);
  rejects(x => { x.plan.dimensions[0].anchors = x.plan.dimensions[0].anchors.slice(1); }, /SCALE_ENDPOINT_ANCHORS_REQUIRED/);
});
test('可添加任务专用检查而不把内置目录当穷尽清单', () => {
  const input = fixture();
  input.plan.review.customAspects = [{ id: 'tenant-identity', title: '跨租户身份显示', reason: '本任务特有的身份混淆风险' }];
  const checks = input.plan.checks.filter(c => c.dimensionId === 'integrity');
  checks.forEach(c => { c.criterion.aspectId = 'tenant-identity'; });
  const prior = input.plan.review.coverage.find(e => e.aspectId === 'semantic-truth');
  prior.status = 'not-applicable'; prior.reason = '本合成用例将该批检查专用于跨租户标识规则'; delete prior.checkIds;
  input.plan.review.coverage.push({ aspectId: 'tenant-identity', status: 'applicable', checkIds: checks.map(c => c.id) });
  assert.doesNotThrow(() => createRun(input));
});
test('评分依据逐项必填，位置与影响不能由一个总评句子替代', () => {
  const run = createRun(fixture());
  for (const field of ['location', 'impact', 'anchorReason', 'recommendation', 'counterEvidence']) {
    const value = observation(run, run.plan.checks[0]); delete value.assessment[field];
    assert.throws(() => recordEvidence(run, value), /ASSESSMENT_FIELD_REQUIRED/);
  }
});
test('高一致性把描述性均分抬到95，也要显式展示低适配分和失败', () => {
  const input = fixture();
  input.plan.dimensions[0].label = '一致性'; input.plan.dimensions[0].weight = 0.9;
  input.plan.dimensions[1].label = '任务适配'; input.plan.dimensions[1].weight = 0.05;
  input.plan.dimensions[2].weight = 0.05;
  let run = createRun(input);
  for (const check of run.plan.checks) run = recordEvidence(run, observation(run, check, check.dimensionId === 'hierarchy' ? 1 : 5));
  const comparison = compareVersions(run, 'v1', 'v1');
  assert.equal(comparison.afterWeighted, 95);
  assert.equal(comparison.afterQuality.qualified, false);
  assert.ok(comparison.afterQuality.failedChecks.length > 0);
  assert.equal(comparison.afterQuality.weakestChecks[0].score, 1);
});
