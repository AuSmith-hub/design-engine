import { assess } from '../evaluation/evidence.mjs';
import { comparisonFresh, convergenceFresh, feedbackIsOpen } from './review.mjs';
export function deliveryGate(run) {
  const blockers = [], checks = [...assess(run), ...assess(run, { phase: 'final' })];
  for (const c of checks) {
    if (c.status === 'unverified') blockers.push({ code: 'CHECK_UNVERIFIED', checkId: c.checkId });
    else if (c.scope === 'promised' && c.status !== 'pass') blockers.push({ code: 'CHECK_FAILED', checkId: c.checkId });
  }
  const fixtureEvidence = checks.filter(c => c.provenance === 'fixture').map(c => c.evidenceId);
  if (fixtureEvidence.length) blockers.push({ code: 'FIXTURE_EVIDENCE', evidenceIds: fixtureEvidence, reason: '合成评分不能授权正式交付；真实渲染与模型适配器尚未接入' });
  for (const r of run.task.requirements.filter(r => r.status === 'unresolved')) blockers.push({ code: 'REQUIREMENT_UNRESOLVED', requirementId: r.id });
  const comparison = run.comparisons.at(-1), convergence = run.convergence.at(-1);
  if (!comparison) blockers.push({ code: 'COMPARISON_MISSING' });
  else if (!comparisonFresh(run, comparison)) blockers.push({ code: 'COMPARISON_STALE', comparisonId: comparison.id });
  if (!convergence) blockers.push({ code: 'CONVERGENCE_MISSING' });
  else if (!convergenceFresh(run, convergence)) blockers.push({ code: 'CONVERGENCE_STALE', convergenceId: convergence.id });
  for (const f of run.feedback.filter(f => feedbackIsOpen(run, f))) blockers.push({ code: 'OPEN_FEEDBACK', feedbackId: f.id });
  if (convergence && convergence.feedbackIds.some(id => run.feedback.find(f => f.id === id)?.provenance === 'fixture')) blockers.push({ code: 'FIXTURE_FEEDBACK', reason: '模拟人的反馈不代表用户确认' });
  return { allowed: blockers.length === 0, versionId: run.currentVersion, planDigest: run.planDigest, checks, blockers };
}
