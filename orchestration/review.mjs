import { requireThat, text, id, list, unique, digest, finish } from '../contracts/validate.mjs';
import { subjectDigest } from '../contracts/graph.mjs';
import { versionOf } from './state.mjs';
import { assess, qualified } from '../evaluation/evidence.mjs';
import { compareVersions } from '../evaluation/compare.mjs';
export function comparisonSignature(run, versionIds) {
  return digest({ planDigest: run.planDigest, protectionReleases: run.protectionReleases, candidates: versionIds.map(versionId => ({ versionId, digest: versionOf(run, versionId).digest, checks: assess(run, { versionId }) })) });
}
export function comparisonFresh(run, comparison) { return !!comparison && comparison.versionIds.includes(run.currentVersion) && comparison.signature === comparisonSignature(run, comparison.versionIds); }
export function recordComparison(run, input) {
  id(input.id); requireThat(!run.comparisons.some(c => c.id === input.id), 'DUPLICATE_ID'); text(input.reason); list(input.versionIds, 'CANDIDATES_REQUIRED');
  unique(input.versionIds); requireThat(input.versionIds.length >= 2 && input.versionIds.includes(run.currentVersion), 'CANDIDATES_REQUIRED');
  for (const versionId of input.versionIds) { versionOf(run, versionId); requireThat(qualified(assess(run, { versionId })), 'CANDIDATE_NOT_QUALIFIED', versionId); }
  requireThat(new Set(input.versionIds.map(v => versionOf(run, v).digest)).size >= 2, 'DISTINCT_CANDIDATES_REQUIRED');
  const next = structuredClone(run);
  next.comparisons.push({ ...structuredClone(input), planDigest: run.planDigest, signature: comparisonSignature(run, input.versionIds),
    pairs: input.versionIds.slice(1).map(v => compareVersions(run, input.versionIds[0], v)) });
  return finish(next);
}
function comparisonFor(run, id) { const value = run.comparisons.find(c => c.id === id); requireThat(value, 'COMPARISON_MISSING'); return value; }
export function recordFeedback(run, input) {
  id(input.id); requireThat(!run.feedback.some(f => f.id === input.id), 'DUPLICATE_ID'); text(input.raw);
  requireThat(['human', 'ai'].includes(input.actor), 'INVALID_ACTOR');
  if (input.actor === 'ai') requireThat(run.task.authorizations.some(a => a.id === input.authorizationId && a.scope === 'select'), 'AUTHORIZATION_REQUIRED');
  requireThat(['fixture', 'human', 'model'].includes(input.provenance) && (input.actor !== 'human' || input.provenance !== 'model'), 'INVALID_PROVENANCE');
  requireThat(['selection', 'request', 'comment'].includes(input.kind), 'INVALID_FEEDBACK_KIND');
  const comparison = comparisonFor(run, input.comparisonId); requireThat(comparisonFresh(run, comparison), 'COMPARISON_STALE');
  if (input.kind === 'selection') { versionOf(run, input.selectedVersionId); requireThat(comparison.versionIds.includes(input.selectedVersionId), 'SELECTION_MISMATCH'); }
  if (input.ranking) { list(input.ranking, 'INVALID_RANKING'); input.ranking.forEach(tier => list(tier, 'INVALID_RANKING')); unique(input.ranking.flat(), 'INVALID_RANKING'); requireThat(input.ranking.flat().every(v => comparison.versionIds.includes(v)), 'INVALID_RANKING'); }
  for (const annotation of input.annotations ?? []) {
    const version = versionOf(run, annotation.versionId); requireThat(comparison.versionIds.includes(version.id), 'ANNOTATION_VERSION');
    list(annotation.objectIds, 'ANNOTATION_TARGETS', false); requireThat(annotation.objectIds.every(ref => version.artifact.nodes.some(n => n.id === ref)), 'UNKNOWN_OBJECT');
    requireThat(Number.isFinite(annotation.canvas?.width) && annotation.canvas.width > 0 && Number.isFinite(annotation.canvas?.height) && annotation.canvas.height > 0, 'ANNOTATION_CANVAS');
    list(annotation.points, 'ANNOTATION_POINTS');
    requireThat(annotation.points.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && p[0] >= 0 && p[0] <= annotation.canvas.width && p[1] >= 0 && p[1] <= annotation.canvas.height), 'ANNOTATION_POINTS');
  }
  const next = structuredClone(run); next.feedback.push({ ...structuredClone(input), versionId: run.currentVersion, comparisonSignature: comparison.signature, status: input.kind === 'request' ? 'open' : 'recorded' }); return finish(next);
}
function feedbackTargets(run, feedback) {
  const targets = [...new Set((feedback.annotations ?? []).flatMap(a => a.objectIds))];
  return targets.length ? targets : versionOf(run).artifact.nodes.map(n => n.id);
}
export function feedbackIsOpen(run, feedback) {
  if (feedback.kind !== 'request') return false;
  return feedback.status !== 'resolved' || feedback.resolution.subjectDigest !== subjectDigest(versionOf(run).artifact, feedbackTargets(run, feedback));
}
export function resolveFeedback(run, feedbackId, resolution) {
  const feedback = run.feedback.find(f => f.id === feedbackId); requireThat(feedback && feedback.kind === 'request', 'UNKNOWN_FEEDBACK'); text(resolution.reason);
  const change = run.changes.find(c => c.id === resolution.changeId);
  requireThat(change && change.feedbackIds.includes(feedbackId) && change.versionId === run.currentVersion, 'CHANGE_REQUIRED');
  const explicitTargets = (feedback.annotations ?? []).flatMap(a => a.objectIds);
  requireThat(!explicitTargets.length || explicitTargets.some(id => change.impactedIds.includes(id)), 'FEEDBACK_TARGET_UNCHANGED');
  requireThat(qualified(assess(run)), 'REGRESSION_REQUIRED');
  const next = structuredClone(run), target = next.feedback.find(f => f.id === feedbackId);
  target.status = 'resolved'; target.resolution = { ...structuredClone(resolution), versionId: run.currentVersion, subjectDigest: subjectDigest(versionOf(run).artifact, feedbackTargets(run, feedback)) }; return finish(next);
}
export function recordConvergence(run, input) {
  id(input.id); requireThat(!run.convergence.some(c => c.id === input.id), 'DUPLICATE_ID'); text(input.reason);
  requireThat(input.selectedVersionId === run.currentVersion, 'SELECTION_MISMATCH');
  const comparison = comparisonFor(run, input.comparisonId); requireThat(comparisonFresh(run, comparison), 'COMPARISON_STALE');
  requireThat(qualified(assess(run)), 'REGRESSION_REQUIRED');
  requireThat(!run.feedback.some(f => feedbackIsOpen(run, f)), 'OPEN_FEEDBACK');
  list(input.feedbackIds, 'FEEDBACK_REQUIRED'); unique(input.feedbackIds);
  const feedback = input.feedbackIds.map(ref => { const f = run.feedback.find(f => f.id === ref); requireThat(f, 'UNKNOWN_FEEDBACK'); return f; });
  const selection = run.feedback.findLast(f => f.kind === 'selection' && f.comparisonId === comparison.id && f.comparisonSignature === comparison.signature);
  requireThat(selection && input.feedbackIds.includes(selection.id) && selection.selectedVersionId === run.currentVersion, 'SELECTION_MISMATCH');
  const next = structuredClone(run); next.convergence.push({ ...structuredClone(input), versionId: run.currentVersion,
    planDigest: run.planDigest, comparisonSignature: comparison.signature, feedbackSignature: digest(feedback), feedbackLedgerSignature: digest(run.feedback) }); return finish(next);
}
export function convergenceFresh(run, convergence) {
  if (!convergence || convergence.versionId !== run.currentVersion || convergence.planDigest !== run.planDigest) return false;
  const comparison = run.comparisons.find(c => c.id === convergence.comparisonId);
  return comparison?.id === run.comparisons.at(-1)?.id && comparisonFresh(run, comparison) && convergence.comparisonSignature === comparison.signature
    && convergence.feedbackLedgerSignature === digest(run.feedback)
    && convergence.feedbackSignature === digest(convergence.feedbackIds.map(id => run.feedback.find(f => f.id === id)))
    && !run.feedback.some(f => feedbackIsOpen(run, f));
}
