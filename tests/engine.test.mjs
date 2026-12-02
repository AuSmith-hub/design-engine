import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, change, observation } from './fixtures/two-page.mjs';
import { createRun } from '../orchestration/state.mjs';
import { applyChange, impactOf, undoChange } from '../orchestration/changes.mjs';
import { recordEvidence, assess } from '../evaluation/evidence.mjs';
import { compareVersions } from '../evaluation/compare.mjs';
import { recordComparison, recordFeedback, resolveFeedback, recordConvergence } from '../orchestration/review.mjs';
import { deliveryGate } from '../orchestration/gate.mjs';

function evaluated(run, score = () => 4, phase) {
  for (const check of run.plan.checks.filter(c => !phase || c.phase === phase)) run = recordEvidence(run, observation(run, check, score(check)));
  return run;
}
function compared() {
  let run = evaluated(createRun(fixture()));
  run = evaluated(applyChange(run, change(run)));
  return recordComparison(run, { id: 'compare-1', versionIds: ['v1', 'v2'], reason: '比较主次和可读性的取舍' });
}
function selected(run, overrides = {}) {
  return recordFeedback(run, { id: 'feedback-1', comparisonId: 'compare-1', actor: 'human', provenance: 'fixture',
    kind: 'selection', raw: '本轮选择第二版，标题处理更合适', selectedVersionId: run.currentVersion,
    ranking: [['v2'], ['v1']], ...overrides });
}
function converged() {
  let run = selected(compared());
  return recordConvergence(run, { id: 'stop-1', comparisonId: 'compare-1', feedbackIds: ['feedback-1'],
    selectedVersionId: run.currentVersion, reason: '夹具中的关键取舍已有比较；此结论不代表真实用户确认' });
}

test('契约拒绝重复身份、父子循环和未知维度', () => {
  const dup = fixture(); dup.artifact.nodes.push(dup.artifact.nodes[0]);
  assert.throws(() => createRun(dup), /DUPLICATE_ID/);
  const cycle = fixture(); cycle.artifact.nodes[0].parentId = 'page-a';
  assert.throws(() => createRun(cycle), /CYCLE/);
  const invalid = fixture(); invalid.plan.checks[0].dimensionId = 'missing';
  assert.throws(() => createRun(invalid), /UNKNOWN_DIMENSION/);
});
test('契约要求评估覆盖每个维度和承诺场景，并覆盖最终格式', () => {
  const data = fixture(); data.plan.checks = data.plan.checks.filter(c => c.phase !== 'final');
  assert.throws(() => createRun(data), /COVERAGE_GAP/);
});
test('新状态与输入隔离，并冻结任务范围和阈值', () => {
  const data = fixture(); const run = createRun(data); data.plan.dimensions[0].threshold = 1;
  assert.equal(run.plan.dimensions[0].threshold, 3);
  assert.throws(() => { run.plan.scenarios[1].scope = 'probe'; }, TypeError);
});
test('旧版本 AI 修改被拒绝，原状态不变', () => {
  const run = createRun(fixture());
  assert.throws(() => applyChange(run, change(run, { baseVersion: 'old' })), /STALE_VERSION/);
  assert.equal(run.currentVersion, 'v1');
});
test('保留人工有效属性，允许 AI 修改其他属性', () => {
  let run = createRun(fixture());
  run = applyChange(run, change(run, { actor: 'human', changes: [{ objectId: 'title-a', property: 'fontSize', value: 32 }] }));
  assert.throws(() => applyChange(run, change(run)), /HUMAN_EDIT_CONFLICT/);
  const next = applyChange(run, change(run, { changes: [{ objectId: 'body-a', property: 'fontSize', value: 26 }] }));
  assert.equal(next.versions.at(-1).artifact.nodes.find(n => n.id === 'title-a').props.fontSize, 32);
});
test('撤销保留历史并移除被撤销人工改动的当前保护', () => {
  let run = createRun(fixture()); run = applyChange(run, change(run, { actor: 'human' }));
  run = undoChange(run, { id: 'undo-1', baseVersion: run.currentVersion, changeId: run.changes[0].id, actor: 'human' });
  assert.equal(run.versions.at(-1).artifact.nodes.find(n => n.id === 'title-a').props.fontSize, 40);
  assert.equal(run.changes[1].undoOf, run.changes[0].id);
  assert.doesNotThrow(() => applyChange(run, change(run)));
});
test('共享字体变更扩展到两页、局部和整体', () => {
  const impacted = impactOf(fixture().artifact, ['font']);
  for (const id of ['title-a', 'title-b', 'body-a', 'body-b', 'page-a', 'page-b', 'work']) assert.ok(impacted.includes(id), id);
});
test('局部变化失效局部和整体证据，另一页预览可追溯复用', () => {
  let run = evaluated(createRun(fixture())); run = applyChange(run, change(run));
  const report = assess(run, { phase: 'preview' });
  assert.equal(report.find(c => c.checkId === 'preview:normal:legibility:title-a').status, 'unverified');
  assert.equal(report.find(c => c.checkId === 'preview:normal:hierarchy:work').status, 'unverified');
  const sibling = report.find(c => c.checkId === 'preview:normal:legibility:title-b');
  assert.equal(sibling.status, 'pass'); assert.equal(sibling.reused, true);
  assert.ok(assess(run, { phase: 'final' }).every(c => c.status === 'unverified'));
});
test('依赖不明确时全量回归', () => {
  const data = fixture(); data.artifact.dependencyCompleteness = 'unknown';
  let run = evaluated(createRun(data)); run = applyChange(run, change(run));
  assert.ok(assess(run, { phase: 'preview' }).every(c => c.status === 'unverified'));
});
test('证据拒绝旧配置、越界分数、旧版本和错误最终格式', () => {
  const run = createRun(fixture()); const check = run.plan.checks[0]; const e = observation(run, check);
  assert.throws(() => recordEvidence(run, { ...e, planDigest: 'other' }), /RUBRIC_MISMATCH/);
  assert.throws(() => recordEvidence(run, { ...e, score: 6 }), /SCORE_RANGE/);
  assert.throws(() => recordEvidence(run, { ...e, versionId: 'old' }), /STALE_VERSION/);
  const final = run.plan.checks.find(c => c.phase === 'final');
  assert.throws(() => recordEvidence(run, { ...observation(run, final), format: 'png' }), /FORMAT_MISMATCH/);
});
test('证据不足保持未验证；失败原因不能被高分覆盖', () => {
  let run = createRun(fixture()); const check = run.plan.checks[0];
  run = recordEvidence(run, { ...observation(run, check), score: null });
  assert.equal(assess(run, { phase: 'preview' })[0].status, 'unverified');
  run = recordEvidence(run, { ...observation(run, check), failures: ['关键论据丢失'] });
  assert.equal(assess(run, { phase: 'preview' })[0].status, 'fail');
});
test('承诺边界失败阻止交付；范围外极值允许失败但必须有观察', () => {
  let run = evaluated(createRun(fixture()), c => c.scenarioId === 'density-extreme' ? 1 : 4);
  assert.equal(deliveryGate(run).blockers.some(b => b.code === 'CHECK_FAILED'), false);
  const boundary = run.plan.checks.find(c => c.scenarioId === 'long-title');
  run = recordEvidence(run, observation(run, boundary, 1));
  assert.ok(deliveryGate(run).blockers.some(b => b.code === 'CHECK_FAILED' && b.checkId === boundary.id));
});
test('全部通过仍需比较、反馈和收敛', () => {
  const gate = deliveryGate(evaluated(createRun(fixture())));
  assert.equal(gate.allowed, false);
  assert.ok(gate.blockers.some(b => b.code === 'COMPARISON_MISSING'));
  assert.ok(gate.blockers.some(b => b.code === 'CONVERGENCE_MISSING'));
});
test('逐维记录总分上升但整体主次必达项退步', () => {
  let run = evaluated(createRun(fixture()), () => 3);
  run = evaluated(applyChange(run, change(run)), c => c.dimensionId === 'hierarchy' ? 2 : 5);
  const comparison = compareVersions(run, 'v1', 'v2');
  assert.ok(comparison.afterWeighted > comparison.beforeWeighted);
  assert.ok(comparison.deltas.some(d => d.dimensionId === 'hierarchy' && d.delta === -1));
  assert.equal(deliveryGate(run).allowed, false);
  assert.throws(() => recordComparison(run, { id: 'bad', versionIds: ['v1', 'v2'], reason: '不能展示失败候选' }), /CANDIDATE_NOT_QUALIFIED/);
});
test('人的排序可含并列，不必打分；没有授权的 AI 不能替代人的选择', () => {
  const run = compared();
  assert.throws(() => selected(run, { actor: 'ai', provenance: 'model' }), /AUTHORIZATION_REQUIRED/);
  assert.equal(selected(run).feedback[0].raw, '本轮选择第二版，标题处理更合适');
});
test('反馈指向存在的候选，选定版本必须与收敛版本一致', () => {
  const run = compared();
  assert.throws(() => selected(run, { selectedVersionId: 'missing' }), /UNKNOWN_VERSION/);
  const old = selected(run, { selectedVersionId: 'v1' });
  assert.throws(() => recordConvergence(old, { id: 'stop', comparisonId: 'compare-1', feedbackIds: ['feedback-1'], selectedVersionId: 'v2', reason: '偷换选择' }), /SELECTION_MISMATCH/);
});
test('未处理圈画要求阻止收敛；处理必须关联修改并完成回归', () => {
  let run = selected(compared());
  run = recordFeedback(run, { id: 'annotation-1', comparisonId: 'compare-1', actor: 'human', provenance: 'fixture',
    kind: 'request', raw: '这里太挤', annotations: [{ versionId: 'v2', objectIds: ['body-a'], canvas: { width: 960, height: 540 }, points: [[12, 18], [60, 70]] }] });
  assert.throws(() => recordConvergence(run, { id: 'stop', comparisonId: 'compare-1', feedbackIds: ['feedback-1'], selectedVersionId: 'v2', reason: '结束' }), /OPEN_FEEDBACK/);
  assert.throws(() => resolveFeedback(run, 'annotation-1', { changeId: 'missing', reason: '已改' }), /CHANGE_REQUIRED/);
  run = applyChange(run, change(run, { feedbackIds: ['annotation-1'], changes: [{ objectId: 'body-a', property: 'fontSize', value: 22 }] }));
  assert.throws(() => resolveFeedback(run, 'annotation-1', { changeId: run.changes.at(-1).id, reason: '已改' }), /REGRESSION_REQUIRED/);
  run = evaluated(run); run = resolveFeedback(run, 'annotation-1', { changeId: run.changes.at(-1).id, reason: '已复评' });
  assert.equal(run.feedback.find(f => f.id === 'annotation-1').status, 'resolved');
});
test('合成证据和模拟人的反馈始终不能正式交付', () => {
  const gate = deliveryGate(converged());
  assert.equal(gate.allowed, false);
  assert.ok(gate.blockers.some(b => b.code === 'FIXTURE_EVIDENCE'));
  assert.ok(gate.blockers.some(b => b.code === 'FIXTURE_FEEDBACK'));
  assert.equal(gate.blockers.some(b => b.code === 'CONVERGENCE_MISSING'), false);
});
test('选定后再修改会使比较和收敛失效', () => {
  const run = applyChange(converged(), change(converged(), { changes: [{ objectId: 'title-a', property: 'fontSize', value: 46 }] }));
  const codes = deliveryGate(run).blockers.map(b => b.code);
  assert.ok(codes.includes('COMPARISON_STALE')); assert.ok(codes.includes('CONVERGENCE_STALE'));
});
test('同版本追加反证也使比较失效，不能沿用旧选择', () => {
  let run = converged(); const check = run.plan.checks[0]; run = recordEvidence(run, observation(run, check, 1));
  const codes = deliveryGate(run).blockers.map(b => b.code);
  assert.ok(codes.includes('COMPARISON_STALE')); assert.ok(codes.includes('CHECK_FAILED'));
});
test('修改拒绝原型键、重复属性和未知对象', () => {
  const run = createRun(fixture());
  assert.throws(() => applyChange(run, change(run, { changes: [{ objectId: 'title-a', property: '__proto__', value: {} }] })), /INVALID_PROPERTY/);
  assert.throws(() => applyChange(run, change(run, { changes: [{ objectId: 'absent', property: 'text', value: 'x' }] })), /UNKNOWN_OBJECT/);
  const repeated = change(run); repeated.changes.push(repeated.changes[0]);
  assert.throws(() => applyChange(run, repeated), /DUPLICATE_PROPERTY/);
});

test('新的反馈或新的比较会撤销旧收敛结论', () => {
  let run = converged();
  run = recordFeedback(run, { id: 'later-choice', comparisonId: 'compare-1', actor: 'human', provenance: 'fixture', kind: 'selection', raw: '重新比较后改选第一版', selectedVersionId: 'v1' });
  assert.ok(deliveryGate(run).blockers.some(b => b.code === 'CONVERGENCE_STALE'));
  let other = converged(); other = recordComparison(other, { id: 'compare-new', versionIds: ['v1', 'v2'], reason: '新增一个关键取舍需要重新选择' });
  assert.ok(deliveryGate(other).blockers.some(b => b.code === 'CONVERGENCE_STALE'));
});
test('收敛采用最新的有效选择，不能挑选较早意见', () => {
  let run = selected(compared());
  run = selected(run, { id: 'feedback-2', selectedVersionId: 'v1', raw: '改选第一版' });
  assert.throws(() => recordConvergence(run, { id: 'stop-old-choice', comparisonId: 'compare-1', feedbackIds: ['feedback-1'], selectedVersionId: 'v2', reason: '沿用旧意见' }), /SELECTION_MISMATCH/);
});
test('AI 改共享依赖不能绕过人工编辑保护', () => {
  let run = createRun(fixture()); run = applyChange(run, change(run, { actor: 'human' }));
  assert.throws(() => applyChange(run, change(run, { changes: [{ objectId: 'font', property: 'family', value: 'serif' }] })), /HUMAN_DEPENDENCY_CONFLICT/);
});
test('有分数的失败和未知结果不能伪装成真实模型证据', () => {
  const run = createRun(fixture()); const e = observation(run, run.plan.checks[0]);
  assert.throws(() => recordEvidence(run, { ...e, provenance: { kind: 'model', actor: 'pretend-model', reference: 'pretend-render' } }), /ADAPTER_NOT_CONNECTED/);
});
test('比较要求有真实内容差异，撤销不能虚构第二个候选', () => {
  let run = evaluated(createRun(fixture())); run = applyChange(run, change(run, { actor: 'human' }));
  run = evaluated(undoChange(run, { id: 'undo-identical', baseVersion: run.currentVersion, changeId: run.changes.at(-1).id, actor: 'human' }));
  assert.throws(() => recordComparison(run, { id: 'identical', versionIds: ['v1', 'v3'], reason: '同一设计换版本号' }), /DISTINCT_CANDIDATES_REQUIRED/);
});

test('用户可以明确解除部分人工保留约束，历史仍可追溯', async () => {
  const { releaseProtection } = await import('../orchestration/changes.mjs');
  let run = createRun(fixture()); run = applyChange(run, change(run, { actor: 'human' }));
  const request = { id: 'release-1', actor: 'human', baseVersion: run.currentVersion, instruction: '允许 AI 继续调整标题字号', properties: [{ objectId: 'title-a', property: 'fontSize' }] };
  assert.throws(() => releaseProtection(run, { ...request, actor: 'ai' }), /HUMAN_INSTRUCTION_REQUIRED/);
  run = releaseProtection(run, request);
  assert.equal(run.protectionReleases[0].instruction, request.instruction);
  assert.doesNotThrow(() => applyChange(run, change(run, { changes: [{ objectId: 'title-a', property: 'fontSize', value: 46 }] })));
});

test('明确任务授权允许 AI 选择，排序支持并列', () => {
  const data = fixture(); data.task.authorizations.push({ id: 'choose-this-task', scope: 'select', instruction: '工程夹具：允许在该任务内选择' });
  let run = evaluated(createRun(data)); run = evaluated(applyChange(run, change(run)));
  run = recordComparison(run, { id: 'compare-1', versionIds: ['v1', 'v2'], reason: '授权范围内比较' });
  run = selected(run, { actor: 'ai', authorizationId: 'choose-this-task', ranking: [['v1', 'v2']] });
  assert.doesNotThrow(() => recordConvergence(run, { id: 'authorized-stop', comparisonId: 'compare-1', feedbackIds: ['feedback-1'], selectedVersionId: 'v2', reason: '保留两者优势，在授权范围内选定当前版' }));
});
test('给无关修改挂反馈编号不能伪装成已处理圈画', () => {
  let run = compared();
  run = recordFeedback(run, { id: 'target-request', comparisonId: 'compare-1', actor: 'human', provenance: 'fixture', kind: 'request', raw: '改第二页正文', annotations: [{ versionId: 'v2', objectIds: ['body-b'], canvas: { width: 960, height: 540 }, points: [[10, 10], [20, 20]] }] });
  run = applyChange(run, change(run, { feedbackIds: ['target-request'], changes: [{ objectId: 'body-a', property: 'fontSize', value: 22 }] }));
  run = evaluated(run);
  assert.throws(() => resolveFeedback(run, 'target-request', { changeId: run.changes.at(-1).id, reason: '实际改了另一页' }), /FEEDBACK_TARGET_UNCHANGED/);
});

test('局部修改经父区域传播到依赖该区域的另一页对象', () => {
  const data = fixture();
  data.artifact.nodes.push({ id: 'dependent-caption', parentId: 'page-b', kind: 'text', props: { text: '引用第一页的区域布局' }, dependsOn: ['page-a'] });
  const impacted = impactOf(data.artifact, ['title-a']);
  assert.ok(impacted.includes('dependent-caption'));
  assert.ok(impacted.includes('page-b'));
  assert.equal(impacted.includes('body-a'), false);
});
