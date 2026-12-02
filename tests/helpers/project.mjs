import { mkdtemp, rm } from 'node:fs/promises';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
export async function temporaryProject(t) {
  const root = await mkdtemp(join(tmpdir(), 'design-engine-product-'));
  t.after(async () => {
    const part = relative(resolve(tmpdir()), resolve(root));
    if (!part || part.startsWith('..') || isAbsolute(part))
      throw Error('UNSAFE_CLEANUP');
    await rm(root, { recursive: true, force: true });
  });
  return root;
}
