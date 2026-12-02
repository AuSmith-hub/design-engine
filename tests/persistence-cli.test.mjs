import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);
const cli = fileURLToPath(new URL('../tools/design-engine.mjs', import.meta.url));

async function project(t) {
  const directory = await mkdtemp(join(tmpdir(), 'design-engine-cli-'));
  t.after(async () => {
    const inside = relative(resolve(tmpdir()), resolve(directory));
    assert.ok(inside && !inside.startsWith('..') && !isAbsolute(inside));
    await rm(directory, { recursive: true, force: true });
  });
  return directory;
}
async function call(directory, command, ...args) {
  const { stdout } = await execute(process.execPath, [cli, command, '--project', directory, ...args], { windowsHide: true });
  return JSON.parse(stdout);
}
async function input(directory, name, data) {
  const file = join(directory, name + '.json');
  await writeFile(file, JSON.stringify(data));
  return file;
}
async function create(directory) {
  const file = await input(directory, 'brief', { title: '首页改版', medium: 'web', objective: '减少重复入口', nextStep: '收集画面证据' });
  return call(directory, 'create', '--run', 'homepage', '--request', 'create-one', '--file', file);
}

test('CLI creates and resumes one record across separate processes without opening any page', async t => {
  const directory = await project(t);
  assert.equal((await create(directory)).snapshot.revision, 1);
  const command = await input(directory, 'checkpoint', { type: 'checkpoint', stage: 'discovery', status: 'waiting', summary: '已收集页面证据', nextStep: '检查视图选择' });
  await call(directory, 'command', '--run', 'homepage', '--request', 'note-one', '--expected-revision', '1', '--file', command);
  const status = await call(directory, 'status', '--run', 'homepage');
  assert.equal(status.revision, 2);
  assert.equal(status.activity.summary, '已收集页面证据');
  assert.equal(status.delivery.allowed, false);
  assert.equal((await call(directory, 'list'))[0].runId, 'homepage');
  const exported = await call(directory, 'export', '--run', 'homepage');
  const saved = JSON.parse(await readFile(join(exported.directory, 'snapshot.json'), 'utf8'));
  assert.equal(saved.revision, 2);
  const events = (await readFile(join(exported.directory, 'events.jsonl'), 'utf8')).trim().split('\n');
  assert.equal(events.length, 2);
});

test('separate CLI writers publish at most one command at the same revision', async t => {
  const directory = await project(t);
  await create(directory);
  const file = await input(directory, 'command', { type: 'checkpoint', stage: 'direction', status: 'running', summary: '探索两种布局', nextStep: '渲染比较' });
  const results = await Promise.allSettled(['a', 'b', 'c'].map(id => call(directory, 'command', '--run', 'homepage', '--request', id, '--expected-revision', '1', '--file', file)));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  for (const result of results.filter(r => r.status === 'rejected')) {
    assert.equal(result.reason.code, 1);
    assert.match(result.reason.stderr, /REVISION_CONFLICT/);
  }
  assert.equal((await call(directory, 'status', '--run', 'homepage')).revision, 2);
});

test('CLI unknown and missing options fail without creating records', async t => {
  const directory = await project(t);
  for (const args of [['list', '--run', 'extra'], ['create'], ['list', '--project', 'duplicate'], ['open']]) {
    await assert.rejects(call(directory, ...args), error => error.code === 1 && /OPTION|REQUIRED|UNKNOWN_COMMAND/.test(error.stderr));
  }
  assert.deepEqual(await readdir(directory), []);
});

test('CLI view state restores in another process while work revision is unchanged', async t => {
  const directory = await project(t);
  await create(directory);
  const view = { runId: 'homepage', visible: false, bounds: { x: 20, y: 40, width: 560, height: 380 }, zoom: 1.25, selectedNode: 'discovery' };
  const file = await input(directory, 'view', view);
  await call(directory, 'view-save', '--conversation', 'chat-one', '--file', file);
  assert.deepEqual(await call(directory, 'view-read', '--conversation', 'chat-one'), view);
  assert.equal(await call(directory, 'view-read', '--conversation', 'chat-two'), null);
  assert.equal((await call(directory, 'status', '--run', 'homepage')).revision, 1);
});
