import { randomBytes } from 'node:crypto';
import { Client } from 'pg';
import { Store } from './store';

// A distinct database keeps Better Auth's schema introspection isolated across test files.
export async function testStore() {
  const url = new URL(process.env.TEST_DATABASE_URL ?? '');
  if (url.pathname !== '/dojo_test')
    throw new Error('Use a dedicated dojo_test server with CREATEDB');
  const admin = new Client({ connectionString: url.href });
  const name = 'dojo_fixture_' + randomBytes(10).toString('hex');
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  url.pathname = '/' + name;
  return new (class extends Store {
    override async close() {
      await super.close();
      try {
        await admin.query(`DROP DATABASE ${name}`);
      } finally {
        await admin.end();
      }
    }
  })(url.href);
}
export async function users(store: Store, ids = ['one', 'two']) {
  for (const id of ids)
    await store.db.query(
      `INSERT INTO "user"(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,$1,$2,true,now(),now())`,
      [id, id + '@example.test'],
    );
}
