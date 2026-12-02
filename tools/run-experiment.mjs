import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { fixture, change, observation } from '../tests/fixtures/two-page.mjs';
import { createRun } from '../orchestration/state.mjs';
import { applyChange } from '../orchestration/changes.mjs';
import { recordEvidence, assess } from '../evaluation/evidence.mjs';
import { compareVersions } from '../evaluation/compare.mjs';
import { recordComparison, recordFeedback, resolveFeedback, recordConvergence } from '../orchestration/review.mjs';
import { deliveryGate } from '../orchestration/gate.mjs';
import { compileContext } from '../orchestration/context.mjs';
import { allocateReasoningBudget } from '../orchestration/budget.mjs';

function evaluate(run, score) {
  for (const check of run.plan.checks) run = recordEvidence(run, observation(run, check, check.scenarioId === 'density-extreme' ? 1 : score(check)));
  return run;
}
const snapshots = [];
function capture(label, run) { snapshots.push({ label, versionId: run.currentVersion, gate: deliveryGate(run), lastChange: run.changes.at(-1) ?? null }); }
let run = evaluate(createRun(fixture()), () => 3);
capture('A：检查通过，尚未比较', run);
const sharedFontProbe = applyChange(run, change(run, { changes: [{ objectId: 'font', property: 'family', value: 'serif' }] }));
run = applyChange(run, change(run, { changes: [{ objectId: 'title-a', property: 'fontSize', value: 52 }] }));
capture('B：修改后证据失效', run);
run = evaluate(run, c => c.dimensionId === 'hierarchy' ? 2 : 5);
const regression = compareVersions(run, 'v1', 'v2');
assert.ok(regression.afterWeighted > regression.beforeWeighted);
assert.ok(deliveryGate(run).blockers.some(b => b.code === 'CHECK_FAILED'));
capture('B：总分上涨，整体主次失败', run);
run = applyChange(run, change(run, { changes: [{ objectId: 'title-a', property: 'fontSize', value: 44 }], targetDimensions: ['hierarchy'], risks: ['legibility'] }));
run = evaluate(run, c => c.dimensionId === 'hierarchy' ? 4 : 5);
run = recordComparison(run, { id: 'compare-ac', versionIds: ['v1', 'v3'], reason: '比较整体方向，保留必要信息与可读性' });
run = recordFeedback(run, { id: 'pick-c', comparisonId: 'compare-ac', actor: 'human', provenance: 'fixture', kind: 'selection', raw: '模拟反馈：选择 C 的整体方向', selectedVersionId: 'v3', ranking: [['v3'], ['v1']] });
run = recordFeedback(run, { id: 'circle-body', comparisonId: 'compare-ac', actor: 'human', provenance: 'fixture', kind: 'request', raw: '模拟圈画：正文太挤，保留我接下来调小的标题', annotations: [{ versionId: 'v3', objectIds: ['body-a'], canvas: { width: 960, height: 540 }, points: [[30, 130], [420, 300], [30, 130]] }] });
run = applyChange(run, change(run, { actor: 'human', changes: [{ objectId: 'title-a', property: 'fontSize', value: 32 }], rationale: '模拟人工微调标题', targetDimensions: ['hierarchy'] }));
const protectedTitleVersion = run.currentVersion;
run = applyChange(run, change(run, { changes: [{ objectId: 'body-a', property: 'fontSize', value: 22 }], feedbackIds: ['circle-body'], rationale: '模拟 AI 读取人工标题处理后优化正文，复查完整内容' }));
capture('D：保留人工修改并执行局部优化，等待回归', run);
run = evaluate(run, c => c.dimensionId === 'legibility' ? 4 : 5);
run = resolveFeedback(run, 'circle-body', { changeId: run.changes.at(-1).id, reason: '夹具评分已重跑；真实画面仍未评估' });
run = recordComparison(run, { id: 'compare-cd', versionIds: ['v3', 'v5'], reason: '局部优化后再次比较整体和长标题边界' });
run = recordFeedback(run, { id: 'pick-d', comparisonId: 'compare-cd', actor: 'human', provenance: 'fixture', kind: 'selection', raw: '模拟反馈：选择 D，关键取舍已讨论', selectedVersionId: 'v5' });
run = recordConvergence(run, { id: 'converge-d', comparisonId: 'compare-cd', feedbackIds: ['pick-d'], selectedVersionId: 'v5', reason: '仅验证流程：比较、圈画处理、复评和再次选择已记录' });
capture('D：流程记录齐全，合成证据仍不允许正式交付', run);
const finalGate = deliveryGate(run);
assert.equal(finalGate.allowed, false);
assert.deepEqual([...new Set(finalGate.blockers.map(b => b.code))].sort(), ['FIXTURE_EVIDENCE', 'FIXTURE_FEEDBACK']);
assert.equal(run.versions.at(-1).artifact.nodes.find(n => n.id === 'title-a').props.fontSize, 32);
assert.ok(sharedFontProbe.changes.at(-1).impactedIds.includes('title-b'));
const reasoning = allocateReasoningBudget({ totalUnits: 24, decisions: [
  { id: 'overall-hierarchy', level: 'whole', impact: 5, uncertainty: 3, failureCost: 4, disagreement: 3, minimum: 2 },
  { id: 'long-title', level: 'component', impact: 4, uncertainty: 4, failureCost: 5, disagreement: 4, minimum: 2 },
  { id: 'spacing-detail', level: 'detail', impact: 1, uncertainty: 1, failureCost: 1, disagreement: 0, minimum: 1 }
] });
const context = await compileContext({ stage: 'change-plan', medium: run.task.medium,
  context: { task: run.task, plan: run.plan, artifact: run.versions.at(-1), evaluations: assess(run), feedback: run.feedback }, maxChars: 60000 });
const report = { schemaVersion: 1, experiment: 'evaluation-loop-fixture-v1', scope: '流程规则的合成实验，不含真实渲染、模型调用或用户反馈', result: 'fixture-checks-passed',
  notValidated: ['视觉质量或审美提升', '真实模型调用', '可交互画板', '实际导出与可编辑性', '真实人的比较和跨任务偏好'],
  snapshots, regression, sharedFontProbe: sharedFontProbe.changes.at(-1), protectedTitleVersion, reasoning,
  promptContext: { stage: context.stage, fragments: context.fragments, chars: context.chars, modelCalled: false }, finalGate };
const directory = new URL('../artifacts/evaluation-loop-fixture/', import.meta.url);
await mkdir(directory, { recursive: true });
const newline = String.fromCharCode(10);
await writeFile(new URL('report.json', directory), JSON.stringify(report, null, 2) + newline);
await writeFile(new URL('run.json', directory), JSON.stringify(run, null, 2) + newline);
await writeFile(new URL('context.txt', directory), context.text + newline);
const rows = snapshots.map(s => '| ' + s.label + ' | ' + s.versionId + ' | ' + [...new Set(s.gate.blockers.map(b => b.code))].join('、') + ' |').join(newline);
const markdown = [
  '# 评估与回归流程实验', '',
  '**流程夹具检查通过；真实设计实验尚未完成。** 所有分数和人的反馈都是合成数据，不构成视觉证据或用户确认。', '',
  '| 步骤 | 版本 | 交付阻塞原因 |', '| --- | --- | --- |', rows, '',
  '总分反例：归一化加权分从 ' + regression.beforeWeighted + ' 上涨到 ' + regression.afterWeighted + '，整体主次从 3 降为 2（门槛 3），仍被阻止。此数值仅用于检验门槛逻辑。', '',
  '共享字体变更涉及 ' + sharedFontProbe.changes.at(-1).impactedIds.join('、') + '，回归清单扩展到两页及整体。人工标题修改为 32 后，模拟 AI 仅修改正文，并在再次评估后比较 C 与 D。', '',
  '最终剩余阻塞：FIXTURE_EVIDENCE、FIXTURE_FEEDBACK。程序没有把模拟跑通声明为正式作品交付。', '',
  '已按需加载 ' + context.fragments.map(f => f.id).join(' + ') + '，共 ' + context.chars + ' 个 JavaScript 字符单位；没有调用模型。预算分配为相对检查投入，不是 token 用量。', '',
  '运行：在 design-engine 目录执行 npm run experiment。完整逐维结果见 [report.json](report.json)，作品、编辑、评估、圈画和比较记录见 [run.json](run.json)。', '',
  '下一步需要实际渲染与测量适配器、视觉模型评审、最小画板和真实人的往返比较，再运行同一任务的直接生成与完整流程对照。', ''
].join(newline);
await writeFile(new URL('report.md', directory), markdown);
console.log(JSON.stringify({ result: report.result, report: fileURLToPath(new URL('report.md', directory)), versions: run.versions.length, evidence: run.evidence.length,
  formalDeliveryAllowed: finalGate.allowed, blockers: finalGate.blockers.map(b => b.code) }, null, 2));
