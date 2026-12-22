import { test } from 'node:test';
import assert from 'node:assert/strict';
import { operator } from './radio';
test('operators vary pitch at both preference boundaries without exceeding timing limits', () => {
  for (const hz of [300, 350, 600, 900, 1000]) {
    for (const [c, e] of [
      [12, 3],
      [20, 20],
      [60, 60],
    ]) {
      const stations = [0, 1, 2].map((i) => operator(i, hz, c, e));
      assert.equal(new Set(stations.map((s) => s.frequency)).size, 3);
      for (const s of stations) {
        assert.ok(s.frequency >= 300 && s.frequency <= 1000);
        assert.ok(s.c >= e && s.c >= 12 && s.c <= 60);
      }
    }
  }
});
import { nextChannel, channelSteps } from './radio';
test('channel steps use pairs of exact independent copies, ignore assistance, ease after a miss and clamp both ends', () => {
  let p = { level: 0, run: 0 };
  for (const step of ['noise', 'fading', 'pileup', 'pileup']) {
    p = nextChannel(p, true);
    assert.equal(nextChannel(p, null), p);
    p = nextChannel(p, true);
    assert.equal(channelSteps[p.level], step);
  }
  for (const step of ['fading', 'noise', 'clean', 'clean']) {
    p = nextChannel(nextChannel(p, true), false);
    assert.equal(channelSteps[p.level], step);
    assert.equal(p.run, 0);
  }
});
