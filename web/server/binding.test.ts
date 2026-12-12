import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import Database from 'better-sqlite3';
import { binding } from './binding';

test('cluster binding requires a restored database and both OAuth providers', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'dojo-bind-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'dojo.sqlite');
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
  assert.equal(binding({}, file), '127.0.0.1');
  assert.throws(() => binding({ DOJO_BIND: '::' }, file), /DOJO_BIND/);
  assert.throws(
    () => binding({ ...env, API_ORIGIN: 'http://api.example.org' }, file),
    /API_ORIGIN/,
  );
  assert.throws(() => binding({ ...env, GOOGLE_CLIENT_SECRET: '' }, file), /GOOGLE_CLIENT_SECRET/);
  assert.throws(() => binding({ ...env, GITHUB_CLIENT_ID: '' }, file), /GITHUB_CLIENT_ID/);
  assert.throws(() => binding({ ...env, AUTH_SECRET: '' }, file), /AUTH_SECRET/);
  assert.throws(() => binding(env, file));
  assert.equal(existsSync(file), false);
  const db = new Database(file);
  try {
    assert.throws(() => binding(env, file), /no such table/);
    for (const table of ['user', 'session', 'account', 'dojo_profiles', 'dojo_blocks']) {
      db.exec(`CREATE TABLE "${table}" (id TEXT)`);
    }
    assert.equal(binding(env, file), '0.0.0.0');
  } finally {
    db.close();
  }
});
