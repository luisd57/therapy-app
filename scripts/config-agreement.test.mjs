// Config committed in several files must agree, or the Slot grid differs between local and CI.
// Run from anywhere: node scripts/config-agreement.test.mjs. CI runs it in the test job.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO = join(import.meta.dirname, '..');

const COPIES = [
  'API/.env.example',
  '.github/workflows/ci.yml',
  'docker-compose.ci.yml',
  '.claude/cloud-setup.sh',
];

// Pinned values are the practice's real rules (#154). The rest only has to agree.
// The third entry lists source files that hardcode the key as a const.
const KEYS = [
  ['APPOINTMENT_DURATION_MINUTES', '90', []],
  ['SLOT_START_INCREMENT_MINUTES', '30', []],
  ['SLOT_LOCK_TTL', null, []],
  ['PRACTICE_TIMEZONE', null, ['dashboard/src/app/shared/utils/dates.ts']],
];

// Matches KEY=value, KEY: value and the YAML list form - KEY=value.
function valuesOf(key, copy) {
  const text = readFileSync(join(REPO, copy), 'utf8');
  const pattern = new RegExp(`^\\s*(?:-\\s*)?${key}\\s*[=:]\\s*(\\S+)\\s*$`, 'gm');
  return [...text.matchAll(pattern)].map((match) => match[1]);
}

// Matches const KEY: string = 'value'; in TypeScript.
function constValuesOf(key, copy) {
  const text = readFileSync(join(REPO, copy), 'utf8');
  const pattern = new RegExp(`^\\s*(?:export\\s+)?const\\s+${key}(?::\\s*string)?\\s*=\\s*'([^']+)';\\s*$`, 'gm');
  return [...text.matchAll(pattern)].map((match) => match[1]);
}

function check(key, pinned, codeCopies) {
  const found = [
    ...COPIES.map((copy) => [copy, valuesOf(key, copy)]),
    ...codeCopies.map((copy) => [copy, constValuesOf(key, copy)]),
  ];
  const notOnce = found.filter(([, values]) => values.length !== 1);
  if (notOnce.length > 0) {
    return notOnce.map(([copy, values]) => `${copy} has ${values.length} copies`).join(', ');
  }
  const distinct = new Set(found.map(([, values]) => values[0]));
  if (distinct.size !== 1) {
    return found.map(([copy, values]) => `${copy}=${values[0]}`).join(', ');
  }
  const [value] = distinct;
  if (pinned !== null && value !== pinned) return `is ${value}, expected ${pinned}`;
  return null;
}

let bad = 0;
for (const [key, pinned, codeCopies] of KEYS) {
  const problem = check(key, pinned, codeCopies);
  if (problem) bad++;
  console.log(`${problem ? 'FAIL' : 'ok  '}  ${key}${problem ? `  -> ${problem}` : ''}`);
}

console.log(bad === 0 ? '\nall pass' : `\n${bad} FAILED`);
process.exit(bad === 0 ? 0 : 1);
