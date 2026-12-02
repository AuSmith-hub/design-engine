import { assess, qualified } from './evidence.mjs';
import { versionOf } from '../orchestration/state.mjs';
function weighted(run, report) {
  let total = 0, weights = 0;
  for (const d of run.plan.dimensions) {
    const checks = report.filter(c => c.dimensionId === d.id && c.scope === 'promised');
    if (!checks.length || checks.some(c => c.score === null || c.status === 'unverified')) return null;
    const mean = checks.reduce((sum, c) => sum + (c.score - d.min) / (d.max - d.min), 0) / checks.length;
    total += mean * d.weight; weights += d.weight;
  }
  return Math.round(total / weights * 10000) / 100;
}
function qualitySummary(run, report) {
  const promised = report.filter(c => c.scope === 'promised');
  const scored = promised.filter(c => c.score !== null).map(c => {
    const d = run.plan.dimensions.find(d => d.id === c.dimensionId);
    return { checkId: c.checkId, dimensionId: c.dimensionId, scenarioId: c.scenarioId, targetIds: c.targetIds,
      score: c.score, min: d.min, max: d.max, normalized: (c.score - d.min) / (d.max - d.min), status: c.status };
  });
  const lowest = scored.length ? Math.min(...scored.map(c => c.normalized)) : null;
  return { qualified: qualified(report),
    failedChecks: promised.filter(c => c.status === 'fail').map(c => c.checkId),
    unverifiedChecks: report.filter(c => c.status === 'unverified').map(c => c.checkId),
    weakestChecks: scored.filter(c => c.normalized === lowest),
    note: '各检查按其量表记录，最弱项用于定位；一致性和总分不代表任务适配或通过' };
}
export function compareVersions(run, beforeId, afterId) {
  versionOf(run, beforeId); versionOf(run, afterId);
  const before = assess(run, { versionId: beforeId }), after = assess(run, { versionId: afterId });
  const deltas = before.map((b, index) => {
    const a = after[index]; const delta = a.score === null || b.score === null ? null : a.score - b.score;
    return { checkId: b.checkId, dimensionId: b.dimensionId, scenarioId: b.scenarioId, targetIds: b.targetIds, scope: b.scope,
      before: b.score, after: a.score, beforeStatus: b.status, afterStatus: a.status, delta,
      outcome: delta === null ? 'unverified' : delta > 0 ? 'improved' : delta < 0 ? 'regressed' : 'retained',
      beforeEvidence: b.evidenceId, afterEvidence: a.evidenceId };
  });
  return { planDigest: run.planDigest, beforeId, afterId, beforeQuality: qualitySummary(run, before), afterQuality: qualitySummary(run, after), beforeWeighted: weighted(run, before), afterWeighted: weighted(run, after),
    warning: '归一化加权值仅用于观察，不能替代逐项门槛、人的比较或证明审美改善', deltas };
}
