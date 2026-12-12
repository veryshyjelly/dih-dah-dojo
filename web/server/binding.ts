import Database from 'better-sqlite3';

// A cluster boot is a restore or upgrade, never an implicit first install.
export function binding(env: NodeJS.ProcessEnv, path: string) {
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
  ]) {
    if (!env[key]?.trim()) throw new Error(`Missing ${key}`);
  }
  const db = new Database(path, { readonly: true, fileMustExist: true });
  try {
    for (const table of ['user', 'session', 'account', 'dojo_profiles', 'dojo_blocks']) {
      db.prepare(`SELECT 1 FROM "${table}" LIMIT 0`).all();
    }
  } finally {
    db.close();
  }
  return host;
}
