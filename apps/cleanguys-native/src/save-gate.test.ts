import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveOnItsWay } from './save-gate.ts';

test('evidence is not saved again while its save waits or runs', () => {
  for (const state of ['waiting', 'running']) assert.equal(saveOnItsWay([{ group: 'evidence:1', state }], 'evidence:1'), true);
  assert.equal(saveOnItsWay([{ group: 'evidence:1', state: 'refused' }], 'evidence:1'), false);
  assert.equal(saveOnItsWay([{ group: 'evidence:2', state: 'running' }], 'evidence:1'), false);
});
