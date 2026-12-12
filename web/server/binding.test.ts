import assert from 'node:assert/strict';
import { test } from 'node:test';
import { binding } from './binding';
import { testStore } from './fixture';
import { createApp } from './app';

test('cluster binding requires a verified database and both OAuth providers', async (t) => {
  const store = await testStore();
  t.after(() => store.close());
  const env = {
    DOJO_BIND: '0.0.0.0',
    APP_ORIGIN: 'https://app.example.org',
    API_ORIGIN: 'https://api.example.org',
    AUTH_SECRET: 'fixture',
    GOOGLE_CLIENT_ID: 'google',
    GOOGLE_CLIENT_SECRET: 'fixture',
    GITHUB_CLIENT_ID: 'github',
    GITHUB_CLIENT_SECRET: 'fixture',
  };
  assert.equal(await binding({}, store), '127.0.0.1');
  await assert.rejects(binding({ DOJO_BIND: '::' }, store), /DOJO_BIND/);
  await assert.rejects(
    binding({ ...env, API_ORIGIN: 'http://api.example.org' }, store),
    /API_ORIGIN/,
  );
  for (const key of ['GOOGLE_CLIENT_SECRET', 'GITHUB_CLIENT_ID', 'AUTH_SECRET'])
    await assert.rejects(binding({ ...env, [key]: '' }, store), new RegExp(key));
  await assert.rejects(binding(env, store), /dojo_cutover/);
  await createApp(
    store,
    {
      run: async () => {
        throw Error('unused');
      },
    },
    { apiOrigin: 'http://localhost:8787', appOrigin: 'http://localhost:5173' },
  );
  await assert.rejects(binding(env, store), /not verified/);
  await store.db.query('INSERT INTO dojo_cutover(id) VALUES(1)');
  assert.equal(await binding(env, store), '0.0.0.0');
});
