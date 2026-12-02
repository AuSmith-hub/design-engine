import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateReasoningBudget } from '../orchestration/budget.mjs';
const decisions = [
  { id: 'global-style', level: 'whole', impact: 2, uncertainty: 1, failureCost: 1, disagreement: 0, minimum: 1 },
  { id: 'chart-truth', level: 'component', impact: 4, uncertainty: 5, failureCost: 5, disagreement: 4, minimum: 1 }
];
test('按影响和风险分配预算，关键局部可高于整体细修', () => {
  const result = allocateReasoningBudget({ totalUnits: 20, decisions });
  assert.equal(result.allocations.reduce((sum, d) => sum + d.units, 0), 20);
  assert.ok(result.allocations[1].units > result.allocations[0].units);
  assert.ok(result.allocations.every(d => d.reason.length > 0));
});
test('预算不足或风险无效不能偷偷降低最低分配', () => {
  assert.throws(() => allocateReasoningBudget({ totalUnits: 1, decisions }), /INSUFFICIENT_BUDGET/);
  assert.throws(() => allocateReasoningBudget({ totalUnits: 20, decisions: [{ ...decisions[0], impact: NaN }] }), /INVALID_PRIORITY/);
});
