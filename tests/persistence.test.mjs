import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile, readdir, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { createRecord, readRecord, listRecords, dispatch, exportRecord } from '../runtime/runs.mjs';
import { saveView, readView } from '../runtime/views.mjs';
import { fixture, change, observation } from './fixtures/two-page.mjs';

async function project(t) {
  const directory = await mkdtemp(join(tmpdir(), 'design-engine-test-'));
  t.after(async () => {
    const inside = relative(resolve(tmpdir()), resolve(directory));
    assert.ok(inside && !inside.startsWith('..') && !isAbsolute(inside));
    await rm(directory, { recursive: true, force: true });
  });
  return directory;
}
const description = (runId = 'homepage') => ({ runId, requestId: 'create-' + runId, title: '首页改版', medium: 'web', objective: '让主要操作更容易找到', nextStep: '收集现有页面证据' });
const checkpoint = (summary = '已记录现有页面') => ({ type: 'checkpoint', stage: 'discovery', status: 'waiting', summary, nextStep: '检查视图选择和重复元素' });
const send = (project, runId, revision, requestId, command) => dispatch(project, runId, { expectedRevision: revision, requestId, command });

test('a reopened record retains its brief and checkpoint; another run stays separate', async t => {
  const dir = await project(t);
  await createRecord(dir, description());
  await createRecord(dir, description('slides'));
  await send(dir, 'homepage', 1, 'observe', checkpoint());
  const restored = await readRecord(dir, 'homepage');
  assert.equal(restored.snapshot.revision, 2);
  assert.equal(restored.snapshot.activity.stage, 'discovery');
  assert.equal(restored.snapshot.activity.source, 'caller-report');
  assert.equal(restored.snapshot.brief.objective, '让主要操作更容易找到');
  assert.equal(restored.snapshot.brief.nextStep, '检查视图选择和重复元素');
  assert.equal((await readRecord(dir, 'slides')).snapshot.revision, 1);
  assert.equal((await listRecords(dir)).length, 2);
  assert.equal(restored.snapshot.executionObserved, false);
});

test('retrying the same request is idempotent and a reused id with new content is rejected', async t => {
  const dir = await project(t);
  await createRecord(dir, description());
  assert.equal((await createRecord(dir, description())).duplicate, true);
  await send(dir, 'homepage', 1, 'observe', checkpoint());
  const retry = await send(dir, 'homepage', 1, 'observe', checkpoint());
  assert.equal(retry.duplicate, true);
  assert.equal(retry.appliedRevision, 2);
  assert.equal(retry.snapshot.revision, 2);
  await assert.rejects(send(dir, 'homepage', 1, 'observe', checkpoint('不同内容')), /REQUEST_ID_REUSED/);
  await assert.rejects(send(dir, 'homepage', 1, 'other', checkpoint()), /REVISION_CONFLICT/);
  assert.equal((await readRecord(dir, 'homepage')).events.length, 2);
});

test('concurrent writers cannot silently overwrite the same revision', async t => {
  const dir = await project(t);
  await createRecord(dir, description());
  const results = await Promise.allSettled([
    send(dir, 'homepage', 1, 'writer-a', checkpoint('甲的观察')),
    send(dir, 'homepage', 1, 'writer-b', checkpoint('乙的观察')),
  ]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.match(results.find(r => r.status === 'rejected').reason.message, /REVISION_CONFLICT/);
  const record = await readRecord(dir, 'homepage');
  assert.equal(record.snapshot.revision, 2);
  assert.equal(record.events.length, 2);
});

test('published commands are replayed; temporary and exported files cannot authorize state', async t => {
  const dir = await project(t);
  await createRecord(dir, description());
  await send(dir, 'homepage', 1, 'init-engine', { type: 'initialize-engine', input: fixture() });
  let record = await readRecord(dir, 'homepage');
  await send(dir, 'homepage', 2, 'change-one', { type: 'change', input: change(record.snapshot.engine) });
  const exported = await exportRecord(dir, 'homepage');
  await writeFile(join(exported.directory, 'snapshot.json'), JSON.stringify({ delivery: { allowed: true } }));
  await writeFile(join(exported.directory, 'journal', '.unfinished.tmp'), '{');
  record = await readRecord(dir, 'homepage');
  assert.equal(record.snapshot.engine.currentVersion, 'v2');
  assert.equal(record.snapshot.engine.changes.length, 1);
  assert.equal(record.snapshot.delivery.allowed, false);
  const first = join(exported.directory, 'journal', '00000001.json');
  await writeFile(first, '{');
  await assert.rejects(readRecord(dir, 'homepage'), /JOURNAL_CORRUPT/);
});

test('checkpoint completion cannot bypass engine evidence or initialize it twice', async t => {
  const dir = await project(t);
  await createRecord(dir, description());
  await send(dir, 'homepage', 1, 'init-engine', { type: 'initialize-engine', input: fixture() });
  let record = await readRecord(dir, 'homepage');
  const engine = record.snapshot.engine;
  await send(dir, 'homepage', 2, 'one-evidence', { type: 'evidence', input: observation(engine, engine.plan.checks[0], 4) });
  await send(dir, 'homepage', 3, 'done', { ...checkpoint(), stage: 'delivery', status: 'done' });
  record = await readRecord(dir, 'homepage');
  assert.equal(record.snapshot.activity.status, 'done');
  assert.equal(record.snapshot.delivery.allowed, false);
  assert.ok(record.snapshot.delivery.blockers.some(b => b.code === 'FIXTURE_EVIDENCE'));
  await assert.rejects(send(dir, 'homepage', 4, 'reset', { type: 'initialize-engine', input: fixture() }), /ENGINE_ALREADY_INITIALIZED/);
  await assert.rejects(send(dir, 'homepage', 4, 'overwrite', { type: 'replace-state', engine: { delivery: true } }), /UNKNOWN_COMMAND/);
  assert.equal((await readRecord(dir, 'homepage')).snapshot.revision, 4);
});

test('per-chat hiding and reopening never changes the design record', async t => {
  const dir = await project(t);
  await createRecord(dir, description());
  const view = { runId: 'homepage', visible: true, bounds: { x: 10, y: 20, width: 520, height: 360 }, zoom: 1, selectedNode: null };
  await saveView(dir, 'conversation-a', view);
  await saveView(dir, 'conversation-b', { ...view, zoom: 0.75 });
  await saveView(dir, 'conversation-a', { ...view, visible: false });
  assert.equal((await readView(dir, 'conversation-a')).visible, false);
  assert.equal((await readView(dir, 'conversation-b')).visible, true);
  assert.equal((await readView(dir, 'conversation-b')).zoom, 0.75);
  await saveView(dir, 'conversation-a', view);
  assert.equal((await readView(dir, 'conversation-a')).visible, true);
  assert.equal((await readRecord(dir, 'homepage')).snapshot.revision, 1);
  assert.equal(await readView(dir, 'conversation-new'), null);
  await assert.rejects(saveView(dir, 'conversation-a', { ...view, zoom: -1 }), /INVALID_VIEW/);
  assert.equal((await readView(dir, 'conversation-a')).zoom, 1);
});

test('unsafe record names and linked storage cannot escape the project', async t => {
  const dir = await project(t);
  for (const runId of ['../outside', 'a/b', 'a\\b', 'CON', '.', 'UPPER', 'a:stream']) {
    await assert.rejects(createRecord(dir, description(runId)), /INVALID_RUN_ID/);
  }
  assert.deepEqual(await readdir(dir), []);
  const outside = await project(t);
  await symlink(outside, join(dir, '.design-engine'), 'junction');
  await assert.rejects(createRecord(dir, description()), /UNSAFE_STORAGE_PATH/);
  assert.deepEqual(await readdir(outside), []);
});

test('read-only access never initializes an unconfigured project', async t => {
  const dir = await project(t);
  assert.deepEqual(await listRecords(dir), []);
  await assert.rejects(readRecord(dir, 'missing'), /RUN_NOT_FOUND/);
  assert.deepEqual(await readdir(dir), []);
});

test('concurrent retries of one request publish only one event', async t => {
  const dir = await project(t);
  await createRecord(dir, description());
  const replies = await Promise.all(Array.from({ length: 4 }, () => send(dir, 'homepage', 1, 'same-request', checkpoint())));
  assert.equal(replies.filter(result => !result.duplicate).length, 1);
  assert.ok(replies.every(result => result.appliedRevision === 2));
  assert.equal((await readRecord(dir, 'homepage')).events.length, 2);
});

test('valid JSON with an altered command is rejected before replay', async t => {
  const dir = await project(t);
  await createRecord(dir, description());
  const file = join(dir, '.design-engine', 'runs', 'homepage', 'journal', '00000001.json');
  const entry = JSON.parse(await readFile(file, 'utf8'));
  entry.command.title = '被意外覆盖的任务';
  await writeFile(file, JSON.stringify(entry));
  await assert.rejects(readRecord(dir, 'homepage'), /JOURNAL_CORRUPT.*INVALID_JOURNAL_HASH/);
});
