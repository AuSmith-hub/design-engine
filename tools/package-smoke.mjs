import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const exec = promisify(execFile),
  root = fileURLToPath(new URL('../', import.meta.url)),
  temp = await mkdtemp(join(tmpdir(), 'design-engine-package-'));
const npm = process.env.npm_execpath;
if (!npm) throw Error('Run using npm run test:package');
const run = (file, args, cwd = root) =>
  exec(file, args, { cwd, windowsHide: true, maxBuffer: 8000000 });
try {
  const packed = JSON.parse(
    (
      await run(process.execPath, [
        npm,
        'pack',
        '--ignore-scripts',
        '--json',
        '--pack-destination',
        temp,
      ])
    ).stdout,
  )[0];
  assert(packed.files.some((f) => f.path === 'skills/design-engine/SKILL.md'));
  assert(
    !packed.files.some(
      (f) =>
        /^(tests|ui|host|dist|\.cache)\//.test(f.path) ||
        f.path.includes('install.json'),
    ),
  );
  const install = join(temp, 'installed'),
    project = join(temp, 'project with spaces');
  await mkdir(install);
  await mkdir(project);
  await writeFile(join(install, 'package.json'), '{}');
  await run(
    process.execPath,
    [
      npm,
      'install',
      '--omit=dev',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      join(temp, packed.filename),
    ],
    install,
  );
  const help = JSON.parse(
    (
      await run(
        process.execPath,
        [
          npm,
          'exec',
          '--offline',
          '--prefix',
          install,
          '--',
          'design-engine',
          'help',
        ],
        install,
      )
    ).stdout,
  );
  assert(help.required.init);
  assert(!help.required.open);
  const cli = join(
    install,
    'node_modules/design-engine/tools/design-engine.mjs',
  );
  const json = async (file, args) =>
    JSON.parse((await run(process.execPath, [file, ...args], project)).stdout);
  assert.equal(
    (await json(cli, ['init', '--project', project, '--ai', 'codex']))
      .initialized,
    true,
  );
  assert(!(await readdir(project)).includes('.codex'));
  const wrapper = join(project, '.agents/skills/design-engine/scripts/run.mjs');
  assert.deepEqual((await json(wrapper, ['doctor'])).issues, []);
  const brief = join(project, 'brief.json');
  await writeFile(
    brief,
    JSON.stringify({
      title: 'Package smoke',
      medium: 'ui',
      objective: 'Verify installed runtime',
      nextStep: 'Collect actual evidence',
    }),
  );
  await json(wrapper, [
    'create',
    '--run',
    'package',
    '--request',
    'first',
    '--file',
    brief,
  ]);
  const input = join(project, 'command.json');
  await writeFile(
    input,
    JSON.stringify({
      type: 'workflow.define',
      input: {
        nodes: [{ id: 'review', label: 'Review actual evidence' }],
        edges: [],
      },
    }),
  );
  await json(wrapper, [
    'command',
    '--run',
    'package',
    '--request',
    'steps',
    '--expected-revision',
    '1',
    '--file',
    input,
  ]);
  await writeFile(
    join(project, 'evidence.txt'),
    'Observed actual UI conditions',
  );
  await writeFile(
    input,
    JSON.stringify({
      type: 'resource.attach',
      input: {
        id: 'evidence',
        label: 'Observation',
        kind: 'evidence',
        path: 'evidence.txt',
      },
    }),
  );
  await json(wrapper, [
    'command',
    '--run',
    'package',
    '--request',
    'attach',
    '--expected-revision',
    '2',
    '--file',
    input,
  ]);
  assert.equal(
    (
      await json(wrapper, [
        'resource',
        '--run',
        'package',
        '--resource',
        'evidence',
      ])
    ).bytesMatch,
    true,
  );
  await writeFile(
    input,
    JSON.stringify({
      type: 'feedback.add',
      input: { id: 'note', text: 'Compare a compact list' },
    }),
  );
  await json(wrapper, [
    'command',
    '--run',
    'package',
    '--request',
    'feedback',
    '--expected-revision',
    '3',
    '--file',
    input,
  ]);
  assert.equal(
    (await json(wrapper, ['status', '--run', 'package'])).notes[0].text,
    'Compare a compact list',
  );
  assert.equal((await json(wrapper, ['list']))[0].runId, 'package');
  await writeFile(
    input,
    JSON.stringify({ conversation: 'Review the project overview' }),
  );
  assert.equal(
    (
      await json(wrapper, [
        'context',
        '--stage',
        'discovery',
        '--medium',
        'ui',
        '--max-chars',
        '100000',
        '--file',
        input,
      ])
    ).stage,
    'discovery',
  );
  assert.equal((await json(wrapper, ['update'])).initialized, true);
  assert.equal((await json(wrapper, ['uninit'])).recordsPreserved, true);
  assert.equal(
    (await json(cli, ['status', '--project', project, '--run', 'package']))
      .revision,
    4,
  );
  assert(!(await readdir(project)).includes('.codex'));
  console.log(
    'Package smoke passed: production-only install, spaced path, project skill wrapper, workflow/evidence/feedback, stage context, update and retained records after uninstall. No visual assets or host registration.',
  );
} finally {
  const part = relative(resolve(tmpdir()), resolve(temp));
  if (!part || part.startsWith('..') || isAbsolute(part))
    throw Error('UNSAFE_CLEANUP');
  await rm(temp, { recursive: true, force: true });
}
