import type { Store } from './store';

// A cluster boot is a verified restore or upgrade, never an implicit first install.
export async function binding(env: NodeJS.ProcessEnv, store: Store) {
  const host = env.DOJO_BIND ?? '127.0.0.1';
  if (host === '127.0.0.1') return host;
  if (host !== '0.0.0.0') throw new Error('Unsupported DOJO_BIND');
  for (const key of ['APP_ORIGIN', 'API_ORIGIN']) {
    const value = env[key];
    if (!value || !value.startsWith('https://') || new URL(value).origin !== value)
      throw new Error(`Expected HTTPS origin for ${key}`);
  }
  for (const key of [
    'AUTH_SECRET',
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'GITHUB_CLIENT_ID',
    'GITHUB_CLIENT_SECRET',
  ])
    if (!env[key]?.trim()) throw new Error(`Missing ${key}`);
  const verified = await store.db.query('SELECT 1 FROM dojo_cutover WHERE id=1');
  if (verified.rowCount !== 1) throw new Error('Dojo database is not verified');
  for (const table of [
    'user',
    'session',
    'account',
    'verification',
    'dojo_profiles',
    'dojo_blocks',
    'dojo_epochs',
    'dojo_language',
  ])
    await store.db.query(`SELECT 1 FROM "${table}" LIMIT 0`);
  return host;
}
