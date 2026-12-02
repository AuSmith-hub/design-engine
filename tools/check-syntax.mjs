import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.filter(e => !['.git', 'node_modules', 'artifacts', '.cache'].includes(e.name)).map(async e => e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.mjs') ? [join(dir, e.name)] : []));
  return nested.flat();
}
let failed = false;
const paths = await files(root);
for (const path of paths) { const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8', windowsHide: true }); if (result.status !== 0) { failed = true; console.error(result.stderr || result.error); } }
if (failed) process.exitCode = 1; else console.log('Syntax checked: ' + paths.length + ' modules');
