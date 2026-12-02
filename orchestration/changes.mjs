import { requireThat, text, id, jsonValue, digest, finish, list, unique } from '../contracts/validate.mjs';
import { subjectDigest, impactOf } from '../contracts/graph.mjs';
import { versionOf, assertCurrent } from './state.mjs';
export { impactOf };
function commit(run, artifact, event, protection) {
  const next = structuredClone(run), previous = versionOf(run); const versionId = 'v' + (run.versions.length + 1);
  next.versions.push({ id: versionId, parentVersion: previous.id, digest: digest(artifact), artifact }); next.currentVersion = versionId;
  next.protectedProperties = protection;
  next.changes.push({ ...event, versionId, impactedIds: impactOf(artifact, event.changes.map(c => c.objectId)),
    invalidatedCheckIds: run.plan.checks.filter(c => c.phase === 'final' || subjectDigest(previous.artifact, c.targetIds) !== subjectDigest(artifact, c.targetIds)).map(c => c.id) });
  return finish(next);
}
export function applyChange(run, change) {
  assertCurrent(run, change.baseVersion); id(change.id); requireThat(!run.changes.some(c => c.id === change.id), 'DUPLICATE_ID');
  requireThat(['human', 'ai'].includes(change.actor), 'INVALID_ACTOR'); text(change.rationale);
  list(change.changes, 'CHANGES_REQUIRED'); list(change.targetDimensions, 'DIMENSIONS_REQUIRED'); list(change.risks, 'RISKS_REQUIRED', false); list(change.feedbackIds, 'FEEDBACK_REFS_REQUIRED', false);
  requireThat([...change.targetDimensions, ...change.risks].every(ref => run.plan.dimensions.some(d => d.id === ref)), 'UNKNOWN_DIMENSION');
  requireThat(change.feedbackIds.every(ref => run.feedback.some(f => f.id === ref && f.status === 'open')), 'UNKNOWN_FEEDBACK');
  unique(change.changes.map(c => JSON.stringify([c.objectId, c.property])), 'DUPLICATE_PROPERTY');
  const artifact = structuredClone(versionOf(run).artifact), protection = structuredClone(run.protectedProperties), actual = [];
  for (const patch of change.changes) {
    const object = artifact.nodes.find(n => n.id === patch.objectId); requireThat(object, 'UNKNOWN_OBJECT', patch.objectId);
    requireThat(typeof patch.property === 'string' && !['__proto__', 'prototype', 'constructor'].includes(patch.property), 'INVALID_PROPERTY');
    requireThat(Object.hasOwn(object.props, patch.property), 'UNKNOWN_PROPERTY'); jsonValue(patch.value);
    const key = JSON.stringify([patch.objectId, patch.property]);
    requireThat(change.actor !== 'ai' || !Object.hasOwn(protection, key), 'HUMAN_EDIT_CONFLICT', key);
    if (digest(object.props[patch.property]) === digest(patch.value)) continue;
    actual.push({ ...structuredClone(patch), before: structuredClone(object.props[patch.property]) }); object.props[patch.property] = structuredClone(patch.value);
    if (change.actor === 'human') protection[key] = { changeId: change.id, value: structuredClone(patch.value) };
  }
  requireThat(actual.length, 'NO_CHANGE');
  if (change.actor === 'ai') for (const key of Object.keys(run.protectedProperties)) {
    const [protectedId] = JSON.parse(key);
    const externalChanges = actual.filter(c => c.objectId !== protectedId);
    if (externalChanges.length) {
      const externalArtifact = structuredClone(versionOf(run).artifact);
      for (const patch of externalChanges) externalArtifact.nodes.find(n => n.id === patch.objectId).props[patch.property] = patch.value;
      requireThat(subjectDigest(versionOf(run).artifact, [protectedId]) === subjectDigest(externalArtifact, [protectedId]), 'HUMAN_DEPENDENCY_CONFLICT', protectedId);
    }
  }
  return commit(run, artifact, { ...structuredClone(change), changes: actual, protectedBefore: structuredClone(run.protectedProperties) }, protection);
}
export function undoChange(run, request) {
  assertCurrent(run, request.baseVersion); id(request.id); requireThat(!run.changes.some(c => c.id === request.id), 'DUPLICATE_ID');
  requireThat(request.actor === 'human', 'HUMAN_UNDO_REQUIRED');
  const change = run.changes.at(-1); requireThat(change && change.id === request.changeId && !change.undoOf, 'LATEST_CHANGE_REQUIRED');
  const artifact = structuredClone(versionOf(run, change.baseVersion).artifact);
  return commit(run, artifact, { id: request.id, baseVersion: run.currentVersion, actor: 'human', undoOf: change.id,
    rationale: '撤销上一笔有效编辑', changes: change.changes.map(c => ({ ...c, before: c.value, value: c.before })),
    targetDimensions: change.targetDimensions, risks: change.risks, feedbackIds: [], protectedBefore: structuredClone(run.protectedProperties) }, structuredClone(change.protectedBefore));
}

export function releaseProtection(run, request) {
  assertCurrent(run, request.baseVersion); requireThat(request.actor === 'human', 'HUMAN_INSTRUCTION_REQUIRED');
  id(request.id); text(request.instruction); list(request.properties, 'PROPERTIES_REQUIRED');
  requireThat(!run.protectionReleases.some(r => r.id === request.id), 'DUPLICATE_ID');
  const keys = request.properties.map(p => JSON.stringify([p.objectId, p.property])); unique(keys, 'DUPLICATE_PROPERTY');
  requireThat(keys.every(key => Object.hasOwn(run.protectedProperties, key)), 'PROTECTION_NOT_FOUND');
  const next = structuredClone(run);
  for (const key of keys) delete next.protectedProperties[key];
  next.protectionReleases.push(structuredClone(request)); return finish(next);
}
