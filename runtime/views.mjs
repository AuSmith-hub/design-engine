import { digest, text, requireThat, jsonValue } from '../contracts/validate.mjs';
import { storageDirectory, readJson, replaceFile } from './journal.mjs';
import { readRecord } from './runs.mjs';

function validate(view) {
  jsonValue(view);
  requireThat(view && typeof view === 'object' && typeof view.visible === 'boolean', 'INVALID_VIEW');
  requireThat(typeof view.runId === 'string', 'INVALID_VIEW');
  requireThat(Number.isFinite(view.zoom) && view.zoom >= 0.1 && view.zoom <= 4, 'INVALID_VIEW');
  requireThat(view.selectedNode === null || typeof view.selectedNode === 'string', 'INVALID_VIEW');
  requireThat(view.bounds && ['x', 'y', 'width', 'height'].every(key => Number.isFinite(view.bounds[key]))
    && view.bounds.width >= 200 && view.bounds.height >= 150, 'INVALID_VIEW');
}

export async function readView(project, conversationId) {
  text(conversationId, 'CONVERSATION_REQUIRED');
  const directory = await storageDirectory(project, ['local', 'views']);
  if (!directory) return null;
  try {
    const saved = await readJson(directory + '/' + digest(conversationId) + '.json');
    requireThat(saved.schemaVersion === 1 && saved.conversationId === conversationId, 'INVALID_VIEW');
    validate(saved.view);
    return saved.view;
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

export async function saveView(project, conversationId, view) {
  text(conversationId, 'CONVERSATION_REQUIRED'); validate(view);
  await readRecord(project, view.runId);
  const directory = await storageDirectory(project, ['local', 'views'], true);
  const saved = { schemaVersion: 1, conversationId, view: structuredClone(view) };
  await replaceFile(directory, digest(conversationId) + '.json', JSON.stringify(saved, null, 2) + '\n');
  return saved.view;
}
