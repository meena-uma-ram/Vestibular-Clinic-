import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { loadConfig } from '../src/config.ts';
import { createPool, migrate, type Db } from '../src/db.ts';
import { buildApp } from '../src/app.ts';

const url = process.env.TEST_DATABASE_URL_HOME ?? 'postgres://vcp@localhost:54329/vcp_test_home';
let db: Db;
let app: FastifyInstance;
const run = Date.now().toString(36);

beforeAll(async () => {
  db = createPool(url);
  await db.query('drop schema public cascade; create schema public;');
  await migrate(db);
  app = await buildApp({ config: { ...loadConfig({ DATABASE_URL: url }), allowSignup: true }, db });
});
afterAll(async () => {
  await app?.close();
  await db?.end();
});

const json = (cookie: string) => ({ headers: { cookie } });
const bearer = (t: string) => ({ headers: { authorization: `Bearer ${t}` } });

describe('home program', () => {
  let cookie = '';
  let other = '';
  let patientId = '';
  let visitId = '';
  let token = '';
  let programId = '';

  it('sets up a clinic, a patient and a visit with unilateral loss', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/register-clinic', payload: { clinicName: 'Home Clinic', kind: 'clinical', name: 'Dr H', email: `h.${run}@example.test`, password: 'correct horse battery' } });
    cookie = String(r.headers['set-cookie']).split(';')[0]!;
    const o = await app.inject({ method: 'POST', url: '/api/auth/register-clinic', payload: { clinicName: 'Other', kind: 'clinical', name: 'Dr O', email: `o.${run}@example.test`, password: 'correct horse battery' } });
    other = String(o.headers['set-cookie']).split(';')[0]!;
    patientId = (await app.inject({ method: 'POST', url: '/api/patients', ...json(cookie), payload: { name: 'Home Patient' } })).json().id;
    visitId = (await app.inject({ method: 'POST', url: `/api/patients/${patientId}/visits`, ...json(cookie), payload: { date: '2026-12-01' } })).json().id;
    const put = await app.inject({
      method: 'PUT',
      url: `/api/visits/${visitId}`,
      ...json(cookie),
      payload: { data: { history: { course: 'chronic', feel: ['unsteady'] }, tests: { au: { vhit: { R: 'reduced', L: 'normal' } } } } },
    });
    expect(put.statusCode).toBe(200);
  });

  it('shares the program and returns a one-off patient link', async () => {
    const r = await app.inject({ method: 'POST', url: `/api/visits/${visitId}/home-program`, ...json(cookie), payload: { note: 'Start gently' } });
    expect(r.statusCode).toBe(201);
    ({ token, programId } = r.json());
    expect(token.length).toBeGreaterThan(20);
    expect(r.json().exercises).toBeGreaterThan(3);
    const stored = (await db.query('select token_hash from patient_links')).rows.map((x) => x.token_hash);
    expect(stored).not.toContain(token);
  });

  it('lets the patient open the program with the link, and nothing else', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/p/program', ...bearer(token) });
    expect(r.statusCode).toBe(200);
    const p = r.json().program;
    expect(p.clinicName).toBe('Home Clinic');
    expect(p.note).toBe('Start gently');
    expect(p.exercises.map((e: { key: string }) => e.key)).toContain('x1h');
    expect(JSON.stringify(p)).not.toContain('Home Patient');
    expect((await app.inject({ method: 'GET', url: '/api/p/program', ...bearer('x'.repeat(43)) })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: `/api/patients/${patientId}`, ...bearer(token) })).statusCode).toBe(401);
  });

  it('records sessions, diary and questionnaires', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/p/session', ...bearer(token), payload: { exercise: 'x1h', seconds: 60, symptom: 3 } })).statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: '/api/p/session', ...bearer(token), payload: { exercise: 'big', seconds: 60 } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/p/diary', ...bearer(token), payload: { dizziness: 4, falls: false, note: 'ok day' } })).statusCode).toBe(201);
    const q = await app.inject({ method: 'POST', url: '/api/p/questionnaire', ...bearer(token), payload: { measure: 'DHI', answers: { '1': 'yes', '2': 'sometimes' } } });
    expect(q.json().value).toBe(6);
    const prog = (await app.inject({ method: 'GET', url: '/api/p/program', ...bearer(token) })).json();
    expect(prog.doneToday).toEqual({ x1h: 1 });
    expect(prog.streak).toBe(1);
  });

  it('shows the clinic adherence, diary and patient-reported scores', async () => {
    const r = (await app.inject({ method: 'GET', url: `/api/patients/${patientId}/home`, ...json(cookie) })).json();
    expect(r.programs[0]).toMatchObject({ id: programId, active: true });
    expect(r.adherence.activeDays28).toBe(1);
    expect(r.days.at(-1)).toMatchObject({ sessions: 1, minutes: 1, dizziness: 4 });
    expect(r.diary[0]).toMatchObject({ dizziness: 4, note: 'ok day' });
    const o = (await app.inject({ method: 'GET', url: `/api/patients/${patientId}/outcomes`, ...json(cookie) })).json();
    expect(o.items[0]).toMatchObject({ measure: 'DHI', value: 6, source: 'patient' });
    expect((await app.inject({ method: 'GET', url: `/api/patients/${patientId}/home`, ...json(other) })).statusCode).toBe(404);
  });

  it('revoking or reissuing the link stops the old one', async () => {
    const n = (await app.inject({ method: 'POST', url: `/api/home-programs/${programId}/link`, ...json(cookie), payload: {} })).json();
    expect((await app.inject({ method: 'GET', url: '/api/p/program', ...bearer(token) })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/p/program', ...bearer(n.token) })).statusCode).toBe(200);
    await app.inject({ method: 'POST', url: `/api/home-programs/${programId}/revoke`, ...json(cookie), payload: {} });
    expect((await app.inject({ method: 'GET', url: '/api/p/program', ...bearer(n.token) })).statusCode).toBe(401);
  });

  it('refuses a visit without exercises', async () => {
    const v2 = (await app.inject({ method: 'POST', url: `/api/patients/${patientId}/visits`, ...json(cookie), payload: { date: '2026-12-01' } })).json().id;
    expect((await app.inject({ method: 'POST', url: `/api/visits/${v2}/home-program`, ...json(cookie), payload: {} })).statusCode).toBe(409);
  });
});
