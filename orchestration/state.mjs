import { validateInput, digest, finish, requireThat } from '../contracts/validate.mjs';
export function createRun(input) {
  validateInput(input); const { task, plan, artifact } = structuredClone(input);
  return finish({ schemaVersion: 1, task, plan, planDigest: digest(plan), currentVersion: 'v1',
    versions: [{ id: 'v1', parentVersion: null, digest: digest(artifact), artifact }],
    protectedProperties: {}, protectionReleases: [], changes: [], evidence: [], comparisons: [], feedback: [], convergence: [] });
}
export function versionOf(run, id = run.currentVersion) { const version = run.versions.find(v => v.id === id); requireThat(version, 'UNKNOWN_VERSION', id); return version; }
export function assertCurrent(run, id) { requireThat(id === run.currentVersion, 'STALE_VERSION', String(id)); }
