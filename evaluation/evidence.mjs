import { requireThat, text, id, list, finish, validateAssessment } from '../contracts/validate.mjs';
import { subjectDigest } from '../contracts/graph.mjs';
import { versionOf, assertCurrent } from '../orchestration/state.mjs';
export function recordEvidence(run, observation) {
  assertCurrent(run, observation.versionId); id(observation.id); requireThat(!run.evidence.some(e => e.id === observation.id), 'DUPLICATE_ID');
  requireThat(observation.planDigest === run.planDigest, 'RUBRIC_MISMATCH');
  const check = run.plan.checks.find(c => c.id === observation.checkId); requireThat(check, 'UNKNOWN_CHECK');
  const dimension = run.plan.dimensions.find(d => d.id === check.dimensionId);
  requireThat(observation.score === null || (Number.isFinite(observation.score) && observation.score >= dimension.min && observation.score <= dimension.max), 'SCORE_RANGE');
  validateAssessment(observation);
  text(observation.observation); text(observation.uncertainty); list(observation.evidenceRefs, 'EVIDENCE_REFS_REQUIRED'); observation.evidenceRefs.forEach(ref => text(ref));
  // The first implementation has no trusted renderer/model adapter. Relabeling
  // fixture data as tool or model output must not turn it into live evidence.
  requireThat(observation.provenance?.kind === 'fixture', 'ADAPTER_NOT_CONNECTED', 'Only explicitly synthetic evidence is supported in this milestone');
  text(observation.provenance.actor); text(observation.provenance.reference);
  requireThat(observation.format === (check.phase === 'final' ? run.task.finalFormat : 'preview'), 'FORMAT_MISMATCH');
  const failures = observation.failures ?? []; list(failures, 'INVALID_FAILURES', false); failures.forEach(item => text(item));
  const next = structuredClone(run), version = versionOf(run);
  next.evidence.push({ ...structuredClone(observation), failures: structuredClone(failures), method: check.method,
    artifactDigest: version.digest, subjectDigest: subjectDigest(version.artifact, check.targetIds),
    status: failures.length ? 'fail' : observation.score === null ? 'unverified' : observation.score >= dimension.threshold ? 'pass' : 'fail' });
  return finish(next);
}
export function assess(run, { versionId = run.currentVersion, phase = 'preview' } = {}) {
  requireThat(['preview', 'final'].includes(phase), 'INVALID_PHASE'); const version = versionOf(run, versionId);
  const allowedVersions = new Set(); let ancestor = version;
  while (ancestor) { allowedVersions.add(ancestor.id); ancestor = ancestor.parentVersion ? versionOf(run, ancestor.parentVersion) : null; }
  return run.plan.checks.filter(c => c.phase === phase).map(check => {
    const fingerprint = subjectDigest(version.artifact, check.targetIds), scenario = run.plan.scenarios.find(s => s.id === check.scenarioId);
    const observation = run.evidence.findLast(e => e.checkId === check.id && e.planDigest === run.planDigest && allowedVersions.has(e.versionId)
      && e.subjectDigest === fingerprint && (phase !== 'final' || (e.versionId === versionId && e.artifactDigest === version.digest && e.format === run.task.finalFormat)));
    return { checkId: check.id, dimensionId: check.dimensionId, scenarioId: check.scenarioId, targetIds: check.targetIds, phase,
      scope: scenario.scope, status: observation?.status ?? 'unverified', score: observation?.score ?? null,
      evidenceId: observation?.id ?? null, evidenceVersion: observation?.versionId ?? null,
      provenance: observation?.provenance.kind ?? null, reused: !!observation && observation.versionId !== versionId };
  });
}
export function qualified(report) { return report.length > 0 && report.every(c => c.status !== 'unverified' && (c.scope === 'probe' || c.status === 'pass')); }
