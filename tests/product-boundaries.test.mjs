import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { temporaryProject } from './helpers/project.mjs';
import { initializeProject, uninstallProject } from '../runtime/install.mjs';
import { createRecord, dispatch, readRecord } from '../runtime/runs.mjs';
test('update retains configured specialist roots and uninstall rejects forged ownership', async (t) => {
  const p = await temporaryProject(t),
    skills = await temporaryProject(t);
  await mkdir(join(skills, 'ui-ux-pro-max'));
  await writeFile(
    join(skills, 'ui-ux-pro-max/SKILL.md'),
    '---\nname: ui-ux-pro-max\ndescription: UI testing support\n---\n',
  );
  await initializeProject(p, { skillRoots: [skills] });
  await initializeProject(p);
  const lock = JSON.parse(
    await readFile(join(p, '.design-engine/skills.lock.json'), 'utf8'),
  );
  const skillFile = await realpath(join(skills, 'ui-ux-pro-max/SKILL.md'));
  assert(lock.skills.some((s) => s.file === skillFile));
  const file = join(p, '.design-engine/managed.json'),
    manifest = JSON.parse(await readFile(file, 'utf8'));
  manifest.files['important.txt'] = 'a'.repeat(64);
  await writeFile(file, JSON.stringify(manifest));
  await assert.rejects(uninstallProject(p), /INVALID_INSTALL_MANIFEST/);
  assert.equal(
    (
      await readFile(join(p, '.agents/skills/design-engine/SKILL.md'), 'utf8')
    ).startsWith('---'),
    true,
  );
});
test('invalid workflow identities do not alter work revisions', async (t) => {
  const p = await temporaryProject(t);
  await createRecord(p, {
    runId: 'work',
    requestId: 'create',
    title: 'Workflow identity',
    medium: 'ui',
    objective: 'Reject unsafe identities',
    nextStep: 'Define steps',
  });
  await assert.rejects(
    dispatch(p, 'work', {
      expectedRevision: 1,
      requestId: 'bad-workflow',
      command: {
        type: 'workflow.define',
        input: {
          nodes: [{ id: 'constructor', label: 'Unsafe name' }],
          edges: [],
        },
      },
    }),
    /INVALID_ID/,
  );
  assert.equal((await readRecord(p, 'work')).snapshot.revision, 1);
});
