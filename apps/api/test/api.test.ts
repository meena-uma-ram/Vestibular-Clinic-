import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { loadConfig } from '../src/config.ts';
import { createPool, migrate, type Db } from '../src/db.ts';
import { buildApp } from '../src/app.ts';

const url = process.env.TEST_DATABASE_URL ?? 'postgres://vcp@localhost:54329/vcp_test';
let db: Db;
let app: FastifyInstance;

const run = Date.now().toString(36);
const email = (who: string) => `${who}.${run}@example.test`;

async function signup(clinicName: string, kind: 'clinical' | 'teaching', who: string) {
  const r = await app.inject({
    method: 'POST',
    url: '/api/auth/register-clinic',
    payload: { clinicName, kind, name: who, email: email(who), password: 'correct horse battery' },
  });
  expect(r.statusCode).toBe(201);
  return { cookie: String(r.headers['set-cookie']).split(';')[0]!, clinicId: r.json().clinicId as string };
}
const as = (cookie: string) => ({ headers: { cookie } });

beforeAll(async () => {
  db = createPool(url);
  await db.query('drop schema public cascade; create schema public;');
  await migrate(db);
  const config = { ...loadConfig({ DATABASE_URL: url }), allowSignup: true };
  app = await buildApp({ config, db });
});
afterAll(async () => {
  await app?.close();
  await db?.end();
});

describe('API', () => {
  let a: { cookie: string; clinicId: string };
  let b: { cookie: string; clinicId: string };
  let patientId: string;
  let visitId: string;

  it('rejects requests without a session', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/patients' })).statusCode).toBe(401);
  });

  it('creates two clinics with separate administrators', async () => {
    a = await signup('Clinic A', 'clinical', 'alice');
    b = await signup('Clinic B', 'clinical', 'bob');
    const me = await app.inject({ method: 'GET', url: '/api/me', ...as(a.cookie) });
    expect(me.json()).toMatchObject({ role: 'admin', clinicKind: 'clinical' });
  });

  it('rejects a wrong password and throttles repeated failures', async () => {
    for (let i = 0; i < 8; i++) {
      const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('bob'), password: 'wrong' } });
      expect(r.statusCode).toBe(401);
    }
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('bob'), password: 'correct horse battery' } });
    expect(r.statusCode).toBe(429);
  });

  it('stores patient identity encrypted at rest', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/patients', ...as(a.cookie), payload: { name: 'Mrs Example Patient', dob: '1964-03-02', mrn: 'MRN-123' } });
    expect(r.statusCode).toBe(201);
    patientId = r.json().id;
    const raw = (await db.query('select identity_enc from patients where id = $1', [patientId])).rows[0].identity_enc as Buffer;
    expect(raw.toString('latin1')).not.toContain('Example');
    const p = await app.inject({ method: 'GET', url: `/api/patients/${patientId}`, ...as(a.cookie) });
    expect(p.json().identity.name).toBe('Mrs Example Patient');
  });

  it('keeps clinics apart: clinic B cannot see clinic A patients', async () => {
    expect((await app.inject({ method: 'GET', url: `/api/patients/${patientId}`, ...as(b.cookie) })).statusCode).toBe(404);
    const list = await app.inject({ method: 'GET', url: '/api/patients', ...as(b.cookie) });
    expect(list.json()).toEqual([]);
  });

  it('a ciphertext copied into another clinic does not decrypt', async () => {
    const other = await app.inject({ method: 'POST', url: '/api/patients', ...as(b.cookie), payload: { name: 'B patient' } });
    const bid = other.json().id;
    await db.query('update patients set identity_enc = (select identity_enc from patients where id = $1) where id = $2', [patientId, bid]);
    const r = await app.inject({ method: 'GET', url: `/api/patients/${bid}`, ...as(b.cookie) });
    expect(r.statusCode).toBe(500);
  });

  it('evaluates a visit on the server: right posterior canal, Semont with neck precaution', async () => {
    const r = await app.inject({
      method: 'POST',
      url: `/api/patients/${patientId}/visits`,
      ...as(a.cookie),
      payload: {
        date: '2026-12-10',
        data: {
          complaint: 'Spinning rolling over in bed',
          age: 62,
          precautions: ['neck'],
          positional: { performed: ['slR', 'slL'], slR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60' }, slL: { dir: 'none' } },
        },
      },
    });
    expect(r.statusCode).toBe(201);
    visitId = r.json().id;
    const e = r.json().evaluation;
    expect(e.bppv.working[0].id).toBe('pccaR');
    expect(e.bppv.plans[0].plan.primary.key).toBe('semont');
    const s = (await db.query('select summary from visits where id = $1', [visitId])).rows[0].summary;
    expect(s).toEqual({ dx: ['pc-BPPV (R)'], hints: null, maneuvers: ['semont'], alert: false, ddx: ['bppv'], syndrome: null });
  });

  it('rejects malformed findings', async () => {
    const r = await app.inject({
      method: 'PUT',
      url: `/api/visits/${visitId}`,
      ...as(a.cookie),
      payload: { data: { positional: { performed: ['dhX'] } } },
    });
    expect(r.statusCode).toBe(400);
  });

  it('red flags suppress maneuver plans', async () => {
    const r = await app.inject({
      method: 'PUT',
      url: `/api/visits/${visitId}`,
      ...as(a.cookie),
      payload: { data: { redFlags: ['New double vision'], positional: { performed: ['dhR', 'dhL'], dhR: { dir: 'upT', tor: 'R', lat: 'yes', dur: 'lt60' }, dhL: { dir: 'none' } } } },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().evaluation.bppv.plans).toEqual([]);
    expect(r.json().evaluation.alerts[0]).toMatch(/Red flags/);
  });

  it('shows whose record a visit belongs to', async () => {
    const r = await app.inject({ method: 'GET', url: `/api/visits/${visitId}`, ...as(a.cookie) });
    expect(r.statusCode).toBe(200);
    expect(r.json().patient).toEqual({ name: 'Mrs Example Patient', dob: '1964-03-02', mrn: 'MRN-123', synthetic: false });
  });

  it('signed visits cannot be edited', async () => {
    expect((await app.inject({ method: 'POST', url: `/api/visits/${visitId}/sign`, ...as(a.cookie), payload: {} })).statusCode).toBe(200);
    const r = await app.inject({ method: 'PUT', url: `/api/visits/${visitId}`, ...as(a.cookie), payload: { data: {} } });
    expect(r.statusCode).toBe(409);
  });

  it('gives a report its letterhead, patient identity and signing clinician', async () => {
    expect((await app.inject({ method: 'PUT', url: '/api/clinic/profile', ...as(a.cookie), payload: { address: '1 Road', phone: '0100' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'PUT', url: '/api/me/profile', ...as(a.cookie), payload: { qualification: 'Audiologist', regNo: 'R9' } })).statusCode).toBe(200);
    const r = await app.inject({ method: 'GET', url: `/api/visits/${visitId}/report-context`, ...as(a.cookie) });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({
      clinic: { name: 'Clinic A', address: '1 Road', phone: '0100' },
      clinician: { name: 'alice', qualification: 'Audiologist', regNo: 'R9' },
      signed: true,
    });
    expect(r.json().patient.name).toBeTruthy();
    expect((await app.inject({ method: 'GET', url: `/api/visits/${visitId}/report-context`, ...as(b.cookie) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: '/api/clinic/profile', ...as(a.cookie), payload: { logo: 'x' } })).statusCode).toBe(400);
  });

  it('scores DHI on the server and reports meaningful change', async () => {
    const all = (v: 'yes' | 'sometimes' | 'no', n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i + 1), v]));
    const r1 = await app.inject({ method: 'POST', url: `/api/patients/${patientId}/outcomes`, ...as(a.cookie), payload: { measure: 'DHI', takenOn: '2026-11-01', answers: all('yes', 15) } });
    expect(r1.json().value).toBe(60);
    await app.inject({ method: 'POST', url: `/api/patients/${patientId}/outcomes`, ...as(a.cookie), payload: { measure: 'DHI', takenOn: '2026-12-01', answers: all('sometimes', 10) } });
    const o = await app.inject({ method: 'GET', url: `/api/patients/${patientId}/outcomes`, ...as(a.cookie) });
    expect(o.json().change.DHI).toMatchObject({ change: -40, meaningfulImprovement: true });
  });

  it('students are only allowed in teaching clinics, and are read-only', async () => {
    const bad = await app.inject({ method: 'POST', url: '/api/clinic/members', ...as(a.cookie), payload: { email: email('stu'), name: 'Stu', role: 'student', password: 'student password 1' } });
    expect(bad.statusCode).toBe(400);
    const t = await signup('Teaching Lab', 'teaching', 'teacher');
    const seeded = await app.inject({ method: 'POST', url: '/api/teaching/seed', ...as(t.cookie), payload: {} });
    expect(seeded.json().added).toBeGreaterThan(3);
    const add = await app.inject({ method: 'POST', url: '/api/clinic/members', ...as(t.cookie), payload: { email: email('stu'), name: 'Stu', role: 'student', password: 'student password 1' } });
    expect(add.statusCode).toBe(201);
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('stu'), password: 'student password 1' } });
    const sc = String(login.headers['set-cookie']).split(';')[0]!;
    const list = await app.inject({ method: 'GET', url: '/api/patients', ...as(sc) });
    expect(list.json().every((p: { synthetic: boolean }) => p.synthetic)).toBe(true);
    expect((await app.inject({ method: 'POST', url: '/api/patients', ...as(sc), payload: { name: 'x' } })).statusCode).toBe(403);
  });

  it('records an audit trail of patient access, visible to admins only', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/clinic/audit', ...as(a.cookie) });
    const actions = r.json().map((x: { action: string }) => x.action);
    expect(actions).toEqual(expect.arrayContaining(['patient.create', 'patient.read', 'visit.create', 'visit.update', 'visit.sign', 'visit.report', 'outcome.create']));
  });

  it('requires JSON for state-changing requests', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/patients', ...as(a.cookie), headers: { cookie: a.cookie, 'content-type': 'text/plain' }, payload: 'name=x' });
    expect(r.statusCode).toBe(415);
  });

  it('logout ends the session', async () => {
    await app.inject({ method: 'POST', url: '/api/auth/logout', ...as(a.cookie), payload: {} });
    expect((await app.inject({ method: 'GET', url: '/api/me', ...as(a.cookie) })).statusCode).toBe(401);
  });
});
