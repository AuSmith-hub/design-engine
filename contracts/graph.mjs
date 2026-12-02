import { digest, requireThat } from './validate.mjs';
export function impactOf(artifact, changedIds) {
  const nodes = artifact.nodes, byId = new Map(nodes.map(n => [n.id, n]));
  requireThat(changedIds.every(id => byId.has(id)), 'UNKNOWN_OBJECT');
  if (artifact.dependencyCompleteness === 'unknown') return nodes.map(n => n.id).sort();
  const direct = new Set(), affected = new Set();
  function include(id) {
    direct.add(id); affected.add(id);
    let node = byId.get(id);
    while (node?.parentId) { affected.add(node.parentId); node = byId.get(node.parentId); }
  }
  changedIds.forEach(include);
  // Descend only through directly affected containers. Dependencies may refer
  // to an ancestor whose aggregate changed, without invalidating its siblings.
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const node of nodes) if (!direct.has(node.id) && (direct.has(node.parentId) || node.dependsOn.some(ref => affected.has(ref)))) {
      include(node.id); expanded = true;
    }
  }
  return [...affected].sort();
}
export function subjectDigest(artifact, targetIds) {
  if (artifact.dependencyCompleteness === 'unknown') return digest(artifact);
  const nodes = new Map(artifact.nodes.map(n => [n.id, n]));
  const full = new Set(targetIds), context = new Set(); let expanded = true;
  while (expanded) {
    expanded = false;
    for (const n of artifact.nodes) if (full.has(n.parentId) && !full.has(n.id)) { full.add(n.id); expanded = true; }
    for (const id of [...full]) for (const dep of nodes.get(id).dependsOn) if (!full.has(dep)) { full.add(dep); expanded = true; }
  }
  for (const id of full) { let n = nodes.get(id); while (n?.parentId) { context.add(n.parentId); n = nodes.get(n.parentId); } }
  return digest([...new Set([...full, ...context])].sort().map(id => nodes.get(id)));
}
