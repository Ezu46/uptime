import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scenarios } from './scenarios.ts';
const tested = JSON.parse(readFileSync(new URL('../../deploy/scenario-solutions.json', import.meta.url), 'utf8'));
test('every displayed scenario has a Docker integration solution', () => {
  assert.equal(new Set(scenarios.map(s => s.id)).size, 10);
  assert.deepEqual(scenarios.map(({id, solution}) => ({id, solution})), tested);
});
