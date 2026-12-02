#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
const project = fileURLToPath(new URL('../../../../', import.meta.url));
const installation = JSON.parse(
  await readFile(join(project, '.design-engine/local/install.json'), 'utf8'),
);
const args = process.argv.slice(2);
if (
  args.length &&
  !['help', '--help'].includes(args[0]) &&
  !args.includes('--project')
)
  args.push('--project', project);
const child = spawn(
  process.execPath,
  [join(installation.engineRoot, 'tools/design-engine.mjs'), ...args],
  { stdio: 'inherit', windowsHide: true },
);
child.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
