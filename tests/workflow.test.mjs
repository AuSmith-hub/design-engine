import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, open } from 'node:fs/promises';
import { join } from 'node:path';
import { temporaryProject } from './helpers/project.mjs';
import { createRecord, dispatch, readRecord } from '../runtime/runs.mjs';
import { verifyResource } from '../runtime/resources.mjs';
async function setup(t) {
  const project = await temporaryProject(t);
  await createRecord(project, {
    runId: 'work',
    requestId: 'create',
    title: '设计',
    medium: 'web',
    objective: '验证真实进度',
    nextStep: '定义流程',
  });
  return project;
}
async function send(project, command) {
  const { snapshot } = await readRecord(project, 'work');
  return dispatch(project, 'work', {
    requestId: 'r-' + snapshot.revision,
    expectedRevision: snapshot.revision,
    command,
  });
}
const graph = {
  nodes: [
    { id: 'design', label: '候选设计' },
    { id: 'review', label: '逐项评审' },
    { id: 'deliver', label: '交付检查' },
  ],
  edges: [
    { from: 'design', to: 'review', kind: 'dependency' },
    { from: 'review', to: 'deliver', kind: 'dependency' },
    { from: 'review', to: 'design', kind: 'iteration' },
  ],
};
test('dependencies, retries and iteration edges preserve actual node history', async (t) => {
  const p = await setup(t);
  await send(p, { type: 'workflow.define', input: graph });
  await assert.rejects(
    send(p, {
      type: 'node.start',
      input: { nodeId: 'review', summary: '评审' },
    }),
    /DEPENDENCY_NOT_DONE/,
  );
  for (const nodeId of ['design', 'review']) {
    await send(p, { type: 'node.start', input: { nodeId, summary: '开始' } });
    await send(p, {
      type: 'node.finish',
      input: { nodeId, summary: '完成记录' },
    });
  }
  await send(p, {
    type: 'node.retry',
    input: { nodeId: 'design', summary: '根据反馈再改一轮' },
  });
  let r = await readRecord(p, 'work');
  assert.equal(r.snapshot.workflow.nodes[0].status, 'pending');
  assert.equal(r.snapshot.workflow.nodes[1].status, 'stale');
  assert.equal(r.snapshot.workflow.nodes[0].attempt, 1);
  await send(p, {
    type: 'node.start',
    input: { nodeId: 'design', summary: '第二轮' },
  });
  r = await readRecord(p, 'work');
  assert.equal(r.snapshot.workflow.nodes[0].attempt, 2);
  assert.equal(r.snapshot.delivery.allowed, false);
});
test('cyclic dependencies and duplicate graph identities are rejected without writing', async (t) => {
  const p = await setup(t);
  await assert.rejects(
    send(p, {
      type: 'workflow.define',
      input: {
        ...graph,
        edges: [
          ...graph.edges,
          { from: 'review', to: 'design', kind: 'dependency' },
        ],
      },
    }),
    /DEPENDENCY_CYCLE/,
  );
  assert.equal((await readRecord(p, 'work')).snapshot.revision, 1);
});
test('attached resource checks are bound to file bytes and remain inside the project', async (t) => {
  const p = await setup(t);
  await writeFile(join(p, 'draft.html'), '<h1>真实候选</h1>');
  await send(p, {
    type: 'resource.attach',
    input: {
      id: 'draft',
      label: '候选 A',
      path: 'draft.html',
      kind: 'artifact',
    },
  });
  assert.equal((await verifyResource(p, 'work', 'draft')).bytesMatch, true);
  await writeFile(join(p, 'draft.html'), 'changed');
  await assert.rejects(verifyResource(p, 'work', 'draft'), /RESOURCE_CHANGED/);
  await assert.rejects(
    send(p, {
      type: 'resource.attach',
      input: {
        id: 'outside',
        label: 'outside',
        path: '../outside.html',
        kind: 'evidence',
      },
    }),
    /UNSAFE_PROJECT_PATH/,
  );
});
test('feedback and brief updates survive reopening without pretending to pass delivery', async (t) => {
  const p = await setup(t);
  await send(p, {
    type: 'brief.update',
    input: { objective: '新的已确认目的', nextStep: '比较方向' },
  });
  await send(p, {
    type: 'feedback.add',
    input: { id: 'human-note', text: '标题区域重复，请比较列表形式' },
  });
  let r = await readRecord(p, 'work');
  assert.equal(r.snapshot.brief.objective, '新的已确认目的');
  assert.equal(r.snapshot.notes[0].status, 'open');
  await send(p, {
    type: 'feedback.resolve',
    input: { id: 'human-note', reason: '已用候选对照回应意见' },
  });
  r = await readRecord(p, 'work');
  assert.equal(r.snapshot.notes[0].status, 'resolved');
  assert.equal(r.snapshot.delivery.allowed, false);
});

test('large design files are hashed in a stream without preview-size restrictions', async (t) => {
  const p = await setup(t),
    file = await open(join(p, 'large.pptx'), 'w');
  await file.truncate(17 * 1024 * 1024);
  await file.close();
  await send(p, {
    type: 'resource.attach',
    input: {
      id: 'large',
      label: 'Large presentation',
      kind: 'artifact',
      path: 'large.pptx',
    },
  });
  const resource = await verifyResource(p, 'work', 'large');
  assert.equal(resource.bytes, 17 * 1024 * 1024);
  assert.equal(resource.bytesMatch, true);
});
