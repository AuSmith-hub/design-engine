#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import {
  createRecord,
  dispatch,
  readRecord,
  listRecords,
  exportRecord,
} from '../runtime/runs.mjs';
import {
  initializeProject,
  uninstallProject,
  doctorProject,
} from '../runtime/install.mjs';
import { discoverSkills, selectSkills } from '../runtime/skills.mjs';
import { verifyResource } from '../runtime/resources.mjs';
import { readOptional } from '../runtime/project-files.mjs';
import { compileContext } from '../orchestration/context.mjs';
import { requireThat } from '../contracts/validate.mjs';
const required = {
  create: ['project', 'run', 'request', 'file'],
  command: ['project', 'run', 'request', 'expected-revision', 'file'],
  status: ['project', 'run'],
  list: ['project'],
  export: ['project', 'run'],
  init: ['project'],
  update: ['project'],
  uninit: ['project'],
  doctor: ['project'],
  skills: ['project', 'medium', 'stage'],
  context: ['project', 'medium', 'stage', 'file', 'max-chars'],
  resource: ['project', 'run', 'resource'],
};
const optional = {
  init: ['ai', 'dry-run', 'skill-root'],
  update: ['ai', 'dry-run', 'skill-root'],
  uninit: ['dry-run'],
};
function parse(argv) {
  const [action, ...rest] = argv;
  if (!action || ['help', '--help'].includes(action)) {
    requireThat(!rest.length, 'UNKNOWN_OPTION');
    return { action: 'help' };
  }
  requireThat(Object.hasOwn(required, action), 'UNKNOWN_COMMAND');
  const options = {};
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i],
      key = flag.replace(/^--/, '');
    requireThat(
      flag.startsWith('--') &&
        [...required[action], ...(optional[action] ?? [])].includes(key),
      'UNKNOWN_OPTION',
      flag,
    );
    requireThat(!Object.hasOwn(options, key), 'DUPLICATE_OPTION', key);
    if (key === 'dry-run') {
      options[key] = true;
      continue;
    }
    requireThat(
      typeof rest[i + 1] === 'string' && !rest[i + 1].startsWith('--'),
      'OPTION_VALUE_REQUIRED',
      key,
    );
    options[key] = rest[++i];
  }
  for (const key of required[action])
    requireThat(options[key], 'OPTION_REQUIRED', key);
  return { action, options };
}
async function main() {
  const { action, options: o } = parse(process.argv.slice(2));
  if (action === 'help')
    return {
      required,
      optional,
      input:
        'create: brief JSON; command: {type,input}; context: stage context JSON',
      notes: [
        'Use design-engine <command> --project <directory> ...',
        'init/update --ai codex --skill-root <directory> --dry-run (optional)',
        'status reads the journal; export writes replaceable projections.',
        'resource verifies an attached file and returns its metadata, not a rendered preview.',
      ],
    };
  const input = o.file ? JSON.parse(await readFile(o.file, 'utf8')) : null;
  switch (action) {
    case 'init':
    case 'update':
      return initializeProject(o.project, {
        ai: o.ai,
        dryRun: o['dry-run'],
        ...(o['skill-root'] ? { skillRoots: [o['skill-root']] } : {}),
      });
    case 'uninit':
      return uninstallProject(o.project, { dryRun: o['dry-run'] });
    case 'doctor':
      return doctorProject(o.project);
    case 'create':
      return createRecord(o.project, {
        ...input,
        runId: o.run,
        requestId: o.request,
      });
    case 'command':
      requireThat(
        /^(0|[1-9][0-9]*)$/.test(o['expected-revision']),
        'INVALID_REVISION',
      );
      return dispatch(o.project, o.run, {
        requestId: o.request,
        expectedRevision: Number(o['expected-revision']),
        command: input,
      });
    case 'status':
      return (await readRecord(o.project, o.run)).snapshot;
    case 'list':
      return listRecords(o.project);
    case 'export': {
      const { directory, revision, authority } = await exportRecord(
        o.project,
        o.run,
      );
      return { directory, revision, authority };
    }
    case 'resource':
      return verifyResource(o.project, o.run, o.resource);
    case 'skills': {
      const config = JSON.parse(
        (await readOptional(o.project, '.design-engine/config.json')) ?? '{}',
      );
      return selectSkills(
        await discoverSkills(o.project, { roots: config.skillRoots ?? [] }),
        { medium: o.medium, stage: o.stage },
      );
    }
    case 'context':
      return compileContext({
        stage: o.stage,
        medium: o.medium,
        context: input,
        maxChars: Number(o['max-chars']),
      });
  }
}
try {
  console.log(JSON.stringify(await main(), null, 2));
} catch (error) {
  console.error(JSON.stringify({ error: error.message }));
  process.exitCode = 1;
}
