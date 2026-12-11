import type pg from 'pg';
import { Vault } from './crypto.ts';
import type { Db } from './db.ts';

/** Every encrypted column, and the scope its key belongs to. The row id is bound to each value. */
export const ENCRYPTED: { table: string; column: string; scope: 'clinic' | 'users' }[] = [
  { table: 'patients', column: 'identity_enc', scope: 'clinic' },
  { table: 'visits', column: 'data_enc', scope: 'clinic' },
  { table: 'home_programs', column: 'program_enc', scope: 'clinic' },
  { table: 'home_logs', column: 'data_enc', scope: 'clinic' },
  { table: 'users', column: 'totp_enc', scope: 'users' },
  { table: 'users', column: 'totp_pending_enc', scope: 'users' },
];

const kindOf = (scope: string) => (scope === 'users' ? 'users' : 'clinic');
const fieldsOf = (scope: string) => ENCRYPTED.filter((e) => e.scope === kindOf(scope));
/** key version stored in a ciphertext, computed in SQL (0 = legacy v1) */
const versionSql = (col: string) =>
  `case when get_byte(${col}, 0) = 2 then (get_byte(${col},1)<<24)|(get_byte(${col},2)<<16)|(get_byte(${col},3)<<8)|get_byte(${col},4) else 0 end`;

/** Run fn in a transaction; for a clinic scope, bound to that clinic (row-level security). */
async function inScope<T>(db: Db, scope: string, fn: (c: pg.PoolClient, where: string, params: unknown[]) => Promise<T>): Promise<T> {
  const c = await db.connect();
  try {
    await c.query('begin');
    const clinic = kindOf(scope) === 'clinic';
    if (clinic) await c.query("select set_config('app.clinic_id', $1, true)", [scope]);
    const r = await fn(c, clinic ? 'clinic_id = $1' : 'true', clinic ? [scope] : []);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}

/**
 * Master key rotation: re-wrap every data key with the current master key.
 * Run with MASTER_KEY=<new> and MASTER_KEYS_OLD=<old>. Records are not touched.
 */
export async function rewrapAll(db: Db, vault: Vault): Promise<number> {
  const rows = (await db.query<{ scope: string; version: number; wrapped: Buffer; master_id: string }>('select scope, version, wrapped, master_id from data_keys')).rows;
  let n = 0;
  for (const r of rows) {
    if (r.master_id === vault.masterId) continue;
    const dek = vault.unwrap(r.scope, r.version, r.wrapped, r.master_id);
    await db.query('update data_keys set wrapped = $1, master_id = $2 where scope = $3 and version = $4 and master_id = $5', [
      vault.wrap(r.scope, r.version, dek),
      vault.masterId,
      r.scope,
      r.version,
      r.master_id,
    ]);
    n++;
  }
  return n;
}

/**
 * Data key rotation for one scope (a clinic id, or 'users'): add a new key version and
 * re-encrypt every value with it (legacy v1 values included). Older keys are kept, because
 * a running server may still hold them for up to five minutes; remove them with pruneKeys.
 * Each table is one transaction.
 */
export async function rotateDataKey(db: Db, vault: Vault, scope: string): Promise<{ version: number; reencrypted: number }> {
  const version = await vault.addKey(scope);
  let reencrypted = 0;
  for (const f of fieldsOf(scope)) {
    reencrypted += await inScope(db, scope, async (c, where, params) => {
      const rows = (await c.query<{ id: string; blob: Buffer }>(`select id, ${f.column} blob from ${f.table} where ${where} and ${f.column} is not null for update`, params)).rows;
      let n = 0;
      for (const r of rows) {
        if (Vault.keyVersion(r.blob) === version) continue;
        const value: unknown = JSON.parse(vault.openRaw(scope, r.id, r.blob).toString('utf8'));
        await c.query(`update ${f.table} set ${f.column} = $1 where id = $2`, [vault.seal(scope, r.id, value), r.id]);
        n++;
      }
      return n;
    });
  }
  return { version, reencrypted };
}

/** Count values per key version for one scope. */
async function usage(db: Db, scope: string): Promise<Map<number, number>> {
  const m = new Map<number, number>();
  for (const f of fieldsOf(scope)) {
    const rows = await inScope(db, scope, async (c, where, params) =>
      (await c.query<{ v: number; n: string }>(`select ${versionSql(f.column)} v, count(*) n from ${f.table} where ${where} and ${f.column} is not null group by 1`, params)).rows,
    );
    for (const r of rows) m.set(r.v, (m.get(r.v) ?? 0) + Number(r.n));
  }
  return m;
}

/**
 * Remove data keys that are older than the scope's current key and that no value uses.
 * Run it some minutes after a rotation (servers refresh their keys every five minutes).
 * A key still in use is kept and reported; rotate again to move those values.
 */
export async function pruneKeys(db: Db, scope: string): Promise<{ removed: number[]; inUse: number[] }> {
  const versions = (await db.query<{ version: number }>('select version from data_keys where scope = $1 order by version', [scope])).rows.map((r) => r.version);
  const current = Math.max(...versions);
  const used = await usage(db, scope);
  const removed: number[] = [];
  const inUse: number[] = [];
  for (const v of versions) {
    if (v === current) continue;
    if (used.get(v)) inUse.push(v);
    else {
      await db.query('delete from data_keys where scope = $1 and version = $2', [scope, v]);
      removed.push(v);
    }
  }
  return { removed, inUse };
}

/** Key versions, and how many values each encrypted column holds per key version. */
export async function keyStatus(db: Db) {
  const keys = (await db.query<{ scope: string; version: number; master_id: string; created_at: Date }>('select scope, version, master_id, created_at from data_keys order by scope, version')).rows;
  const clinics = (await db.query<{ id: string; name: string }>('select id, name from clinics order by name')).rows;
  const values: { scope: string; table: string; column: string; keyVersion: number; n: number }[] = [];
  for (const scope of ['users', ...clinics.map((c) => c.id)]) {
    for (const f of fieldsOf(scope)) {
      const rows = await inScope(db, scope, async (c, where, params) =>
        (await c.query<{ v: number; n: string }>(`select ${versionSql(f.column)} v, count(*) n from ${f.table} where ${where} and ${f.column} is not null group by 1`, params)).rows,
      );
      for (const r of rows) values.push({ scope, table: f.table, column: f.column, keyVersion: r.v, n: Number(r.n) });
    }
  }
  return { keys, clinics, values };
}
