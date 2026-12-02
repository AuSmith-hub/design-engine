import { open } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import { projectFile } from './project-files.mjs';
import { readRecord } from './runs.mjs';
const types = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.md': 'text/plain',
  '.txt': 'text/plain',
  '.json': 'application/json',
  '.csv': 'text/plain',
  '.css': 'text/plain',
  '.pdf': 'application/pdf',
  '.pptx':
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
async function inspectBytes(file) {
  const handle = await open(file, 'r');
  try {
    const before = await handle.stat();
    if (!before.isFile()) throw Error('RESOURCE_NOT_FILE');
    const hash = createHash('sha256');
    let bytes = 0;
    for await (const chunk of handle.createReadStream({ autoClose: false })) {
      hash.update(chunk);
      bytes += chunk.length;
    }
    const after = await handle.stat();
    if (
      before.size !== after.size ||
      before.mtimeMs !== after.mtimeMs ||
      before.ctimeMs !== after.ctimeMs ||
      bytes !== after.size
    )
      throw Error('RESOURCE_CHANGED_DURING_READ');
    return { bytes, sha256: hash.digest('hex') };
  } finally {
    await handle.close();
  }
}
export async function describeResource(project, path) {
  if (typeof path !== 'string') throw Error('INVALID_RESOURCE_PATH');
  const file = await projectFile(project, path),
    mime = types[extname(file).toLowerCase()];
  if (!mime) throw Error('UNSUPPORTED_RESOURCE_TYPE');
  return {
    path: path.replaceAll('\\', '/'),
    mime,
    ...(await inspectBytes(file)),
  };
}
export async function verifyResource(project, runId, resourceId) {
  const { snapshot } = await readRecord(project, runId),
    item = snapshot.resources?.find((r) => r.id === resourceId);
  if (!item) throw Error('RESOURCE_NOT_ATTACHED');
  const file = await projectFile(project, item.path),
    current = await inspectBytes(file);
  if (current.bytes !== item.bytes || current.sha256 !== item.sha256)
    throw Error('RESOURCE_CHANGED: attach the new file as a new version');
  return {
    ...item,
    absolutePath: file,
    verifiedAt: new Date().toISOString(),
    bytesMatch: true,
    stale: item.stale ?? null,
  };
}
