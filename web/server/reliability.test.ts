import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { Worker } from 'node:worker_threads';
import { EnginePool } from './engine-pool';
import { testStore, users } from './fixture';
import { createApp } from './app';
import { MAX_BACKUP, MAX_FRAMES, parseBackup } from '../src/backup-format';
import { unavailable } from './errors';

class FakeWorker extends EventEmitter {
  id = 0;
  postMessage({ id }: { id: number }) {
    this.id = id;
  }
  async terminate() {
    return 1;
  }
}
test('a delayed exit cannot reject jobs sent to the replacement worker', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const workers: FakeWorker[] = [];
  const pool = new EnginePool('test', () => {
    const w = new FakeWorker();
    workers.push(w);
    return w as unknown as Worker;
  });
  const job = { state: new Uint8Array() };
  const first = pool.run(job);
  t.mock.timers.tick(15001);
  await assert.rejects(first, { code: 'worker_timeout', status: 503 });
  const next = pool.run(job);
  workers[0].emit('exit', 1);
  workers[1].emit('message', { id: workers[1].id, result: job });
  assert.deepEqual(await next, job);
  assert.equal(pool.pending, 0);
  await pool.close();
  await assert.rejects(pool.run(job), { code: 'stopping' });
});

test('export preserves acceptance order and refuses unsupported sizes before download', async (t) => {
  const store = await testStore();
  t.after(() => store.close());
  const origin = 'http://localhost:5173';
  const { app } = await createApp(
    store,
    {
      run: async () => {
        throw unavailable('queue_full');
      },
    },
    {
      appOrigin: origin,
      apiOrigin: 'http://localhost:8787',
      resolveSession: async () => ({ id: 'one', name: 'Test', email: 'one@example.test' }),
    },
  );
  await users(store);
  const epoch = await store.epoch('one');
  const send = (body: string) =>
    app.request('/api/language', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body,
    });
  for (const body of ['null', '[0]', '{']) assert.equal((await send(body)).status, 400);
  const busy = await send(JSON.stringify({ epoch, packet: 'AQ==' }));
  assert.equal(busy.status, 503);
  assert.equal((await busy.json()).retryable, true);
  assert.equal((await app.request('/ready')).status, 503);
  await store.account('one', async (a) => {
    await a.addActivity('z', Buffer.from('first'), 1);
    await a.addActivity('a', Buffer.from('second'), 1);
  });
  const file = await parseBackup(await store.export('one'));
  assert.deepEqual(
    file.frames.map((f) => Buffer.from(f.bytes).toString()),
    ['first', 'second'],
  );
  await store.db.query(
    `INSERT INTO dojo_language(owner,id,packet,created) SELECT 'one',i::text,'a',1 FROM generate_series(3,$1::int) i`,
    [MAX_FRAMES],
  );
  assert.equal((await parseBackup(await store.export('one'))).frames.length, MAX_FRAMES);
  await store.account('one', (a) => a.addActivity('over', Buffer.from('a'), 2));
  assert.equal((await app.request('/api/account/export')).status, 413);
  await store.reset('one');
  const length = (MAX_BACKUP - 40 - 4 * 6) / 4;
  await store.db.query(
    `INSERT INTO dojo_language(owner,id,packet,created) SELECT 'one',i::text,repeat('a',$1::int)::bytea,1 FROM generate_series(1,4) i`,
    [length],
  );
  assert.equal((await store.export('one')).length, MAX_BACKUP);
  await store.db.query(`UPDATE dojo_language SET packet=packet||'a'::bytea WHERE id='1'`);
  await assert.rejects(store.export('one'), { code: 'backup_limit' });
});

test('large history pages retain a cursor and account lock timeouts are retryable', async (t) => {
  const store = await testStore();
  t.after(() => store.close());
  const origin = 'http://localhost:5173';
  const { app } = await createApp(
    store,
    {
      run: async () => {
        throw Error('unused');
      },
    },
    {
      appOrigin: origin,
      apiOrigin: 'http://localhost:8787',
      resolveSession: async () => ({ id: 'one', name: 'Test', email: 'one@example.test' }),
    },
  );
  await users(store);
  const epoch = await store.epoch('one');
  await store.account('one', async (a) => {
    for (const id of ['history-a', 'history-b'])
      await a.addBlock({
        id,
        input: 'keyboard',
        packet: Buffer.from('a'),
        record: Buffer.alloc(5 * 1024 * 1024),
        applied: true,
        created: 1,
        summary: { source: 'guided', targets: 1 },
      });
  });
  const page = await store.history('one', 'keyboard', Number.MAX_SAFE_INTEGER);
  assert.equal(page.length, 1);
  assert.equal(page[0].more, true);
  assert.equal((await store.history('one', 'keyboard', page[0].seq))[0].more, false);
  const lock = await store.db.connect();
  try {
    await lock.query('BEGIN');
    await lock.query('SELECT * FROM dojo_epochs FOR UPDATE');
    const blocked = await app.request('/api/language');
    assert.equal(blocked.status, 503);
    assert.equal(blocked.headers.get('Retry-After'), '2');
  } finally {
    await lock.query('ROLLBACK');
    lock.release();
  }
  assert.equal(await store.epoch('one'), epoch);
});
