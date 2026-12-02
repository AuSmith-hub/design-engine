import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { temporaryProject } from './helpers/project.mjs';
import {
  initializeProject,
  uninstallProject,
  doctorProject,
} from '../runtime/install.mjs';
import { discoverSkills, selectSkills } from '../runtime/skills.mjs';
test('dry run is side-effect free and initialization is repeatable and project scoped', async (t) => {
  const root = await temporaryProject(t),
    other = await temporaryProject(t);
  const plan = await initializeProject(root, { dryRun: true });
  assert.ok(plan.files.length > 2);
  assert.deepEqual(await readdir(root), []);
  await initializeProject(root);
  const before = await readFile(
    join(root, '.design-engine/managed.json'),
    'utf8',
  );
  await initializeProject(root);
  assert.equal(
    await readFile(join(root, '.design-engine/managed.json'), 'utf8'),
    before,
  );
  assert.deepEqual(await readdir(other), []);
  assert(!(await readdir(root)).includes('.codex'));
  assert.equal((await doctorProject(root)).initialized, true);
});
test('init refuses an unrelated skill before mutating managed files', async (t) => {
  const root = await temporaryProject(t),
    skill = join(root, '.agents/skills/design-engine');
  await mkdir(skill, { recursive: true });
  await writeFile(join(skill, 'SKILL.md'), 'user content');
  await assert.rejects(initializeProject(root), /MANAGED_FILE_CONFLICT/);
  assert.equal(await readFile(join(skill, 'SKILL.md'), 'utf8'), 'user content');
  assert.ok(!(await readdir(root)).includes('.codex'));
});
test('update and uninstall leave Codex settings untouched and preserve edited files', async (t) => {
  const root = await temporaryProject(t);
  await mkdir(join(root, '.codex'));
  const settings =
    'model = "user-model"\n[mcp_servers.other]\ncommand="other"\n';
  await writeFile(join(root, '.codex/config.toml'), settings);
  await initializeProject(root);
  const skill = join(root, '.agents/skills/design-engine/SKILL.md');
  await writeFile(skill, 'user changed');
  await assert.rejects(initializeProject(root), /MANAGED_FILE_MODIFIED/);
  const result = await uninstallProject(root);
  assert.ok(result.retained.includes('.agents/skills/design-engine/SKILL.md'));
  assert.equal(await readFile(skill, 'utf8'), 'user changed');
  assert.equal(
    await readFile(join(root, '.codex/config.toml'), 'utf8'),
    settings,
  );
});
test('uninstall preserves records and their ignore rules, allowing reinitialization', async (t) => {
  const root = await temporaryProject(t);
  await initializeProject(root);
  await mkdir(join(root, '.design-engine/runs/keep'), { recursive: true });
  await writeFile(join(root, '.design-engine/runs/keep/note'), 'retain');
  await uninstallProject(root);
  assert.equal(
    await readFile(join(root, '.design-engine/runs/keep/note'), 'utf8'),
    'retain',
  );
  assert.equal((await doctorProject(root)).initialized, false);
  assert.match(
    await readFile(join(root, '.design-engine/.gitignore'), 'utf8'),
    /runs\//,
  );
  await initializeProject(root);
  assert.equal((await doctorProject(root)).initialized, true);
});
test('specialist discovery selects relevant files, records hashes and never executes scripts', async (t) => {
  const root = await temporaryProject(t),
    skills = join(root, 'specialists');
  await mkdir(join(skills, 'ui-ux-pro-max'), { recursive: true });
  await writeFile(
    join(skills, 'ui-ux-pro-max/SKILL.md'),
    '---\nname: ui-ux-pro-max\ndescription: UI design\n---\nReference content',
  );
  const found = await discoverSkills(root, {
    roots: [skills],
    includeDefaults: false,
  });
  assert.equal(found.length, 1);
  assert.match(found[0].sha256, /^[a-f0-9]{64}$/);
  assert.equal(
    selectSkills(found, { medium: 'web', stage: 'direction' }).selected[0].name,
    'ui-ux-pro-max',
  );
  assert.equal(
    selectSkills(found, { medium: 'ppt', stage: 'delivery' }).selected.length,
    0,
  );
});
