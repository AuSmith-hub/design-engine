import { requireThat, text, id, unique } from '../contracts/validate.mjs';
export const workflowTypes = new Set([
  'workflow.define',
  'workflow.extend',
  'node.start',
  'node.finish',
  'node.block',
  'node.wait',
  'node.retry',
  'brief.update',
  'resource.attach',
  'feedback.add',
  'feedback.resolve',
]);
function validateGraph(nodes, edges) {
  requireThat(
    Array.isArray(nodes) && nodes.length > 0 && nodes.length <= 120,
    'INVALID_WORKFLOW',
  );
  requireThat(Array.isArray(edges), 'INVALID_EDGES');
  unique(nodes.map((n) => n.id));
  for (const node of nodes) {
    id(node.id);
    requireThat(
      !['constructor', 'prototype', '__proto__'].includes(node.id),
      'INVALID_ID',
    );
    text(node.label);
    text(node.stage);
  }
  const ids = new Set(nodes.map((n) => n.id));
  unique(edges.map((e) => [e.from, e.to, e.kind].join(':')));
  for (const edge of edges)
    requireThat(
      ids.has(edge.from) &&
        ids.has(edge.to) &&
        edge.from !== edge.to &&
        ['dependency', 'iteration'].includes(edge.kind),
      'INVALID_EDGE',
    );
  const visiting = new Set(),
    done = new Set();
  function walk(node) {
    requireThat(!visiting.has(node), 'DEPENDENCY_CYCLE');
    if (done.has(node)) return;
    visiting.add(node);
    for (const edge of edges.filter(
      (e) => e.kind === 'dependency' && e.from === node,
    ))
      walk(edge.to);
    visiting.delete(node);
    done.add(node);
  }
  for (const node of ids) walk(node);
}
export function applyWorkflow(snapshot, command, event) {
  const input = command.input;
  requireThat(input && typeof input === 'object', 'INVALID_COMMAND_INPUT');
  if (command.type === 'brief.update') {
    requireThat(
      Object.keys(input).length > 0 &&
        Object.keys(input).every((k) =>
          ['objective', 'nextStep', 'title'].includes(k),
        ),
      'INVALID_BRIEF',
    );
    for (const [key, value] of Object.entries(input)) {
      text(value);
      if (key === 'title') snapshot.title = value;
      else snapshot.brief[key] = value;
    }
    return snapshot;
  }
  if (command.type.startsWith('workflow.')) {
    const previous = snapshot.workflow ?? { nodes: [], edges: [] };
    if (command.type === 'workflow.define')
      requireThat(!snapshot.workflow, 'WORKFLOW_ALREADY_DEFINED');
    const fresh = (input.nodes ?? []).map((n) => ({
      id: n.id,
      label: n.label,
      stage: n.stage ?? n.id,
      status: 'pending',
      attempt: 0,
      summary: '',
      updatedAt: event.recordedAt,
    }));
    const nodes = [...previous.nodes, ...fresh],
      edges = [...previous.edges, ...(input.edges ?? [])];
    validateGraph(nodes, edges);
    for (const edge of input.edges ?? [])
      if (edge.kind === 'dependency')
        requireThat(
          !previous.nodes.some(
            (n) => n.id === edge.to && n.status !== 'pending',
          ),
          'WORKFLOW_NODE_IN_USE',
        );
    snapshot.workflow = { nodes, edges };
    return snapshot;
  }
  if (command.type === 'resource.attach') {
    requireThat(
      ['artifact', 'evidence'].includes(input.kind),
      'INVALID_RESOURCE_KIND',
    );
    id(input.id);
    text(input.label);
    requireThat(event.resource, 'RESOURCE_METADATA_REQUIRED');
    if (input.nodeId)
      requireThat(
        snapshot.workflow?.nodes.some((n) => n.id === input.nodeId),
        'UNKNOWN_NODE',
      );
    snapshot.resources ??= [];
    requireThat(
      !snapshot.resources.some((r) => r.id === input.id),
      'DUPLICATE_RESOURCE',
    );
    snapshot.resources.push({
      id: input.id,
      label: input.label,
      kind: input.kind,
      nodeId: input.nodeId ?? null,
      versionId: snapshot.engine?.currentVersion ?? null,
      nodeAttempt:
        snapshot.workflow?.nodes.find((n) => n.id === input.nodeId)?.attempt ??
        null,
      ...event.resource,
      attachedAt: event.recordedAt,
    });
    return snapshot;
  }
  if (command.type === 'feedback.add') {
    id(input.id);
    text(input.text);
    requireThat(input.text.length <= 12000, 'FEEDBACK_TOO_LONG');
    if (input.nodeId)
      requireThat(
        snapshot.workflow?.nodes.some((n) => n.id === input.nodeId),
        'UNKNOWN_NODE',
      );
    snapshot.notes ??= [];
    requireThat(
      !snapshot.notes.some((n) => n.id === input.id),
      'DUPLICATE_FEEDBACK',
    );
    snapshot.notes.push({
      id: input.id,
      text: input.text,
      nodeId: input.nodeId ?? null,
      status: 'open',
      createdAt: event.recordedAt,
    });
    return snapshot;
  }
  if (command.type === 'feedback.resolve') {
    const note = snapshot.notes?.find((n) => n.id === input.id);
    requireThat(note && note.status === 'open', 'FEEDBACK_NOT_OPEN');
    text(input.reason);
    note.status = 'resolved';
    note.resolution = { reason: input.reason, recordedAt: event.recordedAt };
    return snapshot;
  }
  const node = snapshot.workflow?.nodes.find((n) => n.id === input.nodeId);
  requireThat(node, 'UNKNOWN_NODE');
  text(input.summary);
  const dependencies = snapshot.workflow.edges.filter(
    (e) => e.kind === 'dependency',
  );
  if (command.type === 'node.start') {
    requireThat(
      ['pending', 'stale', 'waiting'].includes(node.status),
      'INVALID_NODE_TRANSITION',
    );
    requireThat(
      dependencies
        .filter((e) => e.to === node.id)
        .every(
          (e) =>
            snapshot.workflow.nodes.find((n) => n.id === e.from).status ===
            'done',
        ),
      'DEPENDENCY_NOT_DONE',
    );
    node.status = 'running';
    node.attempt++;
    node.startedAt = event.recordedAt;
  } else if (command.type === 'node.finish') {
    requireThat(node.status === 'running', 'INVALID_NODE_TRANSITION');
    node.status = 'done';
  } else if (command.type === 'node.block') {
    requireThat(
      ['running', 'pending', 'waiting'].includes(node.status),
      'INVALID_NODE_TRANSITION',
    );
    node.status = 'blocked';
  } else if (command.type === 'node.wait') {
    requireThat(node.status === 'running', 'INVALID_NODE_TRANSITION');
    node.status = 'waiting';
  } else if (command.type === 'node.retry') {
    requireThat(
      ['done', 'blocked', 'waiting'].includes(node.status),
      'INVALID_NODE_TRANSITION',
    );
    const affected = new Set();
    function descend(from) {
      for (const edge of dependencies.filter((e) => e.from === from))
        if (!affected.has(edge.to)) {
          affected.add(edge.to);
          descend(edge.to);
        }
    }
    descend(node.id);
    requireThat(
      !snapshot.workflow.nodes.some(
        (n) => affected.has(n.id) && n.status === 'running',
      ),
      'DEPENDENT_RUNNING',
    );
    for (const dependent of snapshot.workflow.nodes.filter(
      (n) => affected.has(n.id) && n.status !== 'pending',
    )) {
      dependent.status = 'stale';
      dependent.summary = '上游重试，等待重新验证';
      dependent.updatedAt = event.recordedAt;
    }
    for (const resource of snapshot.resources ?? [])
      if (resource.nodeId === node.id || affected.has(resource.nodeId))
        resource.stale = {
          recordedAt: event.recordedAt,
          reason: '节点或上游已重试，需要重新验证',
        };
    node.status = 'pending';
  }
  node.summary = input.summary;
  node.updatedAt = event.recordedAt;
  snapshot.activity = {
    stage: node.stage,
    status: node.status,
    summary: input.summary,
    recordedAt: event.recordedAt,
    source: 'caller-report',
  };
  return snapshot;
}
