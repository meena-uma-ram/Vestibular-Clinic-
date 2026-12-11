import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Ctx } from './app.ts';
import type { Db } from './db.ts';
import { Vault, verifyPassword } from './crypto.ts';

/**
 * Data operations for clinics: export a patient's whole record (access and portability
 * requests), export a whole clinic (to move elsewhere), erase records, review records past
 * the clinic's retention period, and close a clinic.
 */
export interface DataOpsDeps {
  db: Db;
  vault: Vault;
  auth: (req: FastifyRequest) => Promise<Ctx>;
  audit: (ctx: Partial<Ctx> | undefined, action: string, entity?: string, entityId?: string, ip?: string) => Promise<unknown>;
  can: { admin: (c: Ctx) => void; write: (c: Ctx) => void };
  cookie: string;
  httpError: (status: number, message: string, code?: string) => Error;
}

export const EXPORT_FORMAT = 'vestibular-clinic-export';
export const EXPORT_VERSION = 1;
const uuid = z.object({ id: z.string().uuid() });

export function registerDataOps(app: FastifyInstance, d: DataOpsDeps) {
  const { db, vault, auth, audit, can, httpError } = d;

  const confirmPassword = async (ctx: Ctx, password: string) => {
    const u = (await db.query<{ password_hash: string }>('select password_hash from users where id = $1', [ctx.userId])).rows[0]!;
    if (!(await verifyPassword(password, u.password_hash))) throw httpError(401, 'Your password is wrong', 'password');
  };

  /** Everything held about one patient, decrypted. */
  const patientBundle = async (ctx: Ctx, id: string) => {
    const p = (
      await db.query<{ id: string; identity_enc: Buffer; synthetic: boolean; created_at: Date; updated_at: Date }>(
        'select id, identity_enc, synthetic, created_at, updated_at from patients where id = $1 and clinic_id = $2',
        [id, ctx.clinicId],
      )
    ).rows[0];
    if (!p) throw httpError(404, 'Not found');
    const visits = (
      await db.query<{ id: string; date: string; status: string; data_enc: Buffer; summary: unknown; created_at: Date; updated_at: Date; signed_at: Date | null; clinician: string | null; signer: string | null }>(
        `select v.id, v.visit_date::text date, v.status, v.data_enc, v.summary, v.created_at, v.updated_at, v.signed_at, cu.name clinician, su.name signer
           from visits v left join users cu on cu.id = v.clinician_id left join users su on su.id = v.signed_by
          where v.patient_id = $1 and v.clinic_id = $2 order by v.visit_date, v.created_at`,
        [id, ctx.clinicId],
      )
    ).rows;
    const outcomes = (
      await db.query<{ measure: string; value: string; taken_on: string; detail: unknown; source: string }>(
        'select measure, value, taken_on::text, detail, source from outcomes where patient_id = $1 and clinic_id = $2 order by taken_on',
        [id, ctx.clinicId],
      )
    ).rows;
    const programs = (
      await db.query<{ id: string; visit_id: string | null; program_enc: Buffer; active: boolean; created_at: Date }>(
        'select id, visit_id, program_enc, active, created_at from home_programs where patient_id = $1 and clinic_id = $2 order by created_at',
        [id, ctx.clinicId],
      )
    ).rows;
    const logs = (
      await db.query<{ id: string; program_id: string; kind: string; at: Date; minutes: string | null; symptom: number | null; data_enc: Buffer }>(
        'select id, program_id, kind, at, minutes, symptom, data_enc from home_logs where patient_id = $1 and clinic_id = $2 order by at',
        [id, ctx.clinicId],
      )
    ).rows;
    return {
      id: p.id,
      synthetic: p.synthetic,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      identity: vault.open<Record<string, unknown>>(ctx.clinicId, p.id, p.identity_enc),
      visits: visits.map((v) => ({
        id: v.id,
        date: v.date,
        status: v.status,
        clinician: v.clinician,
        signedBy: v.signer,
        signedAt: v.signed_at,
        createdAt: v.created_at,
        updatedAt: v.updated_at,
        findings: vault.open(ctx.clinicId, v.id, v.data_enc),
        summary: v.summary,
      })),
      outcomes: outcomes.map((o) => ({ ...o, value: Number(o.value) })),
      homePrograms: programs.map((h) => ({ id: h.id, visitId: h.visit_id, active: h.active, createdAt: h.created_at, program: vault.open(ctx.clinicId, h.id, h.program_enc) })),
      homeLogs: logs.map((l) => ({
        programId: l.program_id,
        kind: l.kind,
        at: l.at,
        minutes: l.minutes === null ? null : Number(l.minutes),
        symptom: l.symptom,
        entry: vault.open(ctx.clinicId, l.id, l.data_enc),
      })),
    };
  };

  const clinicInfo = async (ctx: Ctx) =>
    (await db.query<{ id: string; name: string; kind: string }>('select id, name, kind from clinics where id = $1', [ctx.clinicId])).rows[0]!;
  const attach = (reply: FastifyReply, name: string) =>
    reply.header('Content-Disposition', `attachment; filename="${name.replace(/[^A-Za-z0-9._-]+/g, '-')}"`);

  app.get('/api/patients/:id/export', async (req, reply) => {
    const ctx = await auth(req);
    can.write(ctx);
    const { id } = uuid.parse(req.params);
    const patient = await patientBundle(ctx, id);
    await audit(ctx, 'patient.export', 'patient', id, req.ip);
    attach(reply, `patient-${id.slice(0, 8)}-${new Date().toISOString().slice(0, 10)}.json`);
    return { format: EXPORT_FORMAT, version: EXPORT_VERSION, kind: 'patient', exportedAt: new Date().toISOString(), clinic: await clinicInfo(ctx), patient };
  });

  app.post('/api/clinic/export', async (req, reply) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const b = z.object({ password: z.string().max(200) }).parse(req.body);
    await confirmPassword(ctx, b.password);
    const ids = (await db.query<{ id: string }>('select id from patients where clinic_id = $1 order by created_at', [ctx.clinicId])).rows;
    const patients = [];
    for (const { id } of ids) patients.push(await patientBundle(ctx, id));
    const members = (
      await db.query('select u.name, u.email, m.role, m.created_at from memberships m join users u on u.id = m.user_id where m.clinic_id = $1 order by u.name', [ctx.clinicId])
    ).rows;
    const audit_log = (
      await db.query('select a.at, a.action, a.entity, a.entity_id, u.name user_name from audit_log a left join users u on u.id = a.user_id where a.clinic_id = $1 order by a.at', [ctx.clinicId])
    ).rows;
    await audit(ctx, 'clinic.export', 'clinic', ctx.clinicId, req.ip);
    const clinic = await clinicInfo(ctx);
    attach(reply, `${clinic.name}-export-${new Date().toISOString().slice(0, 10)}.json`);
    return { format: EXPORT_FORMAT, version: EXPORT_VERSION, kind: 'clinic', exportedAt: new Date().toISOString(), clinic, members, patients, auditLog: audit_log };
  });

  // ------------------------------------------------------------ erasure and retention
  const erase = async (ctx: Ctx, ids: string[]) => {
    if (!ids.length) return 0;
    const r = await db.query('delete from patients where clinic_id = $1 and id = any($2::uuid[])', [ctx.clinicId, ids]);
    for (const id of ids) await audit(ctx, 'patient.erase', 'patient', id);
    return r.rowCount ?? 0;
  };

  app.get('/api/clinic/retention', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const years = (await db.query<{ retention_years: number }>('select retention_years from clinics where id = $1', [ctx.clinicId])).rows[0]!.retention_years;
    const rows = (
      await db.query<{ id: string; identity_enc: Buffer; synthetic: boolean; last_activity: string }>(
        `select p.id, p.identity_enc, p.synthetic, greatest(p.updated_at::date, max(v.visit_date), max(o.taken_on))::text last_activity
           from patients p
           left join visits v on v.patient_id = p.id
           left join outcomes o on o.patient_id = p.id
          where p.clinic_id = $1
          group by p.id
         having greatest(p.updated_at::date, max(v.visit_date), max(o.taken_on)) < (current_date - make_interval(years => $2))
          order by last_activity`,
        [ctx.clinicId, years],
      )
    ).rows;
    await audit(ctx, 'clinic.retention_review', undefined, undefined, req.ip);
    return {
      years,
      due: rows.map((r) => ({ id: r.id, synthetic: r.synthetic, lastActivity: r.last_activity, name: vault.open<{ name: string }>(ctx.clinicId, r.id, r.identity_enc).name })),
    };
  });

  app.put('/api/clinic/retention', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const b = z.object({ years: z.number().int().min(1).max(100) }).parse(req.body);
    await db.query('update clinics set retention_years = $1 where id = $2', [b.years, ctx.clinicId]);
    await audit(ctx, 'clinic.retention_set', 'clinic', ctx.clinicId, req.ip);
    return { ok: true };
  });

  app.post('/api/patients/erase', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const b = z.object({ ids: z.array(z.string().uuid()).min(1).max(1000), password: z.string().max(200) }).parse(req.body);
    await confirmPassword(ctx, b.password);
    return { erased: await erase(ctx, b.ids) };
  });

  app.post('/api/clinic/close', async (req, reply) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const b = z.object({ password: z.string().max(200), confirm: z.string().max(200) }).parse(req.body);
    await confirmPassword(ctx, b.password);
    const clinic = await clinicInfo(ctx);
    if (b.confirm.trim() !== clinic.name) throw httpError(400, 'Type the clinic name exactly to confirm');
    await audit(ctx, 'clinic.close', 'clinic', ctx.clinicId, req.ip);
    // cascades to members' access, sessions, patients, visits, outcomes and home programs
    await db.query('delete from clinics where id = $1', [ctx.clinicId]);
    await db.query('delete from data_keys where scope = $1', [ctx.clinicId]);
    vault.forget(ctx.clinicId);
    reply.clearCookie(d.cookie, { path: '/' });
    return { ok: true };
  });
}
