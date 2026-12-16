import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { MAX_BACKUP, MAX_FRAMES, MAX_BINARY, frameLimit } from '../src/backup-format';
import { ServiceError } from './errors';

// Run all reads on one repeatable-read snapshot. Never lock the account or fetch
// unbounded binary columns before checking the complete serialized size.
export async function exportSnapshot(db: PoolClient, owner: string) {
  const {
    rows: [size],
  } = await db.query(
    `
    SELECT count(*) AS frames, 40 + coalesce(sum(6 + len),0) AS bytes,
      bool_and(valid AND len BETWEEN 1 AND cap) AS valid FROM (
      SELECT octet_length(state) AS len, $2::int AS cap, octet_length(state)<=$4::int AS valid FROM dojo_profiles WHERE owner=$1
      UNION ALL SELECT octet_length(packet), $2, true FROM dojo_language WHERE owner=$1
      UNION ALL SELECT 15 + octet_length(id) + octet_length(packet) + octet_length(record), $3::int,
        octet_length(packet) BETWEEN 1 AND $4 AND octet_length(record) BETWEEN 1 AND $4 AND created BETWEEN 0 AND 9007199254740991 AND id ~ '^[a-zA-Z0-9-]{8,100}$'
        FROM dojo_blocks WHERE owner=$1
    ) AS sizes`,
    [owner, frameLimit(0), frameLimit(3), MAX_BINARY],
  );
  if (Number(size.frames) > MAX_FRAMES || Number(size.bytes) > MAX_BACKUP || size.valid === false)
    throw new ServiceError(
      413,
      'backup_limit',
      'This account exceeds the restorable backup limits. No file was created. Keep your account and contact support before resetting.',
    );
  const file = Buffer.alloc(Number(size.bytes));
  file.write('CWDOJOW2');
  let at = 40;
  function frame(type: number, input: string, length: number) {
    file[at++] = type;
    file[at++] = input === 'touch' ? 1 : 0;
    at = file.writeUInt32LE(length, at);
  }
  function append(bytes: Buffer) {
    file.set(bytes, at);
    at += bytes.length;
  }
  for (const row of (
    await db.query('SELECT packet FROM dojo_language WHERE owner=$1 ORDER BY seq', [owner])
  ).rows) {
    frame(2, 'keyboard', row.packet.length);
    append(row.packet);
  }
  for (const row of (
    await db.query('SELECT input,state FROM dojo_profiles WHERE owner=$1 ORDER BY input', [owner])
  ).rows) {
    frame(0, row.input, row.state.length);
    append(row.state);
  }
  for (const row of (
    await db.query(
      'SELECT id,input,packet,record,applied,created FROM dojo_blocks WHERE owner=$1 ORDER BY seq',
      [owner],
    )
  ).rows) {
    const id = Buffer.from(row.id);
    frame(3, row.input, 15 + id.length + row.packet.length + row.record.length);
    file[at++] = row.applied ? 1 : 0;
    at = file.writeDoubleLE(Number(row.created), at);
    at = file.writeUInt16LE(id.length, at);
    append(id);
    at = file.writeUInt32LE(row.packet.length, at);
    append(row.packet);
    append(row.record);
  }
  if (at !== file.length) throw new Error('Backup size mismatch');
  file.set(createHash('sha256').update(file.subarray(40)).digest(), 8);
  return file;
}
