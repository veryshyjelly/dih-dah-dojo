import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import init, { Engine, AudioKernel } from '../public/engine/dojo.js';
await init({
  module_or_path: await readFile(new URL('../public/engine/dojo_bg.wasm', import.meta.url)),
});
function capture(engine: Engine, symbol: string, at = 1100) {
  engine.next_trial(Date.now());
  engine.marker(1, 0, 48000, 1000, 0);
  engine.marker(2, 0, 52800, 1100, 0);
  const result = JSON.parse(engine.answer(symbol, at));
  assert.equal(result.accepted, true);
  return JSON.parse(engine.close_trial(Date.now(), at + 500));
}
test('WASM uses injected clocks, native scores and replayable binary checkpoints', () => {
  const engine = new Engine();
  engine.bootstrap('KM', Date.now());
  engine.begin_session();
  engine.prepare(
    JSON.stringify({
      id: 'parity-block',
      mode: 'recognition',
      source: 'guided',
      now: Date.now(),
      at: 900,
      seed: 123,
    }),
  );
  const feedback = capture(engine, 'Z');
  assert.equal(feedback.correct, false);
  const result = JSON.parse(engine.finish(true, 2000));
  assert.equal(result.attempt, 0);
  assert.equal(result.targets, 1);
  assert.equal(result.source, 'guided');
  assert.deepEqual(JSON.parse(engine.progress(Date.now(), 30)).lastGuided, {
    recognition: result.utc,
    copying: null,
  });
  const recent = (now: number) => JSON.parse(engine.progress(now, 30)).recentGuided;
  assert.deepEqual(recent(result.utc), { recognition: [result.utc], copying: [] });
  assert.deepEqual(recent(result.utc - 1).recognition, []);
  assert.deepEqual(recent(result.utc + 30 * 86400000).recognition, []);
  const server = new Engine();
  server.bootstrap('KM', Date.now());
  server.begin_session();
  const evaluated = JSON.parse(server.accept(engine.packet(), true));
  assert.deepEqual(evaluated, result);
  const restored = new Engine();
  restored.load(server.checkpoint());
  assert.equal(JSON.parse(restored.snapshot(Date.now())).introduced, 'KM');
  engine.free();
  server.free();
  restored.free();
});
test('assisted replay, unknown and expired captures stay distinct', () => {
  const engine = new Engine();
  engine.bootstrap('KM', Date.now());
  engine.prepare(
    JSON.stringify({
      id: 'replay',
      mode: 'recognition',
      source: 'guided',
      now: Date.now(),
      at: 0,
      seed: 42,
    }),
  );
  engine.next_trial(Date.now());
  engine.marker(1, 0, 0, 1000, 0);
  engine.marker(2, 0, 4800, 1100, 0);
  assert.equal(JSON.parse(engine.answer('replay', 1150)).replay, true);
  assert.equal(JSON.parse(engine.close_trial(Date.now(), 1700)).assisted, true);
  engine.disclose('K', Date.now());
  engine.next_trial(Date.now());
  engine.marker(1, 0, 0, 2000, 0);
  engine.marker(2, 0, 4800, 2100, 0);
  assert.equal(JSON.parse(engine.answer('unknown', 2200)).unknown, true);
  const f = JSON.parse(engine.close_trial(Date.now(), 2700));
  assert.equal(f.unknown, true);
  engine.next_trial(Date.now());
  engine.marker(1, 0, 0, 3000, 0);
  engine.marker(2, 0, 4800, 3100, 0);
  assert.equal(JSON.parse(engine.answer('K', 20000)).accepted, false);
  engine.free();
});
test('a replay request is not a missed answer; the retry remains assisted on both engines', () => {
  const browser = new Engine(),
    server = new Engine();
  try {
    const now = Date.now();
    browser.prepare(
      JSON.stringify({
        id: 'replay-summary',
        mode: 'recognition',
        source: 'demo',
        characters: 'KM',
        now,
        at: 0,
      }),
    );
    const request = capture(browser, 'replay');
    browser.disclose(request.expected, now);
    const retry = capture(browser, request.expected);
    assert.equal(retry.correct, true);
    const result = JSON.parse(browser.finish(false, 3000));
    assert.equal(result.targets, 0);
    assert.deepEqual(result.recognition, {
      correct: 0,
      assisted: 1,
      assistedCorrect: 1,
      replays: 1,
      missed: '',
    });
    assert.deepEqual(JSON.parse(server.accept(browser.packet(), true)), result);
  } finally {
    browser.free();
    server.free();
  }
});
test('manual tool evidence never enters adaptive progress and interrupted copying can be saved', () => {
  const engine = new Engine();
  engine.prepare(
    JSON.stringify({
      id: 'tool',
      mode: 'copying',
      source: 'tool',
      text: 'KM',
      characters: 'KM',
      c: 20,
      e: 20,
      now: Date.now(),
      at: 0,
    }),
  );
  engine.marker(0, 0, 0, 0, 0);
  engine.marker(1, 0, 0, 0, 0);
  engine.edit('K', 100);
  engine.interrupt('test interruption');
  const result = JSON.parse(engine.finish(false, 150));
  assert.equal(result.interrupted, 'test interruption');
  assert.equal(JSON.parse(engine.progress(Date.now(), 30)).graphs[1].points.length, 0);
  assert.ok(engine.record().length > 0);
  engine.free();
});
test('uncompleted and placement-only sessions do not inflate the completed session count', () => {
  const engine = new Engine();
  engine.begin_session();
  engine.end_session();
  assert.equal(JSON.parse(engine.snapshot(Date.now())).sessions, 0);
  engine.free();
});
test('server rejects oversized and invalid records without losing a valid checkpoint', () => {
  const engine = new Engine();
  engine.bootstrap('KM', Date.now());
  const before = engine.checkpoint();
  assert.throws(() => engine.accept(new Uint8Array([1, 2, 3]), true));
  assert.deepEqual(engine.checkpoint(), before);
  assert.throws(() => engine.load(new Uint8Array(8 * 1024 * 1024 + 1)));
  engine.free();
});

test('contrast draws ten of each, stays manual and rejects a single sound', () => {
  const engine = new Engine();
  engine.bootstrap('KM', Date.now());
  const config = {
    id: 'contrast',
    source: 'tool',
    mode: 'recognition',
    seed: 19,
    now: Date.now(),
    contrast: true,
    characters: 'KM',
  };
  assert.throws(
    () => engine.prepare(JSON.stringify({ ...config, characters: 'KK' })),
    /two distinct/,
  );
  assert.equal(JSON.parse(engine.prepare(JSON.stringify(config))).count, 20);
  const draws = [];
  for (let i = 0; i < 20; i++) {
    const at = 1000 + i * 1000;
    draws.push(JSON.parse(engine.next_trial(Date.now())).audio.text);
    engine.marker(1, 0, 0, at, 0);
    engine.marker(2, 0, 4800, at + 100, 0);
    engine.answer('K', at + 150);
    engine.close_trial(Date.now(), at + 400);
  }
  engine.finish(true, 21500);
  assert.deepEqual(draws.sort().join(''), 'K'.repeat(10) + 'M'.repeat(10));
  assert.equal(JSON.parse(engine.progress(Date.now(), 30)).lastGuided.recognition, null);
  assert.deepEqual(JSON.parse(engine.progress(Date.now(), 30)).recentGuided.recognition, []);
  engine.free();
});

test('the transfer selector reads only the current profile and preserves its checkpoint', () => {
  const engine = new Engine();
  engine.bootstrap('KMURES', Date.now());
  const before = engine.checkpoint();
  const words = JSON.parse(engine.language_bridge(Date.now(), 17));
  assert.equal(words.length, 5);
  assert.ok(words.every((w: { text: string }) => /^[KMURES]{2,4}$/.test(w.text)));
  assert.deepEqual(engine.checkpoint(), before);
  engine.free();
});

test('two short guided visits teach U before copying or speed changes, then persist the lesson', () => {
  const browser = new Engine(),
    server = new Engine();
  const now = Date.now();
  const state = (engine: Engine) => JSON.parse(engine.snapshot(now));
  try {
    server.bootstrap('KM', now);
    for (let visit = 1; visit <= 3; visit++) {
      browser.restore_checkpoint(server.checkpoint());
      browser.begin_session();
      server.begin_session();
      const at = now + visit * 86400000;
      browser.prepare(
        JSON.stringify({
          mode: 'adaptive',
          source: 'guided',
          now: at,
          seed: visit,
          id: `visit-${visit}`,
          at: 0,
        }),
      );
      if (visit === 3) {
        const teach = JSON.parse(browser.next_trial(at));
        assert.equal(teach.teaching, true);
        assert.equal(teach.symbol, 'U');
        browser.teach('U', at);
      }
      for (let i = 0; i < 20; i++) {
        const t = 1000 + i * 1500;
        const trial = JSON.parse(browser.next_trial(at + t));
        if (visit === 3 && !i) assert.equal(trial.assisted, true);
        browser.marker(1, i, 48000 + t * 48, t, 0);
        browser.marker(2, i, 52800 + t * 48, t + 100, 0);
        browser.answer(trial.audio.text, t + 300);
        browser.close_trial(at + t + 500, t + 500);
      }
      const result = JSON.parse(browser.finish(true, 32000));
      assert.deepEqual(JSON.parse(server.accept(browser.packet(), true)), result);
      assert.deepEqual(state(browser), state(server));
      if (visit < 3) assert.equal(state(server).path.earned, visit);
      server.end_session();
    }
    browser.restore_checkpoint(server.checkpoint());
    assert.equal(state(browser).introduced, 'KMU');
    assert.equal(state(browser).path.next, 'R');
    assert.equal(state(browser).recognitionC, 20);
  } finally {
    browser.free();
    server.free();
  }
});
