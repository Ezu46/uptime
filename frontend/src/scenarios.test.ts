import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scenarios, scenariosForTrack } from './scenarios.ts';
const tested = JSON.parse(readFileSync(new URL('../../deploy/scenario-solutions.json', import.meta.url), 'utf8'));
test('every displayed scenario has a Docker integration solution', () => {
  assert.equal(new Set(scenarios.map(s => s.id)).size, 13);
  assert.deepEqual(scenarios.map(({id, solution}) => ({id, solution})), tested);
});

test('tracks separate incident investigation from troubleshooting', () => {
  assert.equal(scenariosForTrack('catalog').length, 10);
  assert.deepEqual(scenariosForTrack('security').map(s => s.id), ['ir-ssh', 'ir-web', 'ir-integrity']);
  assert.equal(scenariosForTrack('security').every(s => s.objective.includes('report.json')), true);
});
