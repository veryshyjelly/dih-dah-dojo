import { createHash } from 'node:crypto';
import { BackupError, parseBackup, richBlock, digest } from '../src/backup-format';
import type { EnginePool, Evaluation } from './engine-pool';
import type { Account } from './store';
export async function baseline(account: Account) {
  const hash = createHash('sha256').update(account.epoch);
  const profiles = await account.db.query(
    'SELECT input,revision,state FROM dojo_profiles WHERE owner=$1 ORDER BY input',
    [account.owner],
  );
  for (const p of profiles.rows) hash.update(p.input).update(String(p.revision)).update(p.state);
  for (const table of ['dojo_blocks', 'dojo_language']) {
    const {
      rows: [value],
    } = await account.db.query(
      `SELECT COUNT(*)::float8 AS n,COALESCE(MAX(seq),0)::float8 AS last FROM ${table} WHERE owner=$1`,
      [account.owner],
    );
    hash.update(JSON.stringify(value));
  }
  return hash.digest('hex');
}
export async function validateAccount(bytes: Uint8Array, pool: Pick<EnginePool, 'run'>) {
  const parsed = await parseBackup(bytes);
  if (parsed.kind !== 'account')
    throw new BackupError('Choose an account .cwweb backup for full restoration.');
  const profiles = new Map<string, Uint8Array>(),
    language = new Map<string, Uint8Array>(),
    blocks: {
      id: string;
      input: string;
      created: number;
      applied: boolean;
      packet: Uint8Array;
      record: Uint8Array;
      summary: Record<string, unknown>;
    }[] = [];
  const ids = new Set<string>();
  for (const frame of parsed.frames) {
    if (frame.type === 0) {
      if (profiles.has(frame.input)) throw new BackupError('Duplicate input profile in backup.');
      const v = await pool.run({ state: frame.bytes, action: 'restore-state' });
      profiles.set(frame.input, v.state);
    } else if (frame.type === 2) {
      const v = await pool.run({
        state: new Uint8Array(),
        packet: frame.bytes,
        action: 'language',
      });
      const id = String((v.summary!.activity as { id: string }).id);
      if (language.has(id) && Buffer.compare(language.get(id)!, frame.bytes) !== 0)
        throw new BackupError('Conflicting language IDs in backup.');
      language.set(id, frame.bytes);
    } else {
      const rich = frame.type === 3 ? richBlock(frame.bytes) : null,
        packet = rich?.packet || frame.bytes;
      const decoded = await pool.run({ state: new Uint8Array(), packet, apply: false });
      let v: Evaluation = rich
        ? decoded
        : await pool.run({
            state: new Uint8Array(),
            packet: decoded.record!,
            action: 'restore-record',
            values: { legacy: true },
          });
      if (rich) {
        v = await pool.run({
          state: new Uint8Array(),
          packet: rich.record,
          action: 'restore-record',
        });
        for (const key of ['attempt', 'finalAccuracy', 'targets', 'kind', 'content', 'utc'])
          if (v.summary![key] !== decoded.summary![key])
            throw new BackupError('Saved block and packet disagree.');
      }
      const id = rich?.id || 'legacy-' + (await digest(packet));
      if (ids.has(id)) throw new BackupError('Duplicate block ID in backup.');
      ids.add(id);
      const summary: Record<string, unknown> = { ...v.summary, source: decoded.summary!.source };

      blocks.push({
        id,
        input: frame.input,
        created: rich?.created ?? Number(decoded.summary!.utc ?? 0),
        applied: rich?.applied || false,
        packet,
        record: v.record!,
        summary,
      });
    }
  }
  for (const b of blocks)
    if (!profiles.has(b.input))
      throw new BackupError('Accepted history has no saved input profile.');
  return { profiles, language, blocks, legacy: parsed.legacy, digest: parsed.digest };
}
export type ValidatedAccount = Awaited<ReturnType<typeof validateAccount>>;
export async function commitAccount(account: Account, data: ValidatedAccount) {
  await account.reset();
  for (const [input, state] of data.profiles) await account.initialize(input, state);
  let order = Date.now();
  for (const [id, packet] of data.language) await account.addActivity(id, packet, order++);
  for (const block of data.blocks) await account.addBlock(block);
}
