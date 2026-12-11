import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { loadConfig } from '../src/config.ts';
import { createPool, migrate, type Db } from '../src/db.ts';
import { buildApp } from '../src/app.ts';
import { totpAt, base32 } from '../src/crypto.ts';

// The app runs as an ordinary role (not a superuser, no BYPASSRLS), as it should in
// production, so the row-level security policies are really enforced here.
const base = process.env.TEST_DATABASE_URL_SEC ?? 'postgres://vcp@localhost:54329/vcp_test_sec';
const ROLE = 'vcp_app_test';
const appUrl = base.replace('://vcp@', `://${ROLE}@`);
let owner: Db;
let pool: Db;
let app: FastifyInstance;
const run = Date.now().toString(36);
const email = (w: string) => `${w}.${run}@example.test`;
const PW = 'correct horse battery';
const as = (cookie: string) => ({ headers: { cookie } });
const cookieOf = (r: { headers: Record<string, unknown> }) => String(r.headers['set-cookie']).split(';')[0]!;
const step = () => Math.floor(Date.now() / 30_000);

beforeAll(async () => {
  owner = createPool(base);
  await owner.query('drop schema public cascade; create schema public;');
  await migrate(owner);
  await owner.query(`do $$ begin if not exists (select 1 from pg_roles where rolname = '${ROLE}') then create role ${ROLE} login nosuperuser nobypassrls; end if; end $$`);
  await owner.query(`grant usage on schema public to ${ROLE}; grant select, insert, update, delete on all tables in schema public to ${ROLE}; grant usage on all sequences in schema public to ${ROLE};`);
  pool = createPool(appUrl);
  app = await buildApp({ config: { ...loadConfig({ DATABASE_URL: appUrl }), allowSignup: true }, db: pool });
});
afterAll(async () => {
  await app?.close();
  await pool?.end();
  await owner?.end();
});

async function signup(who: string) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/register-clinic', payload: { clinicName: `Clinic ${who}`, kind: 'clinical', name: who, email: email(who), password: PW } });
  expect(r.statusCode).toBe(201);
  return { cookie: cookieOf(r), clinicId: r.json().clinicId as string };
}

describe('row-level security', () => {
  let a: { cookie: string; clinicId: string };
  let b: { cookie: string; clinicId: string };
  let pa = '';

  it('works normally for a signed-in clinic', async () => {
    a = await signup('ana');
    b = await signup('ben');
    pa = (await app.inject({ method: 'POST', url: '/api/patients', ...as(a.cookie), payload: { name: 'Patient of A' } })).json().id;
    await app.inject({ method: 'POST', url: '/api/patients', ...as(b.cookie), payload: { name: 'Patient of B' } });
    const v = await app.inject({ method: 'POST', url: `/api/patients/${pa}/visits`, ...as(a.cookie), payload: { date: '2026-12-01' } });
    expect(v.statusCode).toBe(201);
    const list = (await app.inject({ method: 'GET', url: '/api/patients', ...as(a.cookie) })).json();
    expect(list.map((p: { identity: { name: string } }) => p.identity.name)).toEqual(['Patient of A']);
  });

  it('returns no clinical rows to a connection with no clinic set', async () => {
    const r = await pool.query('select count(*)::int n from patients');
    expect(r.rows[0].n).toBe(0);
    const v = await pool.query('select count(*)::int n from visits');
    expect(v.rows[0].n).toBe(0);
  });

  it('only returns the bound clinic, even without a clinic filter in the query', async () => {
    const c = await pool.connect();
    try {
      await c.query("select set_config('app.clinic_id', $1, false)", [b.clinicId]);
      const r = await c.query<{ clinic_id: string }>('select clinic_id from patients');
      expect(r.rows.length).toBe(1);
      expect(r.rows[0]!.clinic_id).toBe(b.clinicId);
      await expect(c.query("insert into patients(clinic_id, identity_enc) values ($1, '\\x00')", [a.clinicId])).rejects.toThrow(/row-level security/);
    } finally {
      await c.query("select set_config('app.clinic_id', '', false)");
      c.release();
    }
  });

  it('does not leak the clinic setting between requests on reused connections', async () => {
    for (let i = 0; i < 15; i++) {
      const who = i % 2 ? a : b;
      const r = (await app.inject({ method: 'GET', url: '/api/patients', ...as(who.cookie) })).json();
      expect(r.length).toBe(1);
      expect(r[0].identity.name).toBe(who === a ? 'Patient of A' : 'Patient of B');
    }
    const r = await pool.query('select count(*)::int n from patients');
    expect(r.rows[0].n).toBe(0);
  });
});

describe('row-level security: patient app, outcomes and teaching cases', () => {
  it('runs the home program and outcome flows under row-level security', async () => {
    const k = await signup('kim');
    const pid = (await app.inject({ method: 'POST', url: '/api/patients', ...as(k.cookie), payload: { name: 'Home RLS' } })).json().id;
    const vid = (await app.inject({ method: 'POST', url: `/api/patients/${pid}/visits`, ...as(k.cookie), payload: { date: '2026-12-01' } })).json().id;
    await app.inject({ method: 'PUT', url: `/api/visits/${vid}`, ...as(k.cookie), payload: { data: { history: { course: 'chronic', feel: ['unsteady'] }, tests: { au: { vhit: { R: 'reduced', L: 'normal' } } } } } });
    const share = await app.inject({ method: 'POST', url: `/api/visits/${vid}/home-program`, ...as(k.cookie), payload: {} });
    expect(share.statusCode).toBe(201);
    const bearer = { headers: { authorization: `Bearer ${share.json().token}` } };
    expect((await app.inject({ method: 'GET', url: '/api/p/program', ...bearer })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/p/diary', ...bearer, payload: { dizziness: 3, falls: false } })).statusCode).toBe(201);
    const home = (await app.inject({ method: 'GET', url: `/api/patients/${pid}/home`, ...as(k.cookie) })).json();
    expect(home.diary.length).toBe(1);
    expect((await app.inject({ method: 'GET', url: `/api/patients/${pid}/outcomes`, ...as(k.cookie) })).statusCode).toBe(200);
  });

  it('seeds teaching cases under row-level security', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/register-clinic', payload: { clinicName: 'Teach', kind: 'teaching', name: 'T', email: email('tess'), password: PW } });
    const t = cookieOf(r);
    const seeded = await app.inject({ method: 'POST', url: '/api/teaching/seed', ...as(t) });
    expect(seeded.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/patients', ...as(t) })).json().length).toBe(seeded.json().added);
  });
});

describe('two-step sign-in', () => {
  let c: { cookie: string; clinicId: string };
  let secret = '';
  let recovery: string[] = [];

  it('sets up with an authenticator code and returns recovery codes', async () => {
    c = await signup('cara');
    const s = await app.inject({ method: 'POST', url: '/api/me/mfa/setup', ...as(c.cookie) });
    expect(s.statusCode).toBe(200);
    secret = s.json().secret;
    expect(s.json().uri).toMatch(/^otpauth:\/\/totp\//);
    const bad = await app.inject({ method: 'POST', url: '/api/me/mfa/enable', ...as(c.cookie), payload: { code: '000000' } });
    expect(bad.statusCode).toBe(400);
    const ok = await app.inject({ method: 'POST', url: '/api/me/mfa/enable', ...as(c.cookie), payload: { code: totpAt(secret, step()) } });
    expect(ok.statusCode).toBe(200);
    recovery = ok.json().recoveryCodes;
    expect(recovery).toHaveLength(10);
  });

  it('asks for the code at sign-in and rejects a reused code', async () => {
    const first = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('cara'), password: PW } });
    expect(first.json()).toEqual({ mfaRequired: true });
    expect(first.headers['set-cookie']).toBeUndefined();
    // the code used to enable is already spent
    const reused = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('cara'), password: PW, code: totpAt(secret, step()) } });
    expect(reused.statusCode).toBe(401);
    const next = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('cara'), password: PW, code: totpAt(secret, step() + 1) } });
    expect(next.statusCode).toBe(200);
    c.cookie = cookieOf(next);
  });

  it('accepts each recovery code once', async () => {
    const code = recovery[0]!.toUpperCase();
    const r1 = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('cara'), password: PW, code } });
    expect(r1.statusCode).toBe(200);
    const r2 = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('cara'), password: PW, code } });
    expect(r2.statusCode).toBe(401);
    const sec = (await app.inject({ method: 'GET', url: '/api/me/security', ...as(c.cookie) })).json();
    expect(sec).toMatchObject({ mfa: true, recoveryCodesLeft: 9 });
  });

  it('lets an admin require it; members without it can only set it up', async () => {
    const add = await app.inject({ method: 'POST', url: '/api/clinic/members', ...as(c.cookie), payload: { email: email('dev'), name: 'Dev', role: 'clinician', password: 'another long passphrase' } });
    expect(add.statusCode).toBe(201);
    expect((await app.inject({ method: 'PUT', url: '/api/clinic/security', ...as(c.cookie), payload: { requireMfa: true } })).statusCode).toBe(200);
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('dev'), password: 'another long passphrase', clinicId: c.clinicId } });
    const dev = cookieOf(login);
    const blocked = await app.inject({ method: 'GET', url: '/api/patients', ...as(dev) });
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json().code).toBe('mfa_setup');
    expect((await app.inject({ method: 'GET', url: '/api/me', ...as(dev) })).json()).toMatchObject({ mfaSetupNeeded: true, requireMfa: true });
    const s = (await app.inject({ method: 'POST', url: '/api/me/mfa/setup', ...as(dev) })).json();
    expect((await app.inject({ method: 'POST', url: '/api/me/mfa/enable', ...as(dev), payload: { code: totpAt(s.secret, step()) } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/patients', ...as(dev) })).statusCode).toBe(200);
    // and it cannot be switched off while the clinic requires it
    const off = await app.inject({ method: 'POST', url: '/api/me/mfa/disable', ...as(dev), payload: { password: 'another long passphrase', code: totpAt(s.secret, step() + 1) } });
    expect(off.statusCode).toBe(400);
  });

  it('refuses to require it before the admin has it', async () => {
    const e = await signup('eve');
    const r = await app.inject({ method: 'PUT', url: '/api/clinic/security', ...as(e.cookie), payload: { requireMfa: true } });
    expect(r.statusCode).toBe(400);
  });
});

describe('passwords and sessions', () => {
  let f: { cookie: string; clinicId: string };
  let g = '';
  let gId = '';

  it('rejects weak passwords', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/register-clinic', payload: { clinicName: 'W', kind: 'clinical', name: 'W', email: email('weak'), password: 'password1234' } });
    expect(r.statusCode).toBe(400);
  });

  it('changes a password and signs out the other sessions', async () => {
    f = await signup('fay');
    const other = cookieOf(await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('fay'), password: PW } }));
    const list = (await app.inject({ method: 'GET', url: '/api/me/sessions', ...as(f.cookie) })).json();
    expect(list.length).toBe(2);
    expect(list.filter((s: { current: boolean }) => s.current).length).toBe(1);
    const wrong = await app.inject({ method: 'POST', url: '/api/me/password', ...as(f.cookie), payload: { current: 'nope', next: 'a brand new passphrase' } });
    expect(wrong.statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/me/password', ...as(f.cookie), payload: { current: PW, next: 'a brand new passphrase' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/me', ...as(other) })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/me', ...as(f.cookie) })).statusCode).toBe(200);
  });

  it('issues a single-use reset link that signs the member out everywhere', async () => {
    gId = (await app.inject({ method: 'POST', url: '/api/clinic/members', ...as(f.cookie), payload: { email: email('gus'), name: 'Gus', role: 'clinician', password: 'gus first passphrase' } })).json().userId;
    g = cookieOf(await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('gus'), password: 'gus first passphrase' } }));
    const link = (await app.inject({ method: 'POST', url: `/api/clinic/members/${gId}/reset-link`, ...as(f.cookie) })).json();
    expect(link.token).toBeTruthy();
    expect((await app.inject({ method: 'POST', url: '/api/auth/reset', payload: { token: link.token, password: 'gus second passphrase' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/auth/reset', payload: { token: link.token, password: 'gus third passphrase' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/me', ...as(g) })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('gus'), password: 'gus second passphrase' } })).statusCode).toBe(200);
  });

  it('lets an admin from another clinic do nothing to this member', async () => {
    const h = await signup('hal');
    expect((await app.inject({ method: 'POST', url: `/api/clinic/members/${gId}/reset-link`, ...as(h.cookie) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: `/api/clinic/members/${gId}`, ...as(h.cookie) })).statusCode).toBe(404);
  });

  it('ends sessions after the idle timeout', async () => {
    await owner.query("update sessions set last_seen = now() - interval '2 hours' where token_hash in (select token_hash from sessions s join users u on u.id = s.user_id where u.email = $1)", [email('fay')]);
    expect((await app.inject({ method: 'GET', url: '/api/me', ...as(f.cookie) })).statusCode).toBe(401);
  });

  it('removes a member and ends their sessions', async () => {
    const f2 = cookieOf(await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('fay'), password: 'a brand new passphrase' } }));
    const g2 = cookieOf(await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('gus'), password: 'gus second passphrase' } }));
    expect((await app.inject({ method: 'DELETE', url: `/api/clinic/members/${gId}`, ...as(f2) })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/me', ...as(g2) })).statusCode).toBe(401);
  });
});

it('base32 round-trips the RFC 6238 key', () => {
  expect(totpAt(base32(Buffer.from('12345678901234567890')), 1)).toBe('287082');
});
