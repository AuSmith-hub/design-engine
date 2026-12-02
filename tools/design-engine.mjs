#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { createRecord, dispatch, readRecord, listRecords, exportRecord } from '../runtime/runs.mjs';
import { readView, saveView } from '../runtime/views.mjs';
import { requireThat } from '../contracts/validate.mjs';

const commands = {
  create: ['project', 'run', 'request', 'file'],
  command: ['project', 'run', 'request', 'expected-revision', 'file'],
  status: ['project', 'run'], list: ['project'], export: ['project', 'run'],
  'view-read': ['project', 'conversation'], 'view-save': ['project', 'conversation', 'file'],
};
function parse(argv) {
  const [action, ...rest] = argv;
  if (action === 'help' || action === '--help' || action === undefined) {
    requireThat(rest.length === 0, 'UNKNOWN_OPTION'); return { action: 'help' };
  }
  requireThat(Object.hasOwn(commands, action), 'UNKNOWN_COMMAND');
  const options = {};
  for (let index = 0; index < rest.length; index += 2) {
    const key = rest[index].replace(/^--/, '');
    requireThat(rest[index].startsWith('--') && commands[action].includes(key), 'UNKNOWN_OPTION', rest[index]);
    requireThat(!Object.hasOwn(options, key), 'DUPLICATE_OPTION', key);
    requireThat(typeof rest[index + 1] === 'string' && !rest[index + 1].startsWith('--'), 'OPTION_VALUE_REQUIRED', key);
    options[key] = rest[index + 1];
  }
  for (const key of commands[action]) requireThat(options[key], 'OPTION_REQUIRED', key);
  return { action, options };
}
async function main() {
  const { action, options: o } = parse(process.argv.slice(2));
  if (action === 'help') return { commands, input: 'create: brief JSON; command: engine/checkpoint command JSON; view-save: view JSON',
    notes: ['Use node tools/design-engine.mjs <command> --project <directory> ...',
      'No init/skill installer or floating host window is implemented.',
      'status reads the authoritative journal; export creates replaceable snapshot/events files.'] };
  const input = o.file ? JSON.parse(await readFile(o.file, 'utf8')) : null;
  switch (action) {
    case 'create': return createRecord(o.project, { ...input, runId: o.run, requestId: o.request });
    case 'command': {
      requireThat(/^(0|[1-9][0-9]*)$/.test(o['expected-revision']), 'INVALID_REVISION');
      return dispatch(o.project, o.run, { requestId: o.request, expectedRevision: Number(o['expected-revision']), command: input });
    }
    case 'status': return (await readRecord(o.project, o.run)).snapshot;
    case 'list': return listRecords(o.project);
    case 'export': {
      const { directory, revision, authority } = await exportRecord(o.project, o.run);
      return { directory, revision, authority };
    }
    case 'view-read': return readView(o.project, o.conversation);
    case 'view-save': return saveView(o.project, o.conversation, input);
  }
}
try { console.log(JSON.stringify(await main(), null, 2)); }
catch (error) { console.error(JSON.stringify({ error: error.message })); process.exitCode = 1; }
