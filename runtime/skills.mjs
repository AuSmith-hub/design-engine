import { readdir, realpath, readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { parse } from 'yaml';
import { hashText } from './project-files.mjs';
const mappings = [
  {
    names: ['ui-ux-pro-max', 'ui-styling', 'frontend-design'],
    media: ['ui', 'web'],
    stages: [
      'direction',
      'local-design',
      'visual-review',
      'regression',
      'boundary',
    ],
  },
  {
    names: ['brand', 'design-system', 'design'],
    media: ['ui', 'web', 'graphic', 'ppt'],
    stages: ['direction', 'local-design', 'evaluation-plan', 'visual-review'],
  },
  {
    names: ['slides', 'presentations', 'strategy-slides'],
    media: ['ppt'],
    stages: ['direction', 'local-design', 'visual-review', 'delivery'],
  },
  {
    names: ['banner-design', 'imagegen'],
    media: ['graphic'],
    stages: ['direction', 'local-design'],
  },
];
export async function discoverSkills(
  project,
  { roots = [], includeDefaults = true } = {},
) {
  const folders = [...roots];
  if (includeDefaults) {
    let cursor = resolve(project);
    for (let i = 0; i < 8; i++) {
      folders.push(join(cursor, '.agents/skills'));
      const parent = dirname(cursor);
      if (parent === cursor) break;
      cursor = parent;
    }
    folders.push(
      join(homedir(), '.agents/skills'),
      join(homedir(), '.codex/skills'),
    );
  }
  const visited = new Set(),
    found = [];
  let count = 0;
  async function visit(folder, depth) {
    if (depth > 4 || count > 3000) return;
    let real;
    try {
      real = await realpath(folder);
    } catch (e) {
      if (['ENOENT', 'ENOTDIR'].includes(e.code)) return;
      throw e;
    }
    if (visited.has(real)) return;
    visited.add(real);
    count++;
    let content;
    try {
      content = await readFile(join(real, 'SKILL.md'), 'utf8');
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
    if (content) {
      const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (match) {
        const meta = parse(match[1]);
        if (typeof meta?.name === 'string' && meta.name !== 'design-engine')
          found.push({
            name: meta.name,
            description: String(meta.description ?? ''),
            file: join(real, 'SKILL.md'),
            sha256: hashText(content),
            license: meta.license ?? 'not-declared',
            source: 'local-installation',
          });
      }
      return;
    }
    for (const entry of await readdir(real, { withFileTypes: true })) {
      if (
        !entry.name.startsWith('.') &&
        (entry.isDirectory() || entry.isSymbolicLink())
      )
        await visit(join(real, entry.name), depth + 1);
    }
  }
  for (const folder of folders) await visit(folder, 0);
  return found.sort(
    (a, b) => a.name.localeCompare(b.name) || a.file.localeCompare(b.file),
  );
}
export function selectSkills(skills, { medium, stage }) {
  const candidates = mappings.filter(
    (m) => m.media.includes(medium) && m.stages.includes(stage),
  );
  const wanted = new Set(candidates.flatMap((m) => m.names));
  const selected = skills.filter((s) => wanted.has(s.name));
  return {
    selected,
    missing: [...wanted].filter(
      (name) => !selected.some((s) => s.name === name),
    ),
    note: 'References only; selected skills have not been executed. Missing optional supports are not proof the task is impossible.',
  };
}
