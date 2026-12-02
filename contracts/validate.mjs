import { getReviewProfile } from '../evaluation/review-profile.mjs';
import { createHash } from 'node:crypto';
export function requireThat(condition, code, detail = '') { if (!condition) throw new Error(code + (detail ? ': ' + detail : '')); }
export function text(value, code = 'INVALID_TEXT') { requireThat(typeof value === 'string' && value.trim().length > 0, code); }
export function id(value) { requireThat(typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/.test(value), 'INVALID_ID', String(value)); }
export function list(value, code, nonempty = true) { requireThat(Array.isArray(value) && (!nonempty || value.length > 0), code); }
export function unique(values, code = 'DUPLICATE_ID') { requireThat(new Set(values).size === values.length, code); }
export function jsonValue(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') { requireThat(Number.isFinite(value), 'NON_FINITE_NUMBER'); return; }
  requireThat(value && typeof value === 'object', 'INVALID_JSON');
  requireThat(Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null, 'INVALID_JSON');
  for (const [key, entry] of Object.entries(value)) {
    requireThat(!['__proto__', 'prototype', 'constructor'].includes(key), 'INVALID_PROPERTY', key); jsonValue(entry);
  }
}
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
}
export function digest(value) { return createHash('sha256').update(canonical(value)).digest('hex'); }
export function freeze(value) { if (value && typeof value === 'object' && !Object.isFrozen(value)) { for (const entry of Object.values(value)) freeze(entry); Object.freeze(value); } return value; }
export function finish(value) { return freeze(value); }
export function validateArtifact(artifact) {
  requireThat(['known', 'unknown'].includes(artifact?.dependencyCompleteness), 'DEPENDENCIES_REQUIRED');
  list(artifact.nodes, 'NODES_REQUIRED'); unique(artifact.nodes.map(n => n.id));
  const nodes = new Map(artifact.nodes.map(n => [n.id, n]));
  for (const n of artifact.nodes) {
    id(n.id); text(n.kind); requireThat(n.props && !Array.isArray(n.props) && typeof n.props === 'object', 'PROPS_REQUIRED'); jsonValue(n.props);
    requireThat(n.parentId === null || nodes.has(n.parentId), 'UNKNOWN_PARENT', n.id);
    list(n.dependsOn, 'DEPENDENCIES_REQUIRED', false); unique(n.dependsOn);
    requireThat(n.dependsOn.every(ref => nodes.has(ref)), 'UNKNOWN_DEPENDENCY', n.id);
  }
  const visiting = new Set(), visited = new Set();
  function walk(nodeId) {
    requireThat(!visiting.has(nodeId), 'CYCLE', nodeId); if (visited.has(nodeId)) return;
    visiting.add(nodeId); const n = nodes.get(nodeId);
    for (const ref of [...n.dependsOn, ...(n.parentId ? [n.parentId] : [])]) walk(ref);
    visiting.delete(nodeId); visited.add(nodeId);
  }
  for (const nodeId of nodes.keys()) walk(nodeId);
}
export function validateInput({ task, plan, artifact }) {
  jsonValue({ task, plan, artifact }); validateArtifact(artifact);
  id(task.id); text(task.purpose); text(task.audience); text(task.finalFormat);
  requireThat(['ui', 'web', 'graphic', 'ppt'].includes(task.medium), 'UNKNOWN_MEDIUM');
  list(task.requirements, 'REQUIREMENTS_REQUIRED'); unique(task.requirements.map(r => r.id));
  for (const r of task.requirements) { id(r.id); text(r.text); text(r.origin); requireThat(['confirmed', 'inferred', 'unresolved'].includes(r.status), 'INVALID_REQUIREMENT_STATUS'); }
  list(task.unknowns, 'UNKNOWNS_REQUIRED', false); list(task.authorizations, 'AUTHORIZATIONS_REQUIRED', false);
  unique(task.authorizations.map(a => a.id));
  for (const a of task.authorizations) { id(a.id); requireThat(a.scope === 'select', 'INVALID_AUTHORIZATION'); text(a.instruction); }
  id(plan.id); requireThat(Number.isInteger(plan.version) && plan.version > 0, 'INVALID_PLAN_VERSION');
  list(plan.sources, 'SOURCES_REQUIRED'); unique(plan.sources.map(s => s.id));
  for (const s of plan.sources) { id(s.id); text(s.type); text(s.version); text(s.reference); }
  list(plan.dimensions, 'DIMENSIONS_REQUIRED'); unique(plan.dimensions.map(d => d.id));
  for (const d of plan.dimensions) {
    id(d.id); text(d.label);
    requireThat(Number.isFinite(d.weight) && d.weight > 0, 'INVALID_WEIGHT');
    requireThat([d.min, d.max, d.threshold].every(Number.isFinite) && d.min < d.max && d.threshold >= d.min && d.threshold <= d.max, 'INVALID_SCALE');
    requireThat(plan.sources.some(s => s.id === d.sourceId), 'UNKNOWN_SOURCE');
    list(d.anchors, 'ANCHORS_REQUIRED'); requireThat(d.anchors.length >= 2, 'ANCHORS_REQUIRED'); unique(d.anchors.map(a => a.score));
    requireThat(d.anchors.some(a => a.score === d.min) && d.anchors.some(a => a.score === d.max), 'SCALE_ENDPOINT_ANCHORS_REQUIRED');
    for (const a of d.anchors) { requireThat(Number.isFinite(a.score) && a.score >= d.min && a.score <= d.max, 'INVALID_ANCHOR'); text(a.observation); }
  }
  list(plan.scenarios, 'SCENARIOS_REQUIRED'); unique(plan.scenarios.map(s => s.id));
  for (const s of plan.scenarios) { id(s.id); requireThat(['baseline', 'boundary', 'extreme'].includes(s.kind), 'INVALID_SCENARIO'); requireThat(['promised', 'probe'].includes(s.scope), 'INVALID_SCOPE'); text(s.question); requireThat(s.conditions && typeof s.conditions === 'object' && !Array.isArray(s.conditions), 'CONDITIONS_REQUIRED'); requireThat(Object.keys(s.conditions).length > 0, 'CONCRETE_CONDITIONS_REQUIRED', s.id); }
  requireThat(plan.scenarios.some(s => s.kind === 'baseline' && s.scope === 'promised'), 'BASELINE_REQUIRED');
  list(plan.checks, 'CHECKS_REQUIRED'); unique(plan.checks.map(c => c.id));
  for (const c of plan.checks) {
    id(c.id); requireThat(plan.dimensions.some(d => d.id === c.dimensionId), 'UNKNOWN_DIMENSION');
    requireThat(plan.scenarios.some(s => s.id === c.scenarioId), 'UNKNOWN_SCENARIO');
    requireThat(['preview', 'final'].includes(c.phase), 'INVALID_PHASE'); requireThat(['content', 'visual', 'measurement'].includes(c.method), 'INVALID_METHOD');
    list(c.targetIds, 'TARGETS_REQUIRED'); unique(c.targetIds); requireThat(c.targetIds.every(ref => artifact.nodes.some(n => n.id === ref)), 'UNKNOWN_OBJECT');
    list(c.requirementIds, 'REQUIREMENT_REFS_REQUIRED', false); requireThat(c.requirementIds.every(ref => task.requirements.some(r => r.id === ref)), 'UNKNOWN_REQUIREMENT');
  }
  for (const phase of ['preview', 'final']) {
    for (const d of plan.dimensions) for (const s of plan.scenarios) requireThat(plan.checks.some(c => c.phase === phase && c.dimensionId === d.id && c.scenarioId === s.id), 'COVERAGE_GAP', [phase, d.id, s.id].join('/'));
    for (const r of task.requirements.filter(r => r.status === 'confirmed')) requireThat(plan.checks.some(c => c.phase === phase && c.requirementIds.includes(r.id)), 'REQUIREMENT_COVERAGE_GAP', r.id);
  }
  list(plan.exclusions, 'EXCLUSIONS_REQUIRED', false); for (const e of plan.exclusions) { text(e.aspect); text(e.reason); }
  validateConcreteReview(task, plan);
  text(plan.exploration?.question); text(plan.exploration?.variable); text(plan.exploration?.invariant); list(plan.exploration?.risks, 'EXPLORATION_RISKS_REQUIRED');
}

function validateConcreteReview(task, plan) {
  const profile = getReviewProfile(task.medium), review = plan.review;
  requireThat(review && typeof review === 'object', 'REVIEW_REQUIRED');
  requireThat(review.profileId === profile.id && review.profileVersion === profile.version, 'REVIEW_PROFILE_MISMATCH');
  const customAspects = review.customAspects ?? [], customConditions = review.customConditions ?? [];
  for (const extras of [customAspects, customConditions]) {
    list(extras, 'INVALID_REVIEW_EXTENSION', false);
    for (const entry of extras) { id(entry.id); text(entry.title); text(entry.reason); }
  }
  const aspects = [...profile.aspects, ...customAspects], conditions = [...profile.conditions, ...customConditions];
  unique(aspects.map(a => a.id)); unique(conditions.map(c => c.id));
  for (const check of plan.checks) {
    const criterion = check.criterion;
    requireThat(criterion && typeof criterion === 'object', 'CRITERION_REQUIRED', check.id);
    requireThat(aspects.some(a => a.id === criterion.aspectId), 'UNKNOWN_REVIEW_ASPECT', check.id);
    text(criterion.question, 'CONCRETE_QUESTION_REQUIRED');
    list(criterion.inspect, 'INSPECTION_TARGETS_REQUIRED'); criterion.inspect.forEach(item => text(item));
    text(criterion.expected, 'EXPECTED_RESULT_REQUIRED'); text(criterion.failure, 'FAILURE_SIGNAL_REQUIRED');
  }
  function coverage(entries, definitions, key, known, referenceKey) {
    list(entries, 'REVIEW_COVERAGE_REQUIRED'); unique(entries.map(e => e[key]));
    requireThat(entries.length === definitions.length && definitions.every(d => entries.some(e => e[key] === d.id)), 'REVIEW_COVERAGE_GAP', key);
    for (const entry of entries) {
      requireThat(['applicable', 'not-applicable'].includes(entry.status), 'INVALID_APPLICABILITY');
      if (entry.status === 'not-applicable') {
        text(entry.reason, 'EXCLUSION_REASON_REQUIRED');
        requireThat(!entry[referenceKey] || entry[referenceKey].length === 0, 'EXCLUDED_REVIEW_HAS_CHECKS');
        if (key === 'aspectId') requireThat(!known.some(c => c.criterion.aspectId === entry.aspectId), 'EXCLUDED_REVIEW_HAS_CHECKS');
        continue;
      }
      list(entry[referenceKey], 'REVIEW_REFERENCES_REQUIRED'); unique(entry[referenceKey]);
      requireThat(entry[referenceKey].every(ref => known.some(item => item.id === ref)), 'UNKNOWN_REVIEW_REFERENCE');
      if (key === 'aspectId') {
        const checks = entry.checkIds.map(ref => known.find(c => c.id === ref));
        requireThat(checks.every(c => c.criterion.aspectId === entry.aspectId), 'REVIEW_ASPECT_MISMATCH');
        requireThat(['preview', 'final'].every(phase => checks.some(c => c.phase === phase)), 'REVIEW_PHASE_GAP');
      }
    }
  }
  coverage(review.coverage, aspects, 'aspectId', plan.checks, 'checkIds');
  coverage(review.conditions, conditions, 'conditionId', plan.scenarios, 'scenarioIds');
  requireThat(plan.checks.every(c => review.coverage.some(e => e.status === 'applicable' && e.checkIds.includes(c.id))), 'CHECK_REVIEW_GAP');
  requireThat(plan.scenarios.every(s => review.conditions.some(e => e.status === 'applicable' && e.scenarioIds.includes(s.id))), 'SCENARIO_REVIEW_GAP');
}
export function validateAssessment(observation) {
  if (observation.score === null) return;
  const assessment = observation.assessment;
  requireThat(assessment && typeof assessment === 'object', 'ASSESSMENT_REQUIRED');
  for (const field of ['location', 'impact', 'anchorReason', 'recommendation', 'counterEvidence']) text(assessment[field], 'ASSESSMENT_FIELD_REQUIRED');
}
