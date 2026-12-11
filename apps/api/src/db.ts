import pg from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export type Db = pg.Pool;

export function createPool(url: string): Db {
  return new pg.Pool({ connectionString: url, max: 10 });
}

const MIGRATIONS = fileURLToPath(new URL('../migrations', import.meta.url));

export async function migrate(db: Db): Promise<string[]> {
  await db.query('create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())');
  const done = new Set((await db.query<{ name: string }>('select name from schema_migrations')).rows.map((r) => r.name));
  const files = (await readdir(MIGRATIONS)).filter((f) => f.endsWith('.sql')).sort();
  const applied: string[] = [];
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = await readFile(join(MIGRATIONS, f), 'utf8');
    const c = await db.connect();
    try {
      await c.query('begin');
      await c.query(sql);
      await c.query('insert into schema_migrations(name) values ($1)', [f]);
      await c.query('commit');
      applied.push(f);
    } catch (e) {
      await c.query('rollback');
      throw e;
    } finally {
      c.release();
    }
  }
  return applied;
}

// ---------------------------------------------------------------- per-request clinic scope
// Each request runs inside a scope. Once the request is authenticated for a clinic, its
// queries go through one pooled connection on which app.clinic_id is set, so the database's
// row-level security policies only return that clinic's rows (see migrations/004_security.sql).
export interface Scope {
  clinicId?: string;
  client?: Promise<pg.PoolClient>;
}
const scopes = new AsyncLocalStorage<Scope>();

export const newScope = (): Scope => ({});
/** Run fn (and everything it awaits) inside the given request scope. */
export const runInScope = (s: Scope, fn: () => void) => scopes.run(s, fn);

/** Bind the current request scope to a clinic. Must happen before any clinic-data query. */
export function setScopeClinic(clinicId: string) {
  const s = scopes.getStore();
  if (!s) return;
  if (s.client && s.clinicId !== clinicId) throw new Error('request scope already bound to another clinic');
  s.clinicId = clinicId;
}

/** Release the scope's connection, clearing its clinic setting first. Safe to call twice. */
export async function endScope(s: Scope | undefined) {
  if (!s?.client) return;
  const p = s.client;
  s.client = undefined;
  const c = await p.catch(() => undefined);
  if (!c) return;
  try {
    await c.query("select set_config('app.clinic_id', '', false)");
    c.release();
  } catch (e) {
    c.release(e as Error);
  }
}

type AnyQuery = (t: unknown, p?: unknown) => Promise<unknown>;
/** A pool whose query() uses the current request's clinic-scoped connection when there is one. */
export function scopedPool(pool: Db): Db {
  const scopedQuery = (text: unknown, params?: unknown) => {
    const s = scopes.getStore();
    if (!s?.clinicId) return (pool.query as AnyQuery).call(pool, text, params);
    if (!s.client) {
      const clinicId = s.clinicId;
      s.client = pool.connect().then(async (c) => {
        try {
          await c.query("select set_config('app.clinic_id', $1, false)", [clinicId]);
          return c;
        } catch (e) {
          c.release(e as Error);
          throw e;
        }
      });
    }
    return s.client.then((c) => (c.query as AnyQuery).call(c, text, params));
  };
  return new Proxy(pool, {
    get(target, key) {
      if (key === 'query') return scopedQuery;
      const v = Reflect.get(target, key);
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}
