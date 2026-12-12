import { Store } from './store';
import { importSnapshot } from './import-sqlite';

if (process.argv.length !== 3) throw new Error('Usage: node server-dist/migrate.mjs SNAPSHOT');
const store = new Store(process.env.DATABASE_URL ?? '');
try {
  console.log('Verified Dojo import', await importSnapshot(store, process.argv[2]));
} catch (error) {
  // Never log failed rows, connection details, provider tokens or session data.
  console.error(
    'Dojo import failed.',
    error instanceof Error && 'code' in error
      ? error.code
      : 'Check snapshot, empty target and schema compatibility.',
  );
  process.exitCode = 1;
} finally {
  await store.close();
}
