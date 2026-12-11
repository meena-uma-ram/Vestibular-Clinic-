import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { loadConfig } from '../src/config.ts';
import { createPool, migrate, type Db } from '../src/db.ts';
import { buildApp } from '../src/app.ts';
import { Vault, pgKeyStore } from '../src/crypto.ts';
import { keyStatus, pruneKeys, rewrapAll, rotateDataKey } from '../src/keys.ts';
import { createBackup, pruneBackups, restoreBackup, verifyBackup } from '../src/backup.ts';

// App runs as a restricted role (row-level security enforced); key and backup tools run as the owner.
const base = process.env.TEST_DATABASE_URL_OPS ?? 'postgres://vcp@localhost:54329/vcp_test_ops';
const restoreUrl = process.env.TEST_DATABASE_URL_RESTORE ?? 'postgres://vcp@localhost:54329/vcp_test_restore';
const ROLE = 'vcp_app_test';
const appUrl = base.replace('://vcp@', `://${ROLE}@`);
const PW = 'correct horse battery';
const run = Date.now().toString(36);
const as = (cookie: string) => ({ headers: { cookie } });
const cookieOf = (r: { headers: Record<string, unknown> }) => String(r.headers['set-cookie']).split(';')[0]!;

let owner: Db;
let pool: Db;
let app: FastifyInstance;
const config = { ...loadConfig({ DATABASE_URL: appUrl }), allowSignup: true };

async function startApp(masterKey: Buffer, old: Buffer[] = []) {
  await app?.close();
  app = await buildApp({ config: { ...config, masterKey, oldMasterKeys: old }, db: pool });
}

beforeAll(async () => {
  owner = createPool(base);
  await owner.query('drop schema public cascade; create schema public;');
  await migrate(owner);
  await owner.query(`do $$ begin if not exists (select 1 from pg_roles where rolname = '${ROLE}') then create role ${ROLE} login nosuperuser nobypassrls; end if; end $$`);
  await owner.query(`grant usage on schema public to ${ROLE}; grant select, insert, update, delete on all tables in schema public to ${ROLE}; grant usage on all sequences in schema public to ${ROLE};`);
  pool = createPool(appUrl);
  await startApp(config.masterKey);
});
afterAll(async () => {
  await app?.close();
  await pool?.end();
  await owner?.end();
});

let cookie = '';
let clinicId = '';
let patientId = '';
let visitId = '';

async function seed() {
  const r = await app.inject({ method: 'POST', url: '/api/auth/register-clinic', payload: { clinicName: 'Ops Clinic', kind: 'clinical', name: 'Olu', email: `olu.${run}@example.test`, password: PW } });
  cookie = cookieOf(r);
  clinicId = r.json().clinicId;
  patientId = (await app.inject({ method: 'POST', url: '/api/patients', ...as(cookie), payload: { name: 'Export Person', dob: '1960-02-03', mrn: 'MRN-77' } })).json().id;
  visitId = (await app.inject({ method: 'POST', url: `/api/patients/${patientId}/visits`, ...as(cookie), payload: { date: '2026-11-20' } })).json().id;
  await app.inject({ method: 'PUT', url: `/api/visits/${visitId}`, ...as(cookie), payload: { data: { history: { course: 'chronic', feel: ['unsteady'] }, tests: { au: { vhit: { R: 'reduced', L: 'normal' } } } } } });
  await app.inject({ method: 'POST', url: `/api/patients/${patientId}/outcomes`, ...as(cookie), payload: { measure: 'DHI', takenOn: '2026-11-20', answers: Object.fromEntries(Array.from({ length: 25 }, (_, i) => [String(i + 1), "sometimes"])) } });
  const share = await app.inject({ method: 'POST', url: `/api/visits/${visitId}/home-program`, ...as(cookie), payload: {} });
  await app.inject({ method: 'POST', url: '/api/p/diary', headers: { authorization: `Bearer ${share.json().token}` }, payload: { dizziness: 2, falls: false, note: 'fine' } });
}

describe('export', () => {
  it('exports one patient with everything decrypted', async () => {
    await seed();
    const r = await app.inject({ method: 'GET', url: `/api/patients/${patientId}/export`, ...as(cookie) });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-disposition']).toMatch(/attachment; filename="patient-/);
    const x = r.json();
    expect(x).toMatchObject({ format: 'vestibular-clinic-export', version: 1, kind: 'patient', clinic: { name: 'Ops Clinic' } });
    expect(x.patient.identity).toMatchObject({ name: 'Export Person', mrn: 'MRN-77' });
    expect(x.patient.visits[0].findings.tests.au.vhit.R).toBe('reduced');
    expect(x.patient.outcomes.length).toBe(1);
    expect(x.patient.homePrograms.length).toBe(1);
    expect(x.patient.homeLogs[0].entry.note).toBe('fine');
    const audit = await owner.query("select 1 from audit_log where action = 'patient.export' and entity_id = $1", [patientId]);
    expect(audit.rowCount).toBe(1);
  });

  it('exports the whole clinic only with the password', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/clinic/export', ...as(cookie), payload: { password: 'wrong' } })).statusCode).toBe(401);
    const r = await app.inject({ method: 'POST', url: '/api/clinic/export', ...as(cookie), payload: { password: PW } });
    expect(r.statusCode).toBe(200);
    const x = r.json();
    expect(x.kind).toBe('clinic');
    expect(x.patients.length).toBe(1);
    expect(x.members[0].name).toBe('Olu');
    expect(x.auditLog.length).toBeGreaterThan(3);
  });
});

describe('key rotation', () => {
  it('starts on envelope keys (v2) for every record', async () => {
    const s = await keyStatus(owner);
    const mine = s.values.filter((v) => v.scope === clinicId);
    expect(mine.length).toBe(4);
    expect(mine.every((v) => v.keyVersion === 1)).toBe(true);
  });

  it('rotates a clinic data key, re-encrypting every value, and prunes the old key', async () => {
    const vault = new Vault(config.masterKey, [], pgKeyStore(owner));
    const r = await rotateDataKey(owner, vault, clinicId);
    expect(r.version).toBe(2);
    expect(r.reencrypted).toBe(4); // patient, visit, program, diary entry
    const s = await keyStatus(owner);
    expect(s.values.filter((v) => v.scope === clinicId).every((v) => v.keyVersion === 2)).toBe(true);
    expect((await pruneKeys(owner, clinicId)).removed).toEqual([1]);
    // the running server refreshes its keys and still reads everything
    await startApp(config.masterKey);
    const x = (await app.inject({ method: 'GET', url: `/api/patients/${patientId}/export`, ...as(cookie) })).json();
    expect(x.patient.identity.name).toBe('Export Person');
    expect(x.patient.homeLogs[0].entry.note).toBe('fine');
  });

  it('keeps a key that a value still uses', async () => {
    const vault = new Vault(config.masterKey, [], pgKeyStore(owner));
    await vault.addKey(clinicId); // v3 exists, but nothing re-encrypted yet
    expect(await pruneKeys(owner, clinicId)).toEqual({ removed: [], inUse: [2] });
  });

  it('rotates the master key by re-wrapping data keys only', async () => {
    const newMaster = randomBytes(32);
    const before = (await owner.query('select identity_enc from patients where id = $1', [patientId])).rows[0].identity_enc as Buffer;
    const n = await rewrapAll(owner, new Vault(newMaster, [config.masterKey], pgKeyStore(owner)));
    expect(n).toBeGreaterThanOrEqual(3); // users + clinic keys
    const after = (await owner.query('select identity_enc from patients where id = $1', [patientId])).rows[0].identity_enc as Buffer;
    expect(after.equals(before)).toBe(true);
    // a server with only the new master key reads everything; one with only the old fails
    await startApp(newMaster);
    expect((await app.inject({ method: 'GET', url: `/api/patients/${patientId}`, ...as(cookie) })).json().identity.name).toBe('Export Person');
    await expect(startApp(config.masterKey)).rejects.toThrow(/not configured/);
    await startApp(newMaster);
    config.masterKey = newMaster;
  });

  it('converts legacy v1 values on rotation', async () => {
    const legacy = new Vault(config.masterKey); // no key store: legacy v1 sealing
    const blob = legacy.seal(clinicId, patientId, { name: 'Legacy Person' });
    expect(blob[0]).toBe(1);
    await owner.query('update patients set identity_enc = $1 where id = $2', [blob, patientId]);
    // still readable before rotation
    expect((await app.inject({ method: 'GET', url: `/api/patients/${patientId}`, ...as(cookie) })).json().identity.name).toBe('Legacy Person');
    await rotateDataKey(owner, new Vault(config.masterKey, [], pgKeyStore(owner)), clinicId);
    const now = (await owner.query('select identity_enc from patients where id = $1', [patientId])).rows[0].identity_enc as Buffer;
    expect(now[0]).toBe(2);
  });
});

describe('backups', () => {
  let dir = '';
  let file = '';
  const key = randomBytes(32);

  it('creates an encrypted backup that verifies', async () => {
    dir = await mkdtemp(join(tmpdir(), 'vcp-backup-'));
    const b = await createBackup(base, key, dir);
    file = b.file;
    const raw = await readFile(file);
    expect(raw.subarray(0, 8).toString()).toBe('VCPBAK1\n');
    expect(raw.includes(Buffer.from('Ops Clinic'))).toBe(false); // metadata is encrypted too
    const v = await verifyBackup(file, key);
    expect(v.tables).toEqual(expect.arrayContaining(['patients', 'visits', 'data_keys', 'audit_log']));
  }, 60_000);

  it('rejects a wrong key and a tampered file', async () => {
    await expect(verifyBackup(file, randomBytes(32))).rejects.toThrow();
    const raw = await readFile(file);
    raw[200] = raw[200]! ^ 1;
    const bad = join(dir, 'tampered.bin');
    await writeFile(bad, raw);
    await expect(verifyBackup(bad, key)).rejects.toThrow();
  }, 60_000);

  it('restores into an empty database with patient data still readable', async () => {
    const r = createPool(restoreUrl);
    await r.query('drop schema public cascade; create schema public;');
    await r.end();
    await restoreBackup(file, key, restoreUrl);
    const rp = createPool(restoreUrl);
    try {
      const n = (await rp.query('select count(*)::int n from patients')).rows[0].n;
      expect(n).toBe(1);
      const vault = new Vault(config.masterKey, [], pgKeyStore(rp));
      await vault.ensure(clinicId);
      const row = (await rp.query('select id, identity_enc from patients')).rows[0];
      expect(vault.open<{ name: string }>(clinicId, row.id, row.identity_enc).name).toBeTruthy();
    } finally {
      await rp.end();
    }
  }, 60_000);

  it('prunes old backups but keeps the newest ones', async () => {
    expect(await pruneBackups(dir, 0, 1)).toEqual([]); // the newest is always kept
    const removed = await pruneBackups(dir, 0, 0);
    expect(removed).toHaveLength(1);
    expect(await pruneBackups(dir, 0, 0)).toEqual([]);
  });
});

describe('erasure, retention and closing a clinic', () => {
  it('lists patients past the retention period and erases them with the password', async () => {
    const old = (await app.inject({ method: 'POST', url: '/api/patients', ...as(cookie), payload: { name: 'Old Record' } })).json().id;
    await owner.query("update patients set updated_at = now() - interval '12 years' where id = $1", [old]);
    const r = (await app.inject({ method: 'GET', url: '/api/clinic/retention', ...as(cookie) })).json();
    expect(r.years).toBe(8);
    expect(r.due.map((p: { name: string }) => p.name)).toEqual(['Old Record']);
    expect((await app.inject({ method: 'PUT', url: '/api/clinic/retention', ...as(cookie), payload: { years: 15 } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/clinic/retention', ...as(cookie) })).json().due).toEqual([]);
    expect((await app.inject({ method: 'POST', url: '/api/patients/erase', ...as(cookie), payload: { ids: [old], password: 'nope' } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/patients/erase', ...as(cookie), payload: { ids: [old], password: PW } })).json()).toEqual({ erased: 1 });
    expect((await app.inject({ method: 'GET', url: `/api/patients/${old}`, ...as(cookie) })).statusCode).toBe(404);
  });

  it('closes a clinic: all its records, keys and sessions go', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/clinic/close', ...as(cookie), payload: { password: PW, confirm: 'Wrong name' } })).statusCode).toBe(400);
    const r = await app.inject({ method: 'POST', url: '/api/clinic/close', ...as(cookie), payload: { password: PW, confirm: 'Ops Clinic' } });
    expect(r.statusCode).toBe(200);
    for (const t of ['patients', 'visits', 'outcomes', 'home_programs', 'home_logs']) {
      expect((await owner.query(`select count(*)::int n from ${t} where clinic_id = $1`, [clinicId])).rows[0].n).toBe(0);
    }
    expect((await owner.query('select count(*)::int n from data_keys where scope = $1', [clinicId])).rows[0].n).toBe(0);
    expect((await app.inject({ method: 'GET', url: '/api/me', ...as(cookie) })).statusCode).toBe(401);
    expect((await owner.query("select 1 from audit_log where action = 'clinic.close' and entity_id = $1", [clinicId])).rowCount).toBe(1);
  });
});
