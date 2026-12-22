import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyPlan } from './curriculum';
import type { CharacterEstimate } from './types';
const estimate = {
  mean: 0.6,
  lower: 0.3,
  upper: 0.9,
  n: 15,
  reliable: true,
  median: null,
  p90: null,
  latencyN: 0,
  confusions: [],
};
const k: CharacterEstimate = {
  symbol: 'K',
  due: true,
  introduced: true,
  recognition: estimate,
  copying: estimate,
};
test('due review beats goal; completed blocks move last until local midnight', () => {
  const now = new Date(2026, 3, 3, 10);
  const plan = (recognition: number | null, due = true) =>
    dailyPlan(
      { characters: [{ ...k, due }], lastGuided: { recognition, copying: null } },
      'recognition',
      'radio',
      now,
    );
  assert.equal(plan(null, false)[0].mode, 'copying');
  assert.equal(plan(null)[0].mode, 'recognition');
  assert.equal(plan(+now)[1].done, true);
  assert.equal(plan(+new Date(2026, 3, 2, 23, 59))[0].done, false);
  assert.match(plan(null, false)[0].hint, /K/);
});
