import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { temporaryProject } from './helpers/project.mjs';
import { createRecord, dispatch, readRecord } from '../runtime/runs.mjs';
import { verifyResource } from '../runtime/resources.mjs';
test('retry visibly invalidates linked resource references without deleting history', async (t) => {
  const project = await temporaryProject(t);
  await createRecord(project, {
    runId: 'run',
    requestId: 'create',
    title: 'Retry evidence',
    medium: 'ui',
    objective: 'Preserve history without claiming freshness',
    nextStep: 'Render',
  });
  const send = async (command) => {
    const { snapshot } = await readRecord(project, 'run');
    return dispatch(project, 'run', {
      requestId: 'cmd-' + snapshot.revision,
      expectedRevision: snapshot.revision,
      command,
    });
  };
  await send({
    type: 'workflow.define',
    input: {
      nodes: [
        { id: 'render', label: 'Render' },
        { id: 'review', label: 'Review' },
      ],
      edges: [{ from: 'render', to: 'review', kind: 'dependency' }],
    },
  });
  for (const nodeId of ['render', 'review']) {
    await send({ type: 'node.start', input: { nodeId, summary: 'Start' } });
    await send({ type: 'node.finish', input: { nodeId, summary: 'Finished' } });
  }
  await writeFile(join(project, 'evidence.txt'), 'Actual recorded observation');
  await send({
    type: 'resource.attach',
    input: {
      id: 'evidence-v1',
      label: 'Review evidence',
      kind: 'evidence',
      nodeId: 'review',
      path: 'evidence.txt',
    },
  });
  await send({
    type: 'node.retry',
    input: { nodeId: 'render', summary: 'Revise rendering' },
  });
  const resource = await verifyResource(project, 'run', 'evidence-v1');
  assert.match(resource.stale.reason, /重新验证/);
  assert.equal(resource.bytesMatch, true);
  assert.equal(
    (await readRecord(project, 'run')).snapshot.resources[0].nodeAttempt,
    1,
  );
});
