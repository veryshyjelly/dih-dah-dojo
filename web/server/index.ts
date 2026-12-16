import { serve } from '@hono/node-server';
import { binding } from './binding';
import { Store } from './store';
import { EnginePool } from './engine-pool';
import { createApp } from './app';
const store = new Store(process.env.DATABASE_URL ?? '');
const hostname = await binding(process.env, store);
const pool = new EnginePool();
const { app } = await createApp(store, pool, {
  appOrigin: process.env.APP_ORIGIN || 'http://127.0.0.1:5173',
  apiOrigin: process.env.API_ORIGIN || 'http://127.0.0.1:8787',
  secret: process.env.AUTH_SECRET,
  googleId: process.env.GOOGLE_CLIENT_ID,
  googleSecret: process.env.GOOGLE_CLIENT_SECRET,
  githubId: process.env.GITHUB_CLIENT_ID,
  githubSecret: process.env.GITHUB_CLIENT_SECRET,
});
const server = serve(
  {
    fetch: app.fetch,
    hostname,
    port: Number(process.env.PORT || 8787),
  },
  () => console.log(`Dojo API listening on ${hostname}.`),
);
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  const deadline = setTimeout(() => process.exit(1), 30000);
  deadline.unref();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pool.close();
  await store.close();
}
process.on('SIGTERM', () => void close());
process.on('SIGINT', () => void close());
