// Config values committed in more than one file must agree, or local and CI behave differently.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const repoRoot = join(import.meta.dirname, '..');

// Each copy is a KEY=value or KEY: value line, optionally a YAML list item.
const committedCopies = [
  'API/.env.example',
  '.github/workflows/ci.yml',
  'docker-compose.ci.yml',
  '.claude/cloud-setup.sh',
];

const sharedKeys = ['APPOINTMENT_DURATION_MINUTES'];

function valuesOf(key, relativePath) {
  const text = readFileSync(join(repoRoot, relativePath), 'utf8');
  const pattern = new RegExp(`^\\s*(?:-\\s*)?${key}\\s*[=:]\\s*(\\S+)\\s*$`, 'gm');
  return [...text.matchAll(pattern)].map((match) => match[1]);
}

for (const key of sharedKeys) {
  test(`${key} is committed once per file and agrees everywhere`, () => {
    const valueByFile = {};
    for (const relativePath of committedCopies) {
      const values = valuesOf(key, relativePath);
      assert.equal(values.length, 1, `${relativePath} has ${values.length} copies of ${key}`);
      valueByFile[relativePath] = values[0];
    }

    const distinct = new Set(Object.values(valueByFile));
    assert.equal(distinct.size, 1, `${key} differs: ${JSON.stringify(valueByFile, null, 2)}`);
  });
}
