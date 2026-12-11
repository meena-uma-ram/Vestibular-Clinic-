// Patient home program: clinicians share the rehabilitation program from a visit; the patient
// opens it with a private link (no account), does the exercises with timers, keeps a symptom
// diary and fills in DHI / ABC. The clinic sees adherence and scores.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { carePlan, evaluateVisit, plan as px, scoreAbc, scoreDhi, type DhiAnswer } from '@vcp/engine';
import { setScopeClinic } from './db.ts';
import { hashToken, newToken, type Vault } from './crypto.ts';
import type { Db } from './db.ts';
import type { VisitData } from './schemas.ts';
import type { Ctx } from './app.ts';

export interface HomeProgram {
  clinicName: string;
  createdAt: string;
  note?: string;
  exercises: { key: string; name: string; cat: string; how: string[]; progress: string[]; seconds: number; safety?: string }[];
  habituationMoves: string[];
  gaze: px.Dose | null;
  balance: px.Dose | null;
  /** stop rules and safety advice shown to the patient */
  advice: string[];
}

export interface HomeDeps {
  db: Db;
  vault: Vault;
  auth: (req: FastifyRequest) => Promise<Ctx>;
  canWrite: (c: Ctx) => void;
  audit: (ctx: Partial<Ctx> | undefined, action: string, entity?: string, entityId?: string, ip?: string) => Promise<unknown>;
  loadPatient: (ctx: Ctx, id: string) => Promise<unknown>;
  loadVisit: (ctx: Ctx, id: string) => Promise<{ id: string; patientId: string; data: VisitData }>;
  httpError: (status: number, message: string) => Error;
}

const LINK_DAYS = 120;
const uuid = z.object({ id: z.string().uuid() });
const day = (d: Date) => d.toISOString().slice(0, 10);

export function buildProgram(data: VisitData, clinicName: string, note?: string): HomeProgram {
  const cp = carePlan(data, evaluateVisit(data));
  const r = cp.rehab;
  const advice = [
    'Mild to moderate dizziness during the exercises is expected and should settle within about 15–30 minutes.',
    'Do standing exercises in a corner or at a kitchen counter, with a chair behind you.',
    ...r.cautions.filter((c) => c.level === 'warn' && /Falls risk|Orthostatic|Neck precautions/.test(c.text)).map((c) => c.text),
    'Stop and get urgent medical help for a sudden severe headache, double vision, slurred speech, weakness or numbness of the face, arm or leg, fainting or chest pain.',
  ];
  return {
    clinicName,
    createdAt: new Date().toISOString(),
    ...(note ? { note } : {}),
    exercises: r.exercises.map((k) => {
      const e = px.EXERCISES[k]!;
      return { key: k, name: e.name, cat: e.cat, how: e.how, progress: e.progress, seconds: e.seconds, ...(e.safety ? { safety: e.safety } : {}) };
    }),
    habituationMoves: r.habituationMoves,
    gaze: r.gaze,
    balance: r.balance,
    advice,
  };
}

export function registerHome(app: FastifyInstance, d: HomeDeps) {
  const { db, vault, auth, audit } = d;

  // ------------------------------------------------------------ clinician side
  const issueLink = async (programId: string, clinicId: string) => {
    await db.query('update patient_links set revoked_at = now() where program_id = $1 and revoked_at is null', [programId]);
    const token = newToken();
    const expires = new Date(Date.now() + LINK_DAYS * 86400_000);
    await db.query('insert into patient_links(token_hash, program_id, clinic_id, expires_at) values ($1,$2,$3,$4)', [hashToken(token), programId, clinicId, expires]);
    return { token, expiresAt: expires.toISOString() };
  };

  app.post('/api/visits/:id/home-program', async (req, reply) => {
    const ctx = await auth(req);
    d.canWrite(ctx);
    const { id } = uuid.parse(req.params);
    const b = z.object({ note: z.string().max(1000).optional() }).strict().parse(req.body ?? {});
    const v = await d.loadVisit(ctx, id);
    const clinic = (await db.query<{ name: string }>('select name from clinics where id = $1', [ctx.clinicId])).rows[0]!;
    const program = buildProgram(v.data, clinic.name, b.note?.trim() || undefined);
    if (!program.exercises.length) throw d.httpError(409, 'The visit has no exercises chosen. Choose them on the Plan & rehab tab first.');
    const pid = randomUUID();
    await db.query('update home_programs set active = false where clinic_id = $1 and patient_id = $2 and active', [ctx.clinicId, v.patientId]);
    await db.query('insert into home_programs(id, clinic_id, patient_id, visit_id, program_enc, created_by) values ($1,$2,$3,$4,$5,$6)', [
      pid,
      ctx.clinicId,
      v.patientId,
      v.id,
      vault.seal(ctx.clinicId, pid, program),
      ctx.userId,
    ]);
    const link = await issueLink(pid, ctx.clinicId);
    await audit(ctx, 'home.create', 'home_program', pid, req.ip);
    return reply.status(201).send({ programId: pid, ...link, exercises: program.exercises.length });
  });

  const loadProgramRow = async (ctx: Ctx, id: string) => {
    const r = await db.query<{ id: string; patient_id: string }>('select id, patient_id from home_programs where id = $1 and clinic_id = $2', [id, ctx.clinicId]);
    if (!r.rows[0]) throw d.httpError(404, 'Not found');
    return r.rows[0];
  };

  app.post('/api/home-programs/:id/link', async (req) => {
    const ctx = await auth(req);
    d.canWrite(ctx);
    const { id } = uuid.parse(req.params);
    await loadProgramRow(ctx, id);
    await db.query('update home_programs set active = true where id = $1', [id]);
    const link = await issueLink(id, ctx.clinicId);
    await audit(ctx, 'home.link', 'home_program', id, req.ip);
    return link;
  });

  app.post('/api/home-programs/:id/revoke', async (req) => {
    const ctx = await auth(req);
    d.canWrite(ctx);
    const { id } = uuid.parse(req.params);
    await loadProgramRow(ctx, id);
    await db.query('update patient_links set revoked_at = now() where program_id = $1 and revoked_at is null', [id]);
    await db.query('update home_programs set active = false where id = $1', [id]);
    await audit(ctx, 'home.revoke', 'home_program', id, req.ip);
    return { ok: true };
  });

  app.get('/api/patients/:id/home', async (req) => {
    const ctx = await auth(req);
    const { id } = uuid.parse(req.params);
    await d.loadPatient(ctx, id);
    const programs = (
      await db.query<{ id: string; program_enc: Buffer; active: boolean; created_at: Date; expires_at: Date | null; revoked_at: Date | null; last_used: Date | null }>(
        `select p.id, p.program_enc, p.active, p.created_at, l.expires_at, l.revoked_at, l.last_used
           from home_programs p
           left join lateral (select * from patient_links where program_id = p.id order by created_at desc limit 1) l on true
          where p.clinic_id = $1 and p.patient_id = $2 order by p.created_at desc`,
        [ctx.clinicId, id],
      )
    ).rows.map((r) => {
      const prog = vault.open<HomeProgram>(ctx.clinicId, r.id, r.program_enc);
      return {
        id: r.id,
        active: r.active,
        createdAt: r.created_at,
        exercises: prog.exercises.map((e) => e.name),
        link: r.expires_at ? { expiresAt: r.expires_at, revoked: !!r.revoked_at, lastUsed: r.last_used } : null,
      };
    });
    const since = new Date(Date.now() - 28 * 86400_000);
    const logs = (
      await db.query<{ id: string; kind: 'session' | 'diary'; at: Date; minutes: string | null; symptom: number | null; data_enc: Buffer }>(
        'select id, kind, at, minutes, symptom, data_enc from home_logs where clinic_id = $1 and patient_id = $2 and at >= $3 order by at',
        [ctx.clinicId, id, since],
      )
    ).rows;
    const days: Record<string, { date: string; sessions: number; minutes: number; dizziness: number | null }> = {};
    for (let i = 27; i >= 0; i--) {
      const k = day(new Date(Date.now() - i * 86400_000));
      days[k] = { date: k, sessions: 0, minutes: 0, dizziness: null };
    }
    const diary: { at: Date; dizziness: number; falls: boolean; note?: string }[] = [];
    for (const l of logs) {
      const k = day(l.at);
      const x = days[k];
      if (l.kind === 'session' && x) {
        x.sessions++;
        x.minutes += Number(l.minutes ?? 0);
      }
      if (l.kind === 'diary') {
        const e = vault.open<{ dizziness: number; falls: boolean; note?: string }>(ctx.clinicId, l.id, l.data_enc);
        diary.push({ at: l.at, ...e });
        if (x) x.dizziness = e.dizziness;
      }
    }
    const active = Object.values(days).filter((x) => x.sessions > 0).length;
    await audit(ctx, 'home.read', 'patient', id, req.ip);
    return { programs, days: Object.values(days), diary: diary.reverse().slice(0, 20), adherence: { activeDays28: active, percent: Math.round((active / 28) * 100) } };
  });

  // ------------------------------------------------------------ patient side
  // The patient presents the link token as a bearer token (kept out of URLs and logs).
  const failures = new Map<string, { n: number; until: number }>();
  const patient = async (req: FastifyRequest) => {
    const ip = req.ip;
    const f = failures.get(ip);
    if (f && f.n >= 20 && f.until > Date.now()) throw d.httpError(429, 'Too many attempts. Try again later.');
    const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(String(req.headers.authorization ?? ''));
    // patient_links has no row-level security (it holds only token hashes and ids): find the
    // clinic first, then bind the request to it before reading the program.
    const link = m
      ? (
          await db.query<{ program_id: string; clinic_id: string; token_hash: string }>(
            'select program_id, clinic_id, token_hash from patient_links where token_hash = $1 and revoked_at is null and expires_at > now()',
            [hashToken(m[1]!)],
          )
        ).rows[0]
      : undefined;
    if (link) {
      setScopeClinic(link.clinic_id);
      await vault.ensure(link.clinic_id);
    }
    const prog = link
      ? (
          await db.query<{ patient_id: string; program_enc: Buffer }>('select patient_id, program_enc from home_programs where id = $1 and clinic_id = $2 and active', [
            link.program_id,
            link.clinic_id,
          ])
        ).rows[0]
      : undefined;
    const r = link && prog ? { ...link, ...prog } : undefined;
    if (!r) {
      failures.set(ip, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 15 * 60_000 });
      throw d.httpError(401, 'This link is not valid any more. Ask your clinic for a new one.');
    }
    await db.query('update patient_links set last_used = now() where token_hash = $1', [r.token_hash]);
    return { programId: r.program_id, clinicId: r.clinic_id, patientId: r.patient_id, program: vault.open<HomeProgram>(r.clinic_id, r.program_id, r.program_enc) };
  };
  const pctx = (p: { clinicId: string }) => ({ clinicId: p.clinicId });

  app.get('/api/p/program', async (req) => {
    const p = await patient(req);
    const today = day(new Date());
    const rows = (
      await db.query<{ id: string; kind: string; at: Date; data_enc: Buffer; minutes: string | null; symptom: number | null }>(
        "select id, kind, at, data_enc, minutes, symptom from home_logs where program_id = $1 and at >= now() - interval '28 days' order by at",
        [p.programId],
      )
    ).rows;
    const doneToday: Record<string, number> = {};
    const days = new Set<string>();
    const diary: { date: string; dizziness: number }[] = [];
    for (const r of rows) {
      const dd = day(r.at);
      if (r.kind === 'session') {
        days.add(dd);
        if (dd === today) {
          const s = vault.open<{ exercise: string }>(p.clinicId, r.id, r.data_enc);
          doneToday[s.exercise] = (doneToday[s.exercise] ?? 0) + 1;
        }
      } else if (r.symptom != null) diary.push({ date: dd, dizziness: r.symptom });
    }
    let streak = 0;
    for (let i = 0; ; i++) {
      const k = day(new Date(Date.now() - i * 86400_000));
      if (days.has(k)) streak++;
      else if (i > 0) break;
    }
    return { program: p.program, doneToday, streak, activeDays28: days.size, diary };
  });

  app.post('/api/p/session', async (req, reply) => {
    const p = await patient(req);
    const b = z.object({ exercise: z.string().max(20), seconds: z.number().int().min(0).max(7200), symptom: z.number().int().min(0).max(10).optional() }).strict().parse(req.body);
    if (!p.program.exercises.some((e) => e.key === b.exercise)) throw d.httpError(400, 'Not in your program');
    const id = randomUUID();
    await db.query('insert into home_logs(id, program_id, clinic_id, patient_id, kind, minutes, symptom, data_enc) values ($1,$2,$3,$4,$5,$6,$7,$8)', [
      id,
      p.programId,
      p.clinicId,
      p.patientId,
      'session',
      Math.round((b.seconds / 60) * 10) / 10,
      b.symptom ?? null,
      vault.seal(p.clinicId, id, b),
    ]);
    await audit(pctx(p), 'patient.session', 'home_program', p.programId, req.ip);
    return reply.status(201).send({ ok: true });
  });

  app.post('/api/p/diary', async (req, reply) => {
    const p = await patient(req);
    const b = z.object({ dizziness: z.number().int().min(0).max(10), falls: z.boolean(), note: z.string().max(500).optional() }).strict().parse(req.body);
    const id = randomUUID();
    await db.query('insert into home_logs(id, program_id, clinic_id, patient_id, kind, symptom, data_enc) values ($1,$2,$3,$4,$5,$6,$7)', [
      id,
      p.programId,
      p.clinicId,
      p.patientId,
      'diary',
      b.dizziness,
      vault.seal(p.clinicId, id, b),
    ]);
    await audit(pctx(p), 'patient.diary', 'home_program', p.programId, req.ip);
    return reply.status(201).send({ ok: true });
  });

  app.post('/api/p/questionnaire', async (req, reply) => {
    const p = await patient(req);
    const b = z
      .discriminatedUnion('measure', [
        z.object({ measure: z.literal('DHI'), answers: z.record(z.string(), z.enum(['yes', 'sometimes', 'no'])) }).strict(),
        z.object({ measure: z.literal('ABC'), answers: z.array(z.number().min(0).max(100).nullable()).max(16) }).strict(),
      ])
      .parse(req.body);
    let value: number;
    let detail: object;
    if (b.measure === 'DHI') {
      const a: Record<number, DhiAnswer> = {};
      for (const [k, v] of Object.entries(b.answers)) {
        const n = Number(k);
        if (Number.isInteger(n) && n >= 1 && n <= 25) a[n] = v;
      }
      const s = scoreDhi(a);
      value = s.total;
      detail = s;
    } else {
      const s = scoreAbc(b.answers);
      value = s.percent;
      detail = s;
    }
    await db.query("insert into outcomes(clinic_id, patient_id, measure, value, taken_on, detail, source) values ($1,$2,$3,$4,$5,$6,'patient')", [
      p.clinicId,
      p.patientId,
      b.measure,
      value,
      day(new Date()),
      detail,
    ]);
    await audit(pctx(p), 'patient.questionnaire', 'home_program', p.programId, req.ip);
    return reply.status(201).send({ value, detail });
  });
}
