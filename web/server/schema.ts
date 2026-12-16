// Explicit deployment step; never sets the verified cutover marker.
import { getMigrations } from 'better-auth/db/migration';
import { Store } from './store';
const store = new Store(process.env.DATABASE_URL ?? '');
try {
  const { runMigrations } = await getMigrations({ database: store.db });
  await runMigrations();
  await store.migrate();
} finally {
  await store.close();
}
