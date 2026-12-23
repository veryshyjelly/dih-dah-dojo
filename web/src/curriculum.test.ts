import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockCoaching, contrasts, dailyPlan, practiceWeeks } from './curriculum';
import type { Summary, CharacterEstimate } from './types';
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

test('contrasts rank recurring substitutions without teaching unintroduced responses', () => {
  const m = { ...k, symbol: 'M' };
  const seen = {
    ...k,
    recognition: {
      ...estimate,
      confusions: [
        { response: 'M', count: 4 },
        { response: 'H', count: 10 },
      ],
    },
  };
  const pairs = contrasts([seen, m, { ...k, symbol: 'H', introduced: false }]);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].sounds, 'KM');
  assert.equal(pairs[0].count, 4);
  assert.equal(contrasts([k, m])[0].count, 0);
});

test('four local weeks count distinct dates, not blocks or elapsed hours', () => {
  // March 8 spans 23 hours in America/Los_Angeles.
  const now = new Date(2026, 2, 9, 0, 5);
  const day = (d: number) => +new Date(2026, 2, 9 - d, 23, 59);
  const recentGuided = {
    recognition: [day(28), day(27), day(7), day(1), +now + 1],
    copying: [day(1), day(1), +now],
  };
  const summary = practiceWeeks(
    { recentGuided, lastGuided: { recognition: day(1), copying: +now } },
    now,
  );
  assert.deepEqual(
    summary.weeks.map((w) => [w.days.size, w.recognition, w.copying]),
    [
      [1, 1, 0],
      [0, 0, 0],
      [1, 1, 0],
      [2, 1, 3],
    ],
  );
  assert.equal(summary.active, 4);
  assert.equal(summary.gap, 0);
  const gap = (at: number | null) =>
    practiceWeeks(
      {
        recentGuided: { recognition: [], copying: [] },
        lastGuided: { recognition: at, copying: null },
      },
      now,
    ).gap;
  assert.equal(gap(day(7)), 7);
  assert.equal(gap(day(40)), 40);
  assert.equal(gap(null), null);
});

test('coaching separates help, recurring mistakes and transfer; checks and manual work are excluded', () => {
  const base: Summary = {
    recognition: { assisted: 0, assistedCorrect: 0, correct: 4, missed: '', replays: 0 },
    kind: 'Recognition',
    attempt: 1,
    finalAccuracy: 1,
    gaps: 0,
    source: 'guided',
    completed: true,
    interrupted: null,
    targets: 4,
    reason: '',
    pace: '',
    decision: '',
    qualifying: false,
    details: [],
  };
  const chars = [
    { ...k, recognition: { ...estimate, confusions: [{ response: 'M', count: 5 }] } },
    { ...k, symbol: 'M' },
  ];
  const coach = (patch: Partial<Summary>) => blockCoaching({ ...base, ...patch }, chars, 'meaning');
  for (const patch of [
    { source: 'tool' },
    { completed: false },
    { interrupted: 'stop' },
    { kind: 'Check' },
    { kind: 'Entry' },
  ])
    assert.equal(coach(patch), null);
  assert.equal(coach({})?.action, 'head');
  const missed = { ...base.recognition!, missed: 'K', correct: 3 };
  assert.deepEqual(coach({ recognition: missed })?.action, { pair: 'KM' });
  assert.equal(coach({ recognition: { ...missed, missed: 'M' } })?.action, 'plan');
  assert.match(
    coach({ targets: 0, recognition: { ...missed, assisted: 4, correct: 0 } })!.note,
    /No independent/,
  );
  const copying = { recognition: null, kind: 'Copying', attempt: 0.75 };
  assert.match(coach(copying)!.note, /Editing/);
  assert.match(coach({ ...copying, gaps: 2 })!.note, /2 catch-up gaps/);
});
