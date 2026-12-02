import { readFile, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  hashText,
  readOptional,
  writeProjectFile,
  removeProjectFile,
  withInstallLock,
} from './project-files.mjs';
import { discoverSkills } from './skills.mjs';
export const engineRoot = fileURLToPath(new URL('../', import.meta.url));
const manifestPath = '.design-engine/managed.json';
const ownedFiles = new Set([
  '.agents/skills/design-engine/SKILL.md',
  '.agents/skills/design-engine/scripts/run.mjs',
  '.design-engine/config.json',
  '.design-engine/local/install.json',
  '.design-engine/.gitignore',
  '.design-engine/skills.lock.json',
]);
const json = (value) => JSON.stringify(value, null, 2) + '\n';
async function manifest(project) {
  const data = await readOptional(project, manifestPath);
  if (!data) return null;
  const value = JSON.parse(data);
  if (
    value.schemaVersion !== 1 ||
    !value.files ||
    Array.isArray(value.files) ||
    typeof value.files !== 'object' ||
    Object.entries(value.files).some(
      ([name, hash]) =>
        !ownedFiles.has(name) ||
        typeof hash !== 'string' ||
        !/^[a-f0-9]{64}$/.test(hash),
    )
  )
    throw Error('INVALID_INSTALL_MANIFEST');
  return value;
}
async function buildPlan(project, options) {
  const old = await manifest(project),
    pkg = JSON.parse(await readFile(join(engineRoot, 'package.json'), 'utf8'));
  const skillRoots =
    options.skillRoots ??
    JSON.parse(
      (await readOptional(project, '.design-engine/config.json')) ?? '{}',
    ).skillRoots ??
    [];
  const files = {};
  for (const name of ['SKILL.md', 'scripts/run.mjs'])
    files['.agents/skills/design-engine/' + name] = await readFile(
      join(engineRoot, 'skills/design-engine', name),
      'utf8',
    );
  files['.design-engine/config.json'] = json({
    schemaVersion: 1,
    enabled: true,
    skillRoots,
  });
  files['.design-engine/local/install.json'] = json({
    schemaVersion: 1,
    engineRoot,
    version: pkg.version,
  });
  files['.design-engine/.gitignore'] = 'runs/\nlocal/\n.install.lock\n';
  files['.design-engine/skills.lock.json'] = json({
    schemaVersion: 1,
    skills: await discoverSkills(project, { roots: skillRoots }),
  });
  for (const [name, content] of Object.entries(files)) {
    const existing = await readOptional(project, name);
    if (
      existing !== null &&
      !old?.files[name] &&
      !(name === '.design-engine/.gitignore' && existing === content)
    )
      throw Error('MANAGED_FILE_CONFLICT: ' + name);
    if (
      existing !== null &&
      old?.files[name] &&
      hashText(existing) !== old.files[name]
    )
      throw Error('MANAGED_FILE_MODIFIED: ' + name);
  }
  const next = {
    schemaVersion: 1,
    version: pkg.version,
    files: Object.fromEntries(
      Object.entries(files).map(([k, v]) => [k, hashText(v)]),
    ),
  };
  return {
    files: { ...files, [manifestPath]: json(next) },
    version: pkg.version,
  };
}
export async function initializeProject(project, options = {}) {
  project = await realpath(project);
  if (options.ai && options.ai !== 'codex') throw Error('UNSUPPORTED_AI');
  if (options.dryRun) {
    const plan = await buildPlan(project, options);
    return {
      dryRun: true,
      files: Object.keys(plan.files),
      version: plan.version,
    };
  }
  return withInstallLock(project, async () => {
    const plan = await buildPlan(project, options),
      originals = new Map();
    for (const name of Object.keys(plan.files))
      originals.set(name, await readOptional(project, name));
    const changed = [];
    try {
      for (const [name, content] of Object.entries(plan.files)) {
        if ((await readOptional(project, name)) !== originals.get(name))
          throw Error('INSTALL_CONCURRENT_EDIT: ' + name);
        if (content !== originals.get(name)) {
          await writeProjectFile(project, name, content);
          changed.push(name);
        }
      }
    } catch (error) {
      for (const name of changed.reverse()) {
        if ((await readOptional(project, name)) !== plan.files[name]) continue;
        const before = originals.get(name);
        if (before === null) await removeProjectFile(project, name);
        else await writeProjectFile(project, name, before);
      }
      throw error;
    }
    return {
      initialized: true,
      version: plan.version,
      changed,
      entry: '.agents/skills/design-engine/SKILL.md',
    };
  });
}
export async function uninstallProject(project, { dryRun = false } = {}) {
  async function inspect() {
    const old = await manifest(project);
    if (!old) return { removed: [], retained: [], initialized: false };
    const removed = [],
      retained = [];
    for (const [name, hash] of Object.entries(old.files)) {
      const text = await readOptional(project, name);
      if (text === null) continue;
      if (name === '.design-engine/.gitignore' || hashText(text) !== hash)
        retained.push(name);
      else removed.push(name);
    }
    if (!dryRun) {
      for (const name of removed) {
        if (
          hashText((await readOptional(project, name)) ?? '') !==
          old.files[name]
        )
          throw Error('INSTALL_CONCURRENT_EDIT: ' + name);
        await removeProjectFile(project, name);
      }
      await removeProjectFile(project, manifestPath);
    }
    return {
      dryRun,
      removed,
      retained,
      recordsPreserved: true,
      initialized: false,
    };
  }
  if (dryRun || !(await manifest(project))) return inspect();
  return withInstallLock(project, inspect);
}
export async function doctorProject(project) {
  const old = await manifest(project),
    pkg = JSON.parse(await readFile(join(engineRoot, 'package.json'), 'utf8')),
    issues = [];
  if (old)
    for (const [name, hash] of Object.entries(old.files)) {
      const value = await readOptional(project, name);
      if (value === null)
        issues.push({ code: 'MISSING_MANAGED_FILE', file: name });
      else if (hashText(value) !== hash)
        issues.push({ code: 'MANAGED_FILE_MODIFIED', file: name });
    }
  if (old && old.version !== pkg.version)
    issues.push({
      code: 'PROJECT_UPDATE_AVAILABLE',
      installedVersion: old.version,
      currentVersion: pkg.version,
    });
  return {
    initialized: Boolean(old),
    engineRoot,
    version: pkg.version,
    installedVersion: old?.version ?? null,
    issues,
    entry: old ? '.agents/skills/design-engine/SKILL.md' : null,
  };
}
