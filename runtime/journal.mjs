import { lstat, mkdir, realpath, readdir, readFile, open, link, unlink, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { digest, requireThat, jsonValue, text } from '../contracts/validate.mjs';

export function runId(value) {
  requireThat(typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(value)
    && !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(value), 'INVALID_RUN_ID');
}

// The selected project is trusted. Reject accidental traversal/junctions in managed storage;
// this is not a sandbox against another process maliciously replacing local directories.
export async function storageDirectory(project, parts, create = false) {
  text(project, 'PROJECT_REQUIRED');
  let current = await realpath(project);
  requireThat((await lstat(current)).isDirectory(), 'INVALID_PROJECT');
  for (const part of ['.design-engine', ...parts]) {
    requireThat(part && !/[\\/:]/.test(part) && part !== '..' && part !== '.', 'UNSAFE_STORAGE_PATH');
    current = join(current, part);
    let stat;
    try { stat = await lstat(current); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      if (!create) return null;
      try { await mkdir(current); } catch (e) { if (e.code !== 'EEXIST') throw e; }
      stat = await lstat(current);
    }
    requireThat(stat.isDirectory() && !stat.isSymbolicLink(), 'UNSAFE_STORAGE_PATH');
  }
  return current;
}

export async function readJson(file) {
  const stat = await lstat(file);
  requireThat(stat.isFile() && !stat.isSymbolicLink(), 'UNSAFE_STORAGE_PATH');
  return JSON.parse(await readFile(file, 'utf8'));
}

async function durableTemp(directory, content) {
  const file = join(directory, '.' + randomUUID() + '.tmp');
  const handle = await open(file, 'wx');
  try { await handle.writeFile(content, 'utf8'); await handle.sync(); }
  catch (error) { await handle.close(); await unlink(file).catch(() => {}); throw error; }
  await handle.close();
  return file;
}

export async function publish(directory, event) {
  const temporary = await durableTemp(directory, JSON.stringify(event) + '\n');
  const destination = join(directory, String(event.revision).padStart(8, '0') + '.json');
  try { await link(temporary, destination); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error('REVISION_CONFLICT');
    throw new Error('ATOMIC_PUBLISH_UNAVAILABLE: ' + error.code, { cause: error });
  } finally { await unlink(temporary).catch(() => {}); }
}

// Exports and local view preferences are replaceable projections, never the command authority.
export async function replaceFile(directory, name, content) {
  const destination = join(directory, name);
  try {
    const stat = await lstat(destination);
    requireThat(stat.isFile() && !stat.isSymbolicLink(), 'UNSAFE_STORAGE_PATH');
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const temporary = await durableTemp(directory, content);
  try { await rename(temporary, destination); }
  finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
}

export async function readJournal(directory, identity) {
  if (!directory) return [];
  const names = (await readdir(directory)).filter(name => !name.startsWith('.')).sort();
  const entries = [];
  let previousHash = null;
  for (const [index, name] of names.entries()) {
    try {
      requireThat(name === String(index + 1).padStart(8, '0') + '.json', 'SEQUENCE_GAP');
      const entry = await readJson(join(directory, name));
      jsonValue(entry);
      const { hash, ...body } = entry;
      requireThat(entry.schemaVersion === 1 && entry.revision === index + 1 && entry.expectedRevision === index, 'INVALID_REVISION');
      requireThat(entry.runId === identity && entry.previousHash === previousHash && hash === digest(body), 'INVALID_JOURNAL_HASH');
      text(entry.requestId); text(entry.recordedAt);
      requireThat(Number.isFinite(Date.parse(entry.recordedAt)), 'INVALID_TIMESTAMP');
      requireThat(!entries.some(item => item.requestId === entry.requestId), 'DUPLICATE_REQUEST');
      previousHash = hash;
      entries.push(entry);
    } catch (error) {
      throw new Error('JOURNAL_CORRUPT: ' + name + ': ' + error.message, { cause: error });
    }
  }
  return entries;
}
