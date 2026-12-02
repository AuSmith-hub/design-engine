import {
  realpath,
  lstat,
  readFile,
  mkdir,
  open,
  unlink,
} from 'node:fs/promises';
import { join, relative, isAbsolute, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { replaceFile } from './journal.mjs';
export const hashText = (text) =>
  createHash('sha256').update(text).digest('hex');
export async function projectFile(project, name, createParents = false) {
  const root = await realpath(project);
  const parts = name.replaceAll('\\', '/').split('/');
  if (parts.some((p) => !p || p === '.' || p === '..' || p.includes(':')))
    throw Error('UNSAFE_PROJECT_PATH');
  let current = root;
  for (let i = 0; i < parts.length; i++) {
    current = join(current, parts[i]);
    let stat;
    try {
      stat = await lstat(current);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      if (createParents && i < parts.length - 1) {
        await mkdir(current).catch((e) => {
          if (e.code !== 'EEXIST') throw e;
        });
        stat = await lstat(current);
      } else continue;
    }
    if (
      stat &&
      (stat.isSymbolicLink() || (i < parts.length - 1 && !stat.isDirectory()))
    )
      throw Error('UNSAFE_PROJECT_PATH');
  }
  const rel = relative(root, current);
  if (!rel || rel.startsWith('..') || isAbsolute(rel))
    throw Error('UNSAFE_PROJECT_PATH');
  return current;
}
export async function readOptional(project, name) {
  try {
    return await readFile(await projectFile(project, name), 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}
export async function writeProjectFile(project, name, text) {
  const file = await projectFile(project, name, true);
  await replaceFile(dirname(file), file.slice(dirname(file).length + 1), text);
}
export async function removeProjectFile(project, name) {
  await unlink(await projectFile(project, name));
}
export async function withInstallLock(project, callback) {
  const file = await projectFile(project, '.design-engine/.install.lock', true);
  let handle;
  try {
    handle = await open(file, 'wx');
  } catch (e) {
    if (e.code === 'EEXIST')
      throw Error(
        'INSTALL_BUSY: inspect .design-engine/.install.lock after confirming no installer is active',
      );
    throw e;
  }
  try {
    await handle.writeFile(
      JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }),
    );
    return await callback();
  } finally {
    await handle.close();
    await unlink(file);
  }
}
