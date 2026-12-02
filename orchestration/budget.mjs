import { requireThat, id, list, unique } from '../contracts/validate.mjs';
export function allocateReasoningBudget({ totalUnits, decisions }) {
  requireThat(Number.isSafeInteger(totalUnits) && totalUnits > 0, 'INVALID_BUDGET');
  list(decisions, 'DECISIONS_REQUIRED'); unique(decisions.map(d => d.id));
  for (const d of decisions) {
    id(d.id); requireThat(['whole', 'page', 'component', 'detail'].includes(d.level), 'INVALID_LEVEL');
    requireThat(['impact', 'uncertainty', 'failureCost', 'disagreement'].every(k => Number.isFinite(d[k]) && d[k] >= 0 && d[k] <= 5), 'INVALID_PRIORITY');
    requireThat(Number.isSafeInteger(d.minimum) && d.minimum >= 1, 'INVALID_MINIMUM');
  }
  const minimum = decisions.reduce((sum, d) => sum + d.minimum, 0); requireThat(minimum <= totalUnits, 'INSUFFICIENT_BUDGET');
  const remaining = totalUnits - minimum;
  const weights = decisions.map(d => Math.max(1, 2 * d.impact + d.uncertainty + 2 * d.failureCost + d.disagreement));
  const weightSum = weights.reduce((sum, w) => sum + w, 0);
  const allocations = decisions.map((d, index) => {
    const share = remaining * weights[index] / weightSum;
    return { id: d.id, level: d.level, units: d.minimum + Math.floor(share), remainder: share - Math.floor(share),
      reason: '影响 ' + d.impact + '，不确定性 ' + d.uncertainty + '，失败代价 ' + d.failureCost + '，分歧 ' + d.disagreement };
  });
  let residue = totalUnits - allocations.reduce((sum, a) => sum + a.units, 0);
  for (const item of [...allocations].sort((a, b) => b.remainder - a.remainder || a.id.localeCompare(b.id))) { if (!residue) break; item.units++; residue--; }
  return { totalUnits, policyVersion: 'risk-priority-v1', unit: 'relative-review-effort',
    note: '实验调度启发式，未校准；不是模型 token、耗时或隐藏思维链计量', allocations: allocations.map(({ remainder, ...a }) => a) };
}
