import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { testStore } from './fixture';
import { importSnapshot } from './import-sqlite';
import { createApp } from './app';

function fixture(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE user(id TEXT,name TEXT,email TEXT,emailVerified INTEGER,image TEXT,createdAt DATE,updatedAt DATE);
 CREATE TABLE account(id TEXT,accountId TEXT,providerId TEXT,userId TEXT,accessToken TEXT,refreshToken TEXT,idToken TEXT,accessTokenExpiresAt DATE,refreshTokenExpiresAt DATE,scope TEXT,password TEXT,createdAt DATE,updatedAt DATE);
 CREATE TABLE session(id TEXT,expiresAt DATE,token TEXT,createdAt DATE,updatedAt DATE,ipAddress TEXT,userAgent TEXT,userId TEXT);
 CREATE TABLE verification(id TEXT,identifier TEXT,value TEXT,expiresAt DATE,createdAt DATE,updatedAt DATE);
 CREATE TABLE dojo_epochs(owner TEXT,generation TEXT);
 CREATE TABLE dojo_language(owner TEXT,id TEXT,packet BLOB,created INTEGER);
 CREATE TABLE dojo_profiles(owner TEXT,input TEXT,revision INTEGER,state BLOB);
 CREATE TABLE dojo_blocks(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT,owner TEXT,input TEXT,source TEXT,applied INTEGER,record BLOB,packet BLOB,created INTEGER,kind TEXT,attempt REAL,final_accuracy REAL,targets INTEGER,decision TEXT,pace TEXT,interrupted TEXT,completed INTEGER);
 INSERT INTO dojo_epochs VALUES('learner','existing-epoch');
 INSERT INTO dojo_profiles VALUES('learner','touch',12,x'00ff00');
 `);
  db.exec(`INSERT INTO dojo_language(rowid,owner,id,packet,created) VALUES(29,'learner','event',x'ff',123);
 INSERT INTO dojo_blocks VALUES(47,'existing','learner','touch','guided',1,x'ff00',x'03',456,'test',0.75,NULL,4,'hold','steady',NULL,1);
 INSERT INTO dojo_blocks(seq) VALUES(83); DELETE FROM dojo_blocks WHERE seq=83;`);
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO user VALUES('learner','Name','local@example.test',1,NULL,?,?)`).run(
    now,
    now,
  );
  for (const provider of ['github', 'google'])
    db.prepare(
      `INSERT INTO account VALUES(?,? ,?,'learner','fixture-token',NULL,NULL,NULL,NULL,NULL,NULL,?,?)`,
    ).run(provider, provider + '-id', provider, now, now);
  db.prepare(`INSERT INTO session VALUES('id',?,'fixture-session',?,?,NULL,NULL,'learner')`).run(
    new Date(Date.now() + 86400000 * 6).toISOString(),
    now,
    now,
  );
  db.close();
}

test('database migration preserves signed sessions, external IDs, binary state and high water marks', async (t) => {
  const store = await testStore();
  t.after(() => store.close());
  const dir = mkdtempSync(join(tmpdir(), 'dojo-import-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'source.sqlite');
  fixture(path);
  const original = readFileSync(path);
  const counts = await importSnapshot(store, path);
  assert.equal(counts.account, 2);
  assert.equal(counts.dojo_blocks, 1);
  assert.deepEqual(readFileSync(path), original);
  await assert.rejects(importSnapshot(store, path), /must be empty/);
  const secret = 'test-secret-with-at-least-thirty-two-characters';
  const { app } = await createApp(
    store,
    {
      run: async () => {
        throw Error('unused');
      },
    },
    { apiOrigin: 'https://dojo.example.test', appOrigin: 'https://dojo.example.test', secret },
  );
  const signature = createHmac('sha256', secret).update('fixture-session').digest('base64');
  const response = await app.request('/api/session', {
    headers: {
      cookie: `__Secure-better-auth.session_token=${encodeURIComponent('fixture-session.' + signature)}`,
    },
  });
  assert.equal((await response.json()).user?.id, 'learner');
  assert.equal(await store.epoch('learner'), 'existing-epoch');
  assert.deepEqual((await store.profile('learner', 'touch'))!.state, Buffer.from([0, 255, 0]));
  assert.equal((await store.profile('learner', 'touch'))!.revision, 12);
  assert.equal((await store.history('learner', 'touch', 100))[0].seq, 47);
  assert.equal(
    await store.account('learner', (a) => a.addActivity('next', Buffer.from('ok'), 999)),
    30,
  );
  assert.equal(
    (await store.db.query(`SELECT nextval('dojo_blocks_seq_seq') AS n`)).rows[0].n,
    '84',
  );
  const updates = await Promise.all(
    [1, 2].map((i) => store.account('learner', (a) => a.update('touch', Buffer.from([i]), 12))),
  );
  assert.equal(updates.filter(Boolean).length, 1);
});

test('a late bad record rolls back every copied table and leaves the database unverified', async (t) => {
  const store = await testStore();
  t.after(() => store.close());
  const dir = mkdtempSync(join(tmpdir(), 'dojo-bad-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'source.sqlite');
  fixture(path);
  const db = new DatabaseSync(path);
  db.exec("UPDATE dojo_blocks SET owner='missing'");
  db.close();
  await assert.rejects(importSnapshot(store, path), { code: '23503' });
  for (const table of ['user', 'account', 'dojo_profiles', 'dojo_cutover'])
    assert.equal((await store.db.query(`SELECT * FROM "${table}"`)).rowCount, 0);
});
