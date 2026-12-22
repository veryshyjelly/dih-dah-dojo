import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Paddles } from './paddles';

for (const mode of ['A', 'B'] as const) {
  test(`iambic ${mode}: hold repeats, squeeze alternates and release ends the sequence`, () => {
    const p = new Paddles(mode);
    p.press('left', 'dit');
    assert.equal(p.next(), 'dit');
    assert.equal(p.next(), 'dit');
    p.press('right', 'dah');
    assert.deepEqual([p.next(), p.next(), p.next()], ['dah', 'dit', 'dah']);
    p.release('right');
    p.release('left');
    assert.equal(p.next(), mode === 'B' ? 'dit' : null);
    assert.equal(p.next(), null);
  });
}
test('a short opposite tap within the mark or gap survives, without a phantom repeat', () => {
  const p = new Paddles('A');
  p.press('key', 'dah');
  assert.equal(p.next(), 'dah');
  p.release('key');
  p.press('touch', 'dit');
  p.release('touch');
  assert.equal(p.next(), 'dit');
  assert.equal(p.next(), null);
  p.press('key', 'dit');
  p.press('touch', 'dit');
  p.release('key');
  assert.equal(p.next(), 'dit');
  assert.equal(p.next(), 'dit');
  p.release('touch');
  assert.equal(p.next(), null);
});
