import { BackupError, parseBackup, MAX_BACKUP } from '../src/backup-format';
import { baseline, validateAccount, commitAccount } from './backups';
import { Hono } from 'hono';
import type { MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { randomBytes } from 'node:crypto';
import type { Account, Store } from './store';
import type { EnginePool } from './engine-pool';
import { ServiceError, unavailable } from './errors';
import { getProfile, profiles, submitBlock, validRevision, packetBytes } from './submissions';
import type { HonoRequest } from 'hono';
async function jsonBody(req: HonoRequest) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new ServiceError(400, 'invalid_json', 'Expected a JSON object.');
  return body;
}

export type Identity = {
  id: string;
  email: string;
  name: string;
  image?: string | null;
};
export type Config = {
  appOrigin: string;
  apiOrigin: string;
  secret?: string;
  googleId?: string;
  googleSecret?: string;
  githubId?: string;
  githubSecret?: string;
  resolveSession?: (headers: Headers) => Promise<Identity | null>;
};
export async function createApp(store: Store, pool: Pick<EnginePool, 'run'>, config: Config) {
  const production = config.apiOrigin.startsWith('https://');
  if (production && !config.secret) throw new Error('AUTH_SECRET is required in production');
  const providers = {
    google: !!(config.googleId && config.googleSecret),
    github: !!(config.githubId && config.githubSecret),
  };
  const auth = betterAuth({
    database: store.db,
    baseURL: config.apiOrigin,
    secret: config.secret || randomBytes(32).toString('hex'),
    trustedOrigins: [config.appOrigin],
    session: { freshAge: 15 * 60 },
    user: { deleteUser: { enabled: true } },
    advanced: { useSecureCookies: production },
    socialProviders: {
      ...(providers.google
        ? {
            google: {
              clientId: config.googleId!,
              clientSecret: config.googleSecret!,
            },
          }
        : {}),
      ...(providers.github
        ? {
            github: {
              clientId: config.githubId!,
              clientSecret: config.githubSecret!,
            },
          }
        : {}),
    },
  });
  const schema = await getMigrations(auth.options);
  if (production) {
    if (schema.toBeCreated.length || schema.toBeAdded.length || schema.unsafeChanges.length)
      throw new Error('Apply the auth schema before starting the API.');
    await store.verifySchema();
  } else {
    await schema.runMigrations();
    await store.migrate();
  }
  const identity =
    config.resolveSession ??
    (async (headers: Headers) => (await auth.api.getSession({ headers }))?.user ?? null);
  const app = new Hono<{ Variables: { user: Identity } }>();
  app.use(
    '*',
    cors({
      origin: config.appOrigin,
      credentials: true,
      allowMethods: ['GET', 'POST', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
      maxAge: 600,
    }),
  );
  app.use('*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    const start = performance.now();
    await next();
    if (production)
      console.info(
        JSON.stringify({
          event: 'api',
          method: c.req.method,
          route: c.req.routePath,
          status: c.res.status,
          ms: Math.round(performance.now() - start),
          dbWaiting: store.db.waitingCount,
          queue: 'pending' in pool ? pool.pending : undefined,
        }),
      );
  });
  app.use('/api/*', (c, next) =>
    bodyLimit({
      maxSize:
        c.req.path.startsWith('/api/account/import') || c.req.path === '/api/language/import'
          ? MAX_BACKUP
          : 12 * 1024 * 1024,
      onError: (c) =>
        c.json({ error: 'Upload exceeds the limit. Account backups must be under 32 MiB.' }, 413),
    })(c, next),
  );
  const attempts = new Map<string, { count: number; at: number }>();
  app.use('/api/*', async (c, next) => {
    if (c.req.method === 'OPTIONS') return next();
    const origin = c.req.header('Origin');
    if (c.req.method !== 'GET' && origin !== config.appOrigin)
      return c.json({ error: 'This request origin is not allowed.' }, 403);
    const key = c.req.header('CF-Connecting-IP') || 'local';
    const now = Date.now();
    let item = attempts.get(key);
    if (!item || now - item.at > 60000) {
      item = { count: 0, at: now };
      attempts.set(key, item);
    }
    if (++item.count > 240) return c.json({ error: 'Too many requests. Retry in a minute.' }, 429);
    if (attempts.size > 2000)
      for (const [k, v] of attempts) if (now - v.at > 60000) attempts.delete(k);
    if (attempts.size > 4000)
      return c.json({ error: 'The account service is busy. Retry shortly.' }, 503);
    return next();
  });
  app.get('/live', (c) => c.json({ ok: true }));
  app.get('/health', async (c) => {
    await store.db.query('SELECT 1');
    return c.json({ ok: true, service: 'dojo-api', providers });
  });
  app.get('/ready', async (c) => {
    await store.db.query('SELECT 1');
    await pool.run({ state: new Uint8Array(), action: 'initialize' });
    return c.json({ ok: true });
  });
  app.get('/api/session', async (c) =>
    c.json({ user: await identity(c.req.raw.headers), providers, guardedAccounts: true }),
  );
  app.all('/api/auth/*', async (c) => {
    if (c.req.path === '/api/auth/delete-user')
      return c.json({ error: 'Use the account deletion confirmation.' }, 400);
    return auth.handler(c.req.raw);
  });
  const authenticated: MiddlewareHandler<{
    Variables: { user: Identity };
  }> = async (c, next) => {
    const user = await identity(c.req.raw.headers);
    if (!user) return c.json({ error: 'Sign in to save personal progress.' }, 401);
    if (c.req.query('owner') !== undefined && c.req.query('owner') !== user.id)
      throw new ServiceError(
        409,
        'owner_changed',
        'The signed-in account changed. Reopen this page.',
      );
    c.set('user', user);
    return next();
  };
  app.use('/api/profile/*', authenticated);
  app.use('/api/records/*', authenticated);
  app.use('/api/blocks', authenticated);
  app.use('/api/language', authenticated);
  app.use('/api/language/*', authenticated);
  app.use('/api/account/*', authenticated);

  app.get('/api/language', async (c) => {
    const owner = c.get('user').id;
    const after = Number(c.req.query('after') || 0);
    if (!Number.isSafeInteger(after) || after < 0) return c.json({ error: 'Invalid cursor' }, 400);
    return store.account(owner, async (a) => {
      if ((after > 0 || c.req.query('epoch') !== undefined) && c.req.query('epoch') !== a.epoch)
        throw new ServiceError(410, 'reset', 'Activity was reset. Refresh before continuing.');
      const rows = (
        await a.db.query<{ seq: number; packet: Buffer }>(
          'SELECT seq::float8 AS seq,packet FROM dojo_language WHERE owner=$1 AND seq>$2 ORDER BY dojo_language.seq LIMIT 100',
          [owner, after],
        )
      ).rows;
      return c.json({
        epoch: a.epoch,
        records: rows.map((r) => r.packet.toString('base64')),
        sequences: rows.map((r) => r.seq),
        cursor: rows.at(-1)?.seq ?? after,
        more: rows.length === 100,
      });
    });
  });
  app.post('/api/language/import', async (c) => {
    const owner = c.get('user').id,
      epoch = c.req.query('epoch'),
      cursor = Number(c.req.query('cursor'));
    const unchanged = async (a: Account) =>
      epoch === a.epoch && Number.isSafeInteger(cursor) && cursor === (await a.lastActivity());
    if (!(await store.account(owner, unchanged)))
      return c.json({ error: 'Account activity changed. Preview the backup again.' }, 409);
    const parsed = await parseBackup(new Uint8Array(await c.req.arrayBuffer()));
    if (parsed.kind !== 'language') throw new BackupError('Choose a browser activity backup.');
    const incoming = new Map<string, Buffer>();
    let duplicates = 0;
    for (const f of parsed.frames) {
      const result = await pool.run({
        state: new Uint8Array(),
        packet: f.bytes,
        action: 'language',
      });
      const id = String((result.summary!.activity as { id: string }).id);
      const bytes = Buffer.from(f.bytes),
        known = incoming.get(id);
      if (known) {
        if (!known.equals(bytes))
          throw new BackupError('Conflicting activity ID. Nothing was imported.');
        duplicates++;
      } else incoming.set(id, bytes);
    }
    return await store.account(owner, async (a) => {
      if (!(await unchanged(a)))
        return c.json({ error: 'Account activity changed. Preview the backup again.' }, 409);
      let created = Date.now(),
        imported = 0;
      for (const [id, packet] of incoming) {
        const known = await a.activity(id);
        if (known) {
          if (!known.packet.equals(packet))
            throw new BackupError('Conflicting activity ID. Nothing was imported.');
          duplicates++;
        } else {
          await a.addActivity(id, packet, created++);
          imported++;
        }
      }
      return c.json({ imported, duplicates });
    });
  });
  app.post('/api/language', async (c) => {
    const owner = c.get('user').id,
      body = await jsonBody(c.req);
    if (body.owner !== undefined && body.owner !== owner)
      return c.json({ error: 'The signed-in account changed. Reopen this page.' }, 409);
    if (typeof body.epoch !== 'string' || !body.epoch)
      throw new ServiceError(400, 'invalid_epoch', 'Expected an activity generation.');
    if (body.epoch !== (await store.epoch(owner)))
      return c.json({ error: 'Activity was reset. Refresh before continuing.' }, 410);
    const packet = packetBytes(body.packet, 67500);
    const result = await pool.run({ state: new Uint8Array(), action: 'language', packet });
    const id = (result.summary as { activity: { id: string } }).activity.id;
    return store.account(owner, async (a) => {
      if (body.epoch !== a.epoch) return c.json({ error: 'Activity was reset.' }, 410);
      const existing = await a.activity(id);
      if (existing && !existing.packet.equals(packet))
        return c.json({ error: 'Activity ID already exists' }, 409);
      const seq = existing?.seq ?? (await a.addActivity(id, packet, Date.now()));
      return c.json({ saved: true, seq });
    });
  });

  app.get('/api/profile/:input', async (c) => {
    const input = c.req.param('input');
    if (!profiles.has(input)) return c.json({ error: 'Unknown input profile' }, 400);
    const owner = c.get('user').id;
    if (!(await getProfile(store, pool, owner, input)))
      return c.json({ error: 'Progress was reset. Refresh this profile before continuing.' }, 410);
    return store.account(owner, async (a) => {
      const row = await a.profile(input);
      if (!row)
        return c.json(
          { error: 'Progress was reset. Refresh this profile before continuing.' },
          410,
        );
      const history = await a.history(input, Number.MAX_SAFE_INTEGER);
      return c.json({
        epoch: a.epoch,
        state: row.state.toString('base64'),
        revision: row.revision,
        records: history.map((r) => r.record.toString('base64')),
        cursor: history.at(-1)?.more ? history.at(-1)!.seq : null,
      });
    });
  });
  app.get('/api/records/:input', async (c) => {
    const input = c.req.param('input');
    if (!profiles.has(input)) return c.json({ error: 'Unknown input profile' }, 400);
    const before = Number(c.req.query('before') || Number.MAX_SAFE_INTEGER);
    if (!Number.isSafeInteger(before) || before < 1)
      return c.json({ error: 'Invalid history cursor' }, 400);
    return store.account(c.get('user').id, async (a) => {
      if (c.req.query('epoch') !== a.epoch)
        throw new ServiceError(410, 'reset', 'Progress changed. Reload your profile.');
      const rows = await a.history(input, before);
      return c.json({
        epoch: a.epoch,
        records: rows.map((r) => r.record.toString('base64')),
        cursor: rows.at(-1)?.more ? rows.at(-1)!.seq : null,
      });
    });
  });
  app.post('/api/profile/:input', async (c) => {
    const input = c.req.param('input');
    if (!profiles.has(input)) return c.json({ error: 'Unknown input profile' }, 400);
    const body = await jsonBody(c.req);
    if (
      !validRevision(body.baseRevision) ||
      typeof body.epoch !== 'string' ||
      !body.epoch ||
      (body.action === 'bootstrap' &&
        (typeof body.known !== 'string' ||
          !body.known ||
          body.known.length > 128 ||
          (body.taught !== undefined && typeof body.taught !== 'boolean')))
    )
      throw new ServiceError(400, 'invalid_profile', 'Invalid profile request.');
    if (!['bootstrap', 'preferences', 'begin', 'end'].includes(body.action))
      return c.json({ error: 'Unknown profile action' }, 400);
    if (
      body.action === 'preferences' &&
      (!Number.isInteger(body.volume) ||
        body.volume < 0 ||
        body.volume > 100 ||
        !Number.isInteger(body.frequency) ||
        body.frequency < 300 ||
        body.frequency > 1000)
    )
      return c.json({ error: 'Choose volume from 0–100 and tone from 300–1000 Hz.' }, 400);
    const row = await getProfile(store, pool, c.get('user').id, input, body.epoch ?? null);
    if (!row)
      return c.json(
        {
          error: 'Progress was reset. Refresh this profile before continuing.',
        },
        410,
      );
    if (body.baseRevision !== row.revision)
      return c.json(
        {
          error: 'Another device updated this profile. Refresh before continuing.',
        },
        409,
      );
    // Use only the account's applied guided history, never request-supplied credit.
    // The revision and epoch are checked again before committing the checkpoint.
    const recent =
      body.action === 'begin'
        ? await store.account(row.owner, async (a) =>
            (await a.history(input, Number.MAX_SAFE_INTEGER)).slice(0, 16).map((r) => r.record),
          )
        : undefined;
    const result = await pool.run({
      state: row.state,
      recent,
      action: body.action,
      values: body,
    });
    return store.account(row.owner, async (a) => {
      if (body.epoch !== a.epoch)
        return c.json(
          { error: 'Progress was reset. Refresh this profile before continuing.' },
          410,
        );
      if (!(await a.update(input, result.state, row.revision)))
        return c.json(
          { error: 'Another device updated this profile. Refresh before continuing.' },
          409,
        );
      return c.json({
        state: Buffer.from(result.state).toString('base64'),
        revision: row.revision + 1,
      });
    });
  });
  app.post('/api/blocks', async (c) =>
    c.json(await submitBlock(store, pool, c.get('user').id, await jsonBody(c.req))),
  );
  app.get('/api/account/history', async (c) => {
    const { rows } = await store.db.query(
      'SELECT id,input,source,applied,created::float8 AS created,kind,attempt,final_accuracy,targets,decision,pace,interrupted,completed FROM dojo_blocks WHERE owner=$1 ORDER BY seq DESC LIMIT 100',
      [c.get('user').id],
    );
    return c.json({ records: rows });
  });
  app.get(
    '/api/account/export',
    async (c) =>
      new Response(new Uint8Array(await store.export(c.get('user').id)), {
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': 'attachment; filename="dih-dah-dojo.cwweb"',
          'Cache-Control': 'private, no-store',
        },
      }),
  );
  app.post('/api/account/import/preview', async (c) => {
    const owner = c.get('user').id;
    const { epoch, before } = await store.account(owner, async (a) => ({
      epoch: a.epoch,
      before: await baseline(a),
    }));
    const data = await validateAccount(new Uint8Array(await c.req.arrayBuffer()), pool);
    if (before !== (await store.account(owner, baseline)))
      return c.json({ error: 'Progress changed during preview. Choose the file again.' }, 409);
    return c.json({
      epoch,
      owner,
      baseline: before,
      digest: data.digest,
      profiles: data.profiles.size,
      blocks: data.blocks.length,
      language: data.language.size,
      legacy: data.legacy,
    });
  });
  app.post('/api/account/import', async (c) => {
    const owner = c.get('user').id,
      query = c.req.query();
    if (query.owner !== owner)
      throw new ServiceError(409, 'owner_changed', 'Preview the backup again.');
    if (query.confirmation !== 'RESTORE')
      return c.json({ error: 'Type RESTORE to replace progress.' }, 400);
    const unchanged = async (a: Account) =>
      query.epoch === a.epoch && query.baseline === (await baseline(a));
    if (!(await store.account(owner, unchanged)))
      return c.json({ error: 'Progress changed. Preview the backup again.' }, 409);
    const data = await validateAccount(new Uint8Array(await c.req.arrayBuffer()), pool);
    if (data.digest !== query.digest)
      return c.json({ error: 'The selected backup changed. Preview it again.' }, 400);
    return await store.account(owner, async (a) => {
      if (!(await unchanged(a)))
        return c.json({ error: 'Progress changed. Preview the backup again.' }, 409);
      await commitAccount(a, data);
      return c.json({ restored: true, epoch: a.epoch });
    });
  });
  app.post('/api/account/reset', async (c) => {
    const body = await jsonBody(c.req);
    if (body.confirmation !== 'DELETE')
      return c.json({ error: 'Type DELETE to reset progress.' }, 400);
    if (body.owner !== c.get('user').id)
      throw new ServiceError(
        409,
        'owner_changed',
        'The signed-in account changed. Reopen this page.',
      );
    await store.account(body.owner, async (a) => {
      if (body.epoch !== a.epoch)
        throw new ServiceError(409, 'reset', 'Progress changed. Refresh before resetting.');
      await a.reset();
    });
    return c.json({ ok: true });
  });
  app.post('/api/account/delete', async (c) => {
    const body = await jsonBody(c.req);
    if (body.confirmation !== 'DELETE')
      return c.json({ error: 'Type DELETE to delete this account.' }, 400);
    if (body.owner !== c.get('user').id)
      throw new ServiceError(
        409,
        'owner_changed',
        'The signed-in account changed. Reopen this page.',
      );
    return auth.api.deleteUser({
      headers: c.req.raw.headers,
      body: {},
      asResponse: true,
    });
  });
  app.onError((error, c) => {
    const code = 'code' in error ? String(error.code) : '';
    const failure =
      error instanceof BackupError
        ? new ServiceError(400, 'invalid_backup', error.message)
        : error instanceof ServiceError
          ? error
          : [
                '55P03',
                '57014',
                '40001',
                '40P01',
                'ECONNRESET',
                'ECONNREFUSED',
                'ETIMEDOUT',
              ].includes(code) || error.message.includes('timeout exceeded when trying to connect')
            ? unavailable('database_busy')
            : null;
    if (!failure || failure.status >= 500)
      console.error(
        JSON.stringify({
          event: 'api_failure',
          route: c.req.routePath,
          code: failure?.code ?? 'internal',
        }),
      );
    if (failure?.status === 503) c.header('Retry-After', '2');
    return c.json(
      {
        error: failure?.message ?? 'This request could not be completed.',
        code: failure?.code ?? 'internal',
        retryable: !failure || failure.status === 503,
      },
      failure?.status ?? 500,
    );
  });
  return { app, auth, providers };
}
