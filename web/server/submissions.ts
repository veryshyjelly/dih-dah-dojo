import type { Store, Account, ProfileRow } from './store';
import type { EnginePool } from './engine-pool';
import { ServiceError } from './errors';
import { MAX_BINARY } from '../src/backup-format';

export const profiles = new Set(['keyboard', 'touch']);
export function validRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}
export function packetBytes(value: unknown, limit = MAX_BINARY) {
  if (
    typeof value !== 'string' ||
    !value ||
    value.length > Math.ceil(limit / 3) * 4 ||
    value.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(value)
  )
    throw new ServiceError(400, 'invalid_packet', 'Invalid packet encoding.');
  const packet = Buffer.from(value, 'base64');
  if (packet.length > limit) throw new ServiceError(413, 'packet_limit', 'Packet is too large.');
  return packet;
}
export async function getProfile(
  store: Store,
  pool: Pick<EnginePool, 'run'>,
  owner: string,
  input: string,
  expected?: string,
) {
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

export async function submitBlock(
  store: Store,
  pool: Pick<EnginePool, 'run'>,
  owner: string,
  body: Record<string, unknown>,
) {
  const { profile, id, baseRevision, epoch } = body;
  if (
    typeof profile !== 'string' ||
    !profiles.has(profile) ||
    typeof id !== 'string' ||
    !/^[a-zA-Z0-9-]{8,100}$/.test(id) ||
    !validRevision(baseRevision) ||
    typeof epoch !== 'string' ||
    !epoch
  )
    throw new ServiceError(400, 'invalid_block', 'Invalid block envelope.');
  const packet = packetBytes(body.packet);
  const response = (row: ProfileRow, duplicate: boolean, applied: boolean) => ({
    state: row.state.toString('base64'),
    revision: row.revision,
    duplicate,
    conflict: !applied,
  });
  const lookup = async (a: Account) => {
    if (a.epoch !== epoch)
      throw new ServiceError(
        410,
        'reset',
        'Progress was reset. Older results cannot restore deleted history.',
      );
    const stored = await a.block(id);
    if (!stored) return null;
    if (stored.input !== profile || !stored.packet.equals(packet))
      throw new ServiceError(409, 'block_mismatch', 'This block ID belongs to different practice.');
    return response((await a.profile(profile))!, true, stored.applied === 1);
  };
  const duplicate = await store.account(owner, lookup);
  if (duplicate) return duplicate;
  const row = await getProfile(store, pool, owner, profile, epoch);
  if (!row) throw new ServiceError(410, 'reset', 'Progress was reset.');
  let apply = baseRevision === row.revision,
    state = row.state;
  // At most one re-evaluation: a competing revision turns this into extra practice.
  for (;;) {
    const result = await pool.run({ state, packet, apply });
    const saved = await store.account(owner, async (a) => {
      const existing = await lookup(a);
      if (existing) return existing;
      const current = (await a.profile(profile))!;
      if (apply && current.revision !== baseRevision) {
        state = current.state;
        return null;
      }
      const summary = result.summary!;
      await a.addBlock({
        id,
        input: profile,
        applied: apply,
        record: result.record!,
        packet,
        created: Date.now(),
        summary,
      });
      if (
        apply &&
        summary.source === 'guided' &&
        !(await a.update(profile, result.state, current.revision))
      )
        throw new Error('Profile changed during final commit');
      return { ...response((await a.profile(profile))!, false, apply), summary };
    });
    if (saved) return saved;
    apply = false;
  }
}
