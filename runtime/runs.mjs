import { workflowTypes, applyWorkflow } from './workflow.mjs';
import { describeResource } from './resources.mjs';
import { readdir } from 'node:fs/promises';
import { createRun } from '../orchestration/state.mjs';
import { applyChange, undoChange, releaseProtection } from '../orchestration/changes.mjs';
import { recordEvidence } from '../evaluation/evidence.mjs';
import { recordComparison, recordFeedback, resolveFeedback, recordConvergence } from '../orchestration/review.mjs';
import { deliveryGate } from '../orchestration/gate.mjs';
import { requireThat, text, jsonValue, digest } from '../contracts/validate.mjs';
import { runId, storageDirectory, readJournal, publish, replaceFile } from './journal.mjs';

const operations = {
  change: applyChange, undo: undoChange, 'release-protection': releaseProtection,
  evidence: recordEvidence, comparison: recordComparison, feedback: recordFeedback,
  'resolve-feedback': (engine, input) => resolveFeedback(engine, input.feedbackId, input.resolution),
  convergence: recordConvergence,
};

function apply(snapshot, event) {
  const command = event.command;
  requireThat(command && typeof command === 'object' && !Array.isArray(command), 'INVALID_COMMAND');
  if (command.type === 'create') {
    requireThat(snapshot === null, 'RUN_ALREADY_EXISTS');
    for (const field of ['title', 'objective', 'nextStep']) text(command[field], 'INVALID_BRIEF');
    requireThat(['ui', 'web', 'graphic', 'ppt'].includes(command.medium), 'INVALID_MEDIUM');
    snapshot = { schemaVersion: 1, runId: event.runId, title: command.title, medium: command.medium,
      brief: { objective: command.objective, nextStep: command.nextStep }, activity: null,
      engine: null, createdAt: event.recordedAt };
  } else {
    requireThat(snapshot !== null, 'RUN_NOT_FOUND');
    snapshot = structuredClone(snapshot);
    if (command.type === 'checkpoint') {
      for (const field of ['stage', 'summary', 'nextStep']) text(command[field], 'INVALID_CHECKPOINT');
      requireThat(['running', 'waiting', 'blocked', 'done'].includes(command.status), 'INVALID_ACTIVITY_STATUS');
      snapshot.activity = { stage: command.stage, status: command.status, summary: command.summary,
        recordedAt: event.recordedAt, source: 'caller-report' };
      snapshot.brief.nextStep = command.nextStep;
    } else if (workflowTypes.has(command.type)) {
      snapshot = applyWorkflow(snapshot, command, event);
    } else if (command.type === 'initialize-engine') {
      requireThat(snapshot.engine === null, 'ENGINE_ALREADY_INITIALIZED');
      requireThat(command.input?.task?.medium === snapshot.medium, 'MEDIUM_MISMATCH');
      snapshot.engine = createRun(command.input);
    } else if (Object.hasOwn(operations, command.type)) {
      requireThat(snapshot.engine !== null, 'ENGINE_NOT_INITIALIZED');
      snapshot.engine = operations[command.type](snapshot.engine, command.input);
    } else throw new Error('UNKNOWN_COMMAND: ' + String(command.type));
  }
  snapshot.revision = event.revision;
  snapshot.updatedAt = event.recordedAt;
  return snapshot;
}

function materialize(events) {
  let snapshot = null;
  for (const event of events) snapshot = apply(snapshot, event);
  if (snapshot) {
    // An old "running" checkpoint is a recorded fact, not a heartbeat from a live executor.
    snapshot.executionObserved = false;
    snapshot.delivery = snapshot.engine ? deliveryGate(snapshot.engine) : {
      allowed: false, blockers: [{ code: 'ENGINE_NOT_INITIALIZED' }], checks: [],
    };
  }
  return { snapshot, events };
}

async function existing(project, identity) {
  runId(identity);
  const directory = await storageDirectory(project, ['runs', identity, 'journal']);
  return materialize(await readJournal(directory, identity));
}

export async function readRecord(project, identity) {
  const record = await existing(project, identity);
  requireThat(record.snapshot, 'RUN_NOT_FOUND');
  return record;
}

function sameRequest(record, request) {
  const previous = record.events.find(event => event.requestId === request.requestId);
  if (!previous) return null;
  requireThat(digest({ expectedRevision: previous.expectedRevision, command: previous.command }) ===
    digest({ expectedRevision: request.expectedRevision, command: request.command }), 'REQUEST_ID_REUSED');
  return { ...record, appliedRevision: previous.revision, duplicate: true };
}

export async function dispatch(project, identity, request) {
  runId(identity); jsonValue(request); text(request.requestId, 'REQUEST_ID_REQUIRED');
  requireThat(Number.isSafeInteger(request.expectedRevision) && request.expectedRevision >= 0 && request.expectedRevision < 99999999, 'INVALID_REVISION');
  const record = await existing(project, identity);
  const duplicate = sameRequest(record, request);
  if (duplicate) return duplicate;
  requireThat((record.snapshot?.revision ?? 0) === request.expectedRevision, 'REVISION_CONFLICT');
  const body = { schemaVersion: 1, runId: identity, revision: request.expectedRevision + 1,
    expectedRevision: request.expectedRevision, requestId: request.requestId,
    recordedAt: new Date().toISOString(), command: structuredClone(request.command),
    previousHash: record.events.at(-1)?.hash ?? null };
  if (request.command.type === 'resource.attach') body.resource = await describeResource(project, request.command.input?.path);
  jsonValue(body);
  const event = { ...body, hash: digest(body) };
  // Validate with the real reducers before touching persistent storage.
  const next = materialize([...record.events, event]);
  const directory = await storageDirectory(project, ['runs', identity, 'journal'], true);
  try { await publish(directory, event); }
  catch (error) {
    if (error.message !== 'REVISION_CONFLICT') throw error;
    const current = await existing(project, identity);
    const replay = sameRequest(current, request);
    if (replay) return replay;
    throw error;
  }
  return { ...next, appliedRevision: event.revision, duplicate: false };
}

export async function createRecord(project, input) {
  const { runId: identity, requestId, title, medium, objective, nextStep } = input;
  return dispatch(project, identity, { expectedRevision: 0, requestId,
    command: { type: 'create', title, medium, objective, nextStep } });
}

export async function listRecords(project) {
  const directory = await storageDirectory(project, ['runs']);
  if (!directory) return [];
  const names = (await readdir(directory)).sort();
  const records = [];
  for (const identity of names) {
    const record = await existing(project, identity);
    if (!record.snapshot) continue; // A process may stop before publishing its first event.
    const { runId, title, medium, revision, updatedAt, activity, brief, delivery } = record.snapshot;
    records.push({ runId, title, medium, revision, updatedAt, activity, nextStep: brief.nextStep, deliveryAllowed: delivery.allowed });
  }
  return records;
}

export async function exportRecord(project, identity) {
  const record = await readRecord(project, identity);
  const directory = await storageDirectory(project, ['runs', identity]);
  await replaceFile(directory, 'snapshot.json', JSON.stringify(record.snapshot, null, 2) + '\n');
  await replaceFile(directory, 'events.jsonl', record.events.map(event => JSON.stringify(event)).join('\n') + '\n');
  return { directory, revision: record.snapshot.revision, authority: 'journal', ...record };
}
