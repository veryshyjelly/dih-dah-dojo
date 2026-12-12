import { parseBackup } from '../src/backup-format';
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
const MAX_BINARY = 8 * 1024 * 1024;
const profiles = new Set(['keyboard', 'touch']);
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
  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();
  await store.migrate();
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
    await next();
  });
  app.use('/api/*', (c, next) =>
    bodyLimit({
      maxSize:
        c.req.path.startsWith('/api/account/import') || c.req.path === '/api/language/import'
          ? 32 * 1024 * 1024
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
  app.get('/health', async (c) => {
    await store.db.query('SELECT 1');
    return c.json({ ok: true, service: 'dojo-api', providers });
  });
  app.get('/api/session', async (c) =>
    c.json({ user: await identity(c.req.raw.headers), providers }),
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
    if (c.req.query('owner') !== undefined && c.req.query('owner') !== owner)
      return c.json({ error: 'The signed-in account changed. Reopen this page.' }, 409);
    const after = Number(c.req.query('after') || 0);
    if (!Number.isSafeInteger(after) || after < 0) return c.json({ error: 'Invalid cursor' }, 400);
    return store.account(owner, async (a) => {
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
    if (c.req.query('owner') !== undefined && c.req.query('owner') !== owner)
      return c.json({ error: 'The signed-in account changed. Reopen this page.' }, 409);
    const unchanged = async (a: Account) =>
      epoch === a.epoch && Number.isSafeInteger(cursor) && cursor === (await a.lastActivity());
    if (!(await store.account(owner, unchanged)))
      return c.json({ error: 'Account activity changed. Preview the backup again.' }, 409);
    try {
      const parsed = await parseBackup(new Uint8Array(await c.req.arrayBuffer()));
      if (parsed.kind !== 'language') throw new Error('Choose a browser activity backup.');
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
            throw new Error('Conflicting activity ID. Nothing was imported.');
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
              throw new Error('Conflicting activity ID. Nothing was imported.');
            duplicates++;
          } else {
            await a.addActivity(id, packet, created++);
            imported++;
          }
        }
        return c.json({ imported, duplicates });
      });
    } catch (error) {
      return c.json(
        { error: error instanceof Error && !('code' in error) ? error.message : 'Invalid backup' },
        400,
      );
    }
  });
  app.post('/api/language', async (c) => {
    const owner = c.get('user').id,
      body = await c.req.json();
    if (body.owner !== undefined && body.owner !== owner)
      return c.json({ error: 'The signed-in account changed. Reopen this page.' }, 409);
    if (body.epoch !== (await store.epoch(owner)))
      return c.json({ error: 'Activity was reset. Refresh before continuing.' }, 410);
    if (typeof body.packet !== 'string' || body.packet.length > 90000)
      return c.json({ error: 'Invalid activity' }, 400);
    const packet = Buffer.from(body.packet, 'base64');
    let result;
    try {
      result = await pool.run({ state: new Uint8Array(), action: 'language', packet });
    } catch {
      return c.json({ error: 'Invalid activity or content version' }, 400);
    }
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

  async function getProfile(owner: string, input: string, expected?: string) {
    const initial = await store.account(owner, async (a) => ({
      epoch: a.epoch,
      row: await a.profile(input),
    }));
    if (expected !== undefined && initial.epoch !== expected) return undefined;
    if (initial.row) return initial.row;
    const result = await pool.run({ state: new Uint8Array(), action: 'initialize' });
    return store.account(owner, async (a) =>
      a.epoch === initial.epoch ? a.initialize(input, result.state) : undefined,
    );
  }
  app.get('/api/profile/:input', async (c) => {
    const input = c.req.param('input');
    if (!profiles.has(input)) return c.json({ error: 'Unknown input profile' }, 400);
    const owner = c.get('user').id;
    if (!(await getProfile(owner, input)))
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
        cursor: history.length === 100 ? history.at(-1)!.seq : null,
      });
    });
  });
  app.get('/api/records/:input', async (c) => {
    const input = c.req.param('input');
    if (!profiles.has(input)) return c.json({ error: 'Unknown input profile' }, 400);
    const before = Number(c.req.query('before') || Number.MAX_SAFE_INTEGER);
    if (!Number.isSafeInteger(before) || before < 1)
      return c.json({ error: 'Invalid history cursor' }, 400);
    const rows = await store.history(c.get('user').id, input, before);
    return c.json({
      records: rows.map((r) => r.record.toString('base64')),
      cursor: rows.length === 100 ? rows.at(-1)!.seq : null,
    });
  });
  app.post('/api/profile/:input', async (c) => {
    const input = c.req.param('input');
    if (!profiles.has(input)) return c.json({ error: 'Unknown input profile' }, 400);
    const body = await c.req.json();
    const row = await getProfile(c.get('user').id, input, body.epoch ?? null);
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
    const result = await pool.run({
      state: row.state,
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
  app.post('/api/blocks', async (c) => {
    const body = await c.req.json();
    if (
      !profiles.has(body.profile) ||
      typeof body.id !== 'string' ||
      !/^[a-zA-Z0-9-]{8,100}$/.test(body.id) ||
      typeof body.packet !== 'string' ||
      body.packet.length > Math.ceil((MAX_BINARY * 4) / 3) + 4 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(body.packet)
    )
      return c.json({ error: 'Invalid block envelope' }, 400);
    const owner = c.get('user').id;
    const resetResponse = () =>
      c.json(
        {
          error:
            'Progress was reset on another device. This older result cannot restore deleted history.',
        },
        410,
      );
    const row = await getProfile(owner, body.profile, body.epoch ?? null);
    if (!row) return resetResponse();
    const duplicate = await store.account(owner, async (a) => {
      if (body.epoch !== a.epoch) return resetResponse();
      if (!(await a.hasBlock(body.id))) return null;
      const current = (await a.profile(body.profile))!;
      return c.json({
        state: current.state.toString('base64'),
        revision: current.revision,
        duplicate: true,
        conflict: false,
      });
    });
    if (duplicate) return duplicate;
    const packet = Buffer.from(body.packet, 'base64');
    if (packet.length > MAX_BINARY) return c.json({ error: 'Block is too large' }, 413);
    // If a competing save wins, re-evaluate once outside the transaction as a retained conflict.
    let apply = body.baseRevision === row.revision,
      state = row.state;
    for (;;) {
      const result = await pool.run({ state, packet, apply });
      const response = await store.account(owner, async (a) => {
        if (body.epoch !== a.epoch) return resetResponse();
        const current = (await a.profile(body.profile))!;
        const existing = await a.hasBlock(body.id);
        if (!existing && apply && current.revision !== row.revision) {
          state = current.state;
          return null;
        }
        const summary = result.summary!;
        if (!existing) {
          await a.addBlock({
            id: body.id,
            input: body.profile,
            applied: apply,
            record: result.record!,
            packet,
            created: Date.now(),
            summary,
          });
          if (
            apply &&
            summary.source === 'guided' &&
            !(await a.update(body.profile, result.state, current.revision))
          )
            throw new Error('Profile changed during final commit');
        }
        const saved = (await a.profile(body.profile))!;
        return c.json({
          state: saved.state.toString('base64'),
          revision: saved.revision,
          summary,
          conflict: !existing && !apply,
          duplicate: existing,
        });
      });
      if (response) return response;
      apply = false;
    }
  });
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
    try {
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
        baseline: before,
        digest: data.digest,
        profiles: data.profiles.size,
        blocks: data.blocks.length,
        language: data.language.size,
        legacy: data.legacy,
      });
    } catch (error) {
      return c.json(
        { error: error instanceof Error && !('code' in error) ? error.message : 'Invalid backup' },
        400,
      );
    }
  });
  app.post('/api/account/import', async (c) => {
    const owner = c.get('user').id,
      query = c.req.query();
    if (query.confirmation !== 'RESTORE')
      return c.json({ error: 'Type RESTORE to replace progress.' }, 400);
    const unchanged = async (a: Account) =>
      query.epoch === a.epoch && query.baseline === (await baseline(a));
    if (!(await store.account(owner, unchanged)))
      return c.json({ error: 'Progress changed. Preview the backup again.' }, 409);
    try {
      const data = await validateAccount(new Uint8Array(await c.req.arrayBuffer()), pool);
      if (data.digest !== query.digest)
        return c.json({ error: 'The selected backup changed. Preview it again.' }, 400);
      return await store.account(owner, async (a) => {
        if (!(await unchanged(a)))
          return c.json({ error: 'Progress changed. Preview the backup again.' }, 409);
        await commitAccount(a, data);
        return c.json({ restored: true, epoch: a.epoch });
      });
    } catch (error) {
      return c.json(
        { error: error instanceof Error && !('code' in error) ? error.message : 'Invalid backup' },
        400,
      );
    }
  });
  app.post('/api/account/reset', async (c) => {
    const body = await c.req.json();
    if (body.confirmation !== 'DELETE')
      return c.json({ error: 'Type DELETE to reset progress.' }, 400);
    await store.reset(c.get('user').id);
    return c.json({ ok: true });
  });
  app.post('/api/account/delete', async (c) => {
    const body = await c.req.json();
    if (body.confirmation !== 'DELETE')
      return c.json({ error: 'Type DELETE to delete this account.' }, 400);
    return auth.api.deleteUser({
      headers: c.req.raw.headers,
      body: {},
      asResponse: true,
    });
  });
  app.onError((error, c) => {
    console.error(
      'API request failed:',
      error.message.replace(/(?:token|secret|password)=\S+/gi, '[redacted]'),
    );
    return c.json(
      {
        error: error.message.startsWith('Error:')
          ? error.message.slice(6)
          : 'This request could not be completed. Your local block is retained.',
      },
      500,
    );
  });
  return { app, auth, providers };
}
