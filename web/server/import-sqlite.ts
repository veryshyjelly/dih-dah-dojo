// Offline only. The web process never opens a SQLite file.
import { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { getMigrations } from 'better-auth/db/migration';
import { Store, transaction } from './store';

const tables = [
  'user',
  'account',
  'session',
  'verification',
  'dojo_epochs',
  'dojo_profiles',
  'dojo_language',
  'dojo_blocks',
] as const;
function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
function identifier(name: string) {
  check(/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name), 'Unexpected column name');
  return `"${name}"`;
}
function convert(value: unknown, type: string) {
  if (value === null) return null;
  if (type === 'bytea') {
    check(value instanceof Uint8Array, 'Expected binary value');
    return Buffer.from(value);
  }
  if (type === 'boolean') {
    check(value === 1 || value === 0, 'Invalid boolean');
    return value === 1;
  }
  if (type === 'timestamp with time zone') {
    check(
      typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value),
      'Expected UTC ISO timestamp',
    );
    const date = new Date(value);
    check(date.toISOString() === value, 'Invalid date');
    return date;
  }
  if (type === 'bigint') {
    check(Number.isSafeInteger(value), 'Unsafe integer');
    return String(value);
  }
  if (type === 'integer') check(Number.isSafeInteger(value), 'Expected integer');
  if (type === 'double precision') check(Number.isFinite(value), 'Expected finite number');
  if (type === 'text') check(typeof value === 'string', 'Expected text');
  return value;
}

export async function importSnapshot(store: Store, file: string) {
  const source = new DatabaseSync(file, { readOnly: true, allowExtension: false });
  try {
    source.exec('PRAGMA trusted_schema=OFF; BEGIN');
    const integrity = source.prepare('PRAGMA integrity_check').all();
    check(
      integrity.length === 1 && integrity[0].integrity_check === 'ok',
      'Failed SQLite integrity check',
    );
    check(!source.prepare('PRAGMA foreign_key_check').get(), 'Broken SQLite references');
    const names = source
      .prepare(`SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'`)
      .all()
      .map((r) => r.name);
    check(
      names.length === tables.length && tables.every((t) => names.includes(t)),
      'Unexpected SQLite tables',
    );
    // Schema preparation may leave empty tables. Only a successful copy can set the startup marker.
    const existing = await store.db.query(
      'SELECT tablename FROM pg_tables WHERE schemaname=current_schema()',
    );
    check(
      existing.rows.every((r) => [...tables, 'dojo_cutover'].includes(r.tablename)),
      'Unexpected destination tables',
    );
    // Reject populated targets before even attempting schema changes. Check again
    // under exclusive locks to close the concurrent importer race.
    for (const { tablename } of existing.rows) {
      const existingRows = await store.db.query(`SELECT 1 FROM ${identifier(tablename)} LIMIT 1`);
      check(!existingRows.rowCount, 'Destination must be empty');
    }
    const { runMigrations } = await getMigrations({ database: store.db });
    await runMigrations();
    await store.migrate();
    return await transaction(store.db, async (client) => {
      const counts: Record<string, number> = {};
      await client.query(
        `LOCK TABLE ${[...tables, 'dojo_cutover'].map(identifier).join(',')} IN ACCESS EXCLUSIVE MODE NOWAIT`,
      );
      for (const table of [...tables, 'dojo_cutover']) {
        check(
          !(await client.query(`SELECT 1 FROM ${identifier(table)} LIMIT 1`)).rowCount,
          'Destination must be empty',
        );
      }
      for (const table of tables) {
        const name = identifier(table);
        const columns = (
          await client.query<{ column_name: string; data_type: string }>(
            `SELECT column_name,data_type FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=$1 ORDER BY ordinal_position`,
            [table],
          )
        ).rows;
        const input = source
          .prepare(`PRAGMA table_info(${name})`)
          .all()
          .map((c) => c.name);
        if (table === 'dojo_language') input.push('seq');
        check(
          input.length === columns.length && columns.every((c) => input.includes(c.column_name)),
          `Column mismatch in ${table}`,
        );
        const fields = columns.map((c) => identifier(c.column_name)).join(',');
        const params = columns.map((_, i) => `$${i + 1}`).join(',');
        const seq = table === 'dojo_language' ? 'rowid AS seq,' : '';
        let highest = 0;
        counts[table] = 0;
        for (const row of source.prepare(`SELECT ${seq}* FROM ${name}`).iterate()) {
          const values = columns.map((c) => convert(row[c.column_name], c.data_type));
          const result = await client.query({
            text: `INSERT INTO ${name} (${fields}) VALUES (${params}) RETURNING ${fields}`,
            values,
            rowMode: 'array',
          });
          check(
            result.rowCount === 1 && isDeepStrictEqual(result.rows[0], values),
            `Readback failed in ${table}`,
          );
          if ('seq' in row) highest = Math.max(highest, Number(row.seq));
          counts[table]++;
        }
        const observed = await client.query(`SELECT COUNT(*) AS n FROM ${name}`);
        check(Number(observed.rows[0].n) === counts[table], `Count mismatch in ${table}`);
        if (table === 'dojo_blocks' || table === 'dojo_language') {
          if (table === 'dojo_blocks')
            highest = Math.max(
              highest,
              Number(
                source.prepare("SELECT seq FROM sqlite_sequence WHERE name='dojo_blocks'").get()
                  ?.seq ?? 0,
              ),
            );
          check(Number.isSafeInteger(highest + 1), 'Invalid cursor');
          await client.query(`ALTER TABLE ${name} ALTER COLUMN seq RESTART WITH ${highest + 1}`);
        }
      }
      check(counts.user > 0, 'Empty source: check the snapshot');
      await client.query('INSERT INTO dojo_cutover(id) VALUES(1)');
      return counts;
    });
  } finally {
    source.close();
  }
}
