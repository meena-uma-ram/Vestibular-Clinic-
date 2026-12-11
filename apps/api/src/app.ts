import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import staticFiles from '@fastify/static';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { scoreAbc, scoreDhi, outcomeChange, DHI_MCID, type DhiAnswer } from '@vcp/engine';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { Vault, pgKeyStore, hashPassword, verifyPassword, newToken, hashToken, verifyTotp, normaliseRecovery, weakPassword } from './crypto.ts';
import { newScope, runInScope, endScope, scopedPool, setScopeClinic, type Scope } from './db.ts';
import { dateSchema, identitySchema, visitDataSchema, type Identity, type VisitData } from './schemas.ts';
import { evaluateVisit, summaryOf } from './evaluate.ts';
import { TEACHING_CASES } from './teaching.ts';
import { AssistantError } from './assistant.ts';
import { registerHome } from './home.ts';
import { registerSecurity } from './security.ts';
import { registerDataOps } from './dataops.ts';

type Profile = { qualification?: string; regNo?: string };
type ClinicProfile = { address?: string; phone?: string };

export type Role = 'admin' | 'clinician' | 'student';
export interface Ctx {
  userId: string;
  clinicId: string;
  role: Role;
  clinicKind: 'clinical' | 'teaching';
  tokenHash: string;
  /** the clinic requires two-step sign-in and this session has not completed it */
  mfaPending: boolean;
}

declare module 'fastify' {
  interface FastifyRequest {
    ctx?: Ctx;
    scope?: Scope;
  }
}

const COOKIE = 'vcp_session';

/**
 * Everything is served from this origin: no third-party scripts, styles, fonts or calls.
 * wasm-unsafe-eval lets the eye tracker (MediaPipe WebAssembly) run; inline styles are
 * React style attributes; blob: and data: cover the camera preview, QR codes and downloads.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}
const notFound = () => new HttpError(404, 'Not found');

export interface Deps {
  config: Config;
  db: Db;
  /** optional AI assistant handler (see assistant.ts) */
  assistant?: (input: { evaluation: ReturnType<typeof evaluateVisit>; data: VisitData; question?: string }) => Promise<unknown>;
}

export async function buildApp({ config, db: pool, assistant }: Deps): Promise<FastifyInstance> {
  const app = Fastify({ logger: config.production ? { level: 'info', redact: ['req.headers.cookie', 'req.headers.authorization'] } : false, bodyLimit: 2 * 1024 * 1024, trustProxy: config.production });
  const vault = new Vault(config.masterKey, config.oldMasterKeys, pgKeyStore(pool));
  await vault.ensure('users');
  const db = scopedPool(pool);
  await app.register(cookie);

  // every request gets its own scope; auth() binds it to the clinic (row-level security)
  app.addHook('onRequest', (req, _reply, done) => {
    const scope = newScope();
    req.scope = scope;
    runInScope(scope, done);
  });
  app.addHook('onResponse', async (req) => endScope(req.scope));
  app.addHook('onRequestAbort', async (req) => endScope(req.scope));

  // ---------------------------------------------------------------- hardening
  app.addHook('onSend', async (req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=()');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin');
    reply.header('Content-Security-Policy', CSP);
    if (config.production) reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
  });
  // state-changing requests must be JSON: a cross-site form cannot send that without a CORS preflight
  app.addHook('preValidation', async (req) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.body !== undefined && !String(req.headers['content-type'] ?? '').startsWith('application/json'))
      throw new HttpError(415, 'JSON required');
  });
  app.setErrorHandler((err, req, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message, ...(err.code ? { code: err.code } : {}) });
    if (err instanceof z.ZodError) return reply.status(400).send({ error: 'Invalid input', issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.status(status).send({ error: (err as Error).message });
    req.log.error(err);
    return reply.status(500).send({ error: 'Internal error' });
  });

  const audit = (ctx: Partial<Ctx> | undefined, action: string, entity?: string, entityId?: string, ip?: string) =>
    db.query('insert into audit_log(clinic_id, user_id, action, entity, entity_id, ip) values ($1,$2,$3,$4,$5,$6)', [
      ctx?.clinicId ?? null,
      ctx?.userId ?? null,
      action,
      entity ?? null,
      entityId ?? null,
      ip ?? null,
    ]);

  // ---------------------------------------------------------------- sessions
  const setSession = async (req: FastifyRequest, reply: FastifyReply, userId: string, clinicId: string, mfa: boolean) => {
    const token = newToken();
    const expires = new Date(Date.now() + config.sessionHours * 3600_000);
    await db.query('insert into sessions(token_hash, user_id, clinic_id, expires_at, mfa, ip, user_agent) values ($1,$2,$3,$4,$5,$6,$7)', [
      hashToken(token),
      userId,
      clinicId,
      expires,
      mfa,
      req.ip,
      String(req.headers['user-agent'] ?? '').slice(0, 300),
    ]);
    reply.setCookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: config.production, path: '/', expires });
  };

  /**
   * Resolve the signed-in user. Sessions end after `idleMinutes` without use and at
   * `sessionHours` regardless. If the clinic requires two-step sign-in and this session has
   * not done it, only routes that pass allowSetup (setting it up, /api/me, sign-out) work.
   */
  async function auth(req: FastifyRequest, opts: { allowSetup?: boolean } = {}): Promise<Ctx> {
    if (req.ctx) {
      if (req.ctx.mfaPending && !opts.allowSetup) throw new HttpError(403, 'Set up two-step sign-in to continue', 'mfa_setup');
      return req.ctx;
    }
    const token = req.cookies[COOKIE];
    if (!token) throw new HttpError(401, 'Sign in required');
    const th = hashToken(token);
    const r = await db.query<{ user_id: string; clinic_id: string; role: Role; kind: Ctx['clinicKind']; mfa: boolean; require_mfa: boolean }>(
      `update sessions s set last_seen = now() from memberships m, clinics c
        where s.token_hash = $1 and s.expires_at > now() and s.last_seen > now() - make_interval(mins => $2)
          and m.user_id = s.user_id and m.clinic_id = s.clinic_id and c.id = s.clinic_id
        returning s.user_id, s.clinic_id, m.role, c.kind, s.mfa, c.require_mfa`,
      [th, config.idleMinutes],
    );
    const row = r.rows[0];
    if (!row) throw new HttpError(401, 'Session expired');
    const ctx: Ctx = { userId: row.user_id, clinicId: row.clinic_id, role: row.role, clinicKind: row.kind, tokenHash: th, mfaPending: row.require_mfa && !row.mfa };
    req.ctx = ctx;
    setScopeClinic(ctx.clinicId);
    await vault.ensure(ctx.clinicId);
    if (ctx.mfaPending && !opts.allowSetup) throw new HttpError(403, 'Set up two-step sign-in to continue', 'mfa_setup');
    return ctx;
  }
  const can = {
    write: (c: Ctx) => {
      if (c.role === 'student') throw new HttpError(403, 'Students have read-only access');
    },
    admin: (c: Ctx) => {
      if (c.role !== 'admin') throw new HttpError(403, 'Clinic administrators only');
    },
  };

  // login throttling: 8 failures per email+ip per 15 minutes
  const failures = new Map<string, { n: number; until: number }>();
  const throttleKey = (email: string, ip: string) => `${email.toLowerCase()}|${ip}`;

  // ---------------------------------------------------------------- auth routes
  app.get('/api/health', async (_req, reply) => {
    try {
      await pool.query('select 1');
      return { ok: true };
    } catch {
      return reply.status(503).send({ ok: false });
    }
  });

  app.post('/api/auth/register-clinic', async (req, reply) => {
    if (!config.allowSignup) throw new HttpError(403, 'Sign-up is closed. Ask a clinic administrator to add you.');
    const b = z
      .object({ clinicName: z.string().min(2).max(200), kind: z.enum(['clinical', 'teaching']), name: z.string().min(1).max(200), email: z.string().email().max(200), password: z.string().min(12).max(200) })
      .parse(req.body);
    const c = await db.connect();
    try {
      await c.query('begin');
      const clinic = (await c.query<{ id: string }>('insert into clinics(name, kind) values ($1,$2) returning id', [b.clinicName, b.kind])).rows[0]!;
      const exists = (await c.query('select 1 from users where email = lower($1)', [b.email])).rowCount;
      if (exists) throw new HttpError(409, 'An account with this email already exists');
      const weak = weakPassword(b.password, b.email);
      if (weak) throw new HttpError(400, weak);
      const user = (await c.query<{ id: string }>('insert into users(email, name, password_hash) values (lower($1),$2,$3) returning id', [b.email, b.name, await hashPassword(b.password)])).rows[0]!;
      await c.query("insert into memberships(user_id, clinic_id, role) values ($1,$2,'admin')", [user.id, clinic.id]);
      await c.query('commit');
      await setSession(req, reply, user.id, clinic.id, false);
      await audit({ clinicId: clinic.id, userId: user.id }, 'clinic.create', 'clinic', clinic.id, req.ip);
      return reply.status(201).send({ clinicId: clinic.id });
    } catch (e) {
      await c.query('rollback');
      throw e;
    } finally {
      c.release();
    }
  });

  app.post('/api/auth/login', async (req, reply) => {
    const b = z.object({ email: z.string().max(200), password: z.string().max(200), code: z.string().max(40).optional(), clinicId: z.string().uuid().optional() }).parse(req.body);
    const key = throttleKey(b.email, req.ip);
    const f = failures.get(key);
    if (f && f.n >= 8 && f.until > Date.now()) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
    const u = (
      await db.query<{ id: string; password_hash: string; totp_enc: Buffer | null; totp_last_step: string | null; recovery_hashes: string[] }>(
        'select id, password_hash, totp_enc, totp_last_step, recovery_hashes from users where email = lower($1)',
        [b.email],
      )
    ).rows[0];
    const ok = u ? await verifyPassword(b.password, u.password_hash) : await verifyPassword(b.password, 'scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=');
    if (!u || !ok) {
      failures.set(key, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 15 * 60_000 });
      await audit(undefined, 'auth.login_failed', 'user', u?.id, req.ip);
      throw new HttpError(401, 'Email or password is wrong');
    }
    // two-step sign-in: a 6-digit code from the authenticator app, or a single-use recovery code
    let mfa = false;
    if (u.totp_enc) {
      if (!b.code) return { mfaRequired: true };
      const code = b.code.replace(/\s/g, '');
      const secret = vault.open<string>('users', u.id, u.totp_enc);
      const step = verifyTotp(secret, code);
      if (step !== null && step > Number(u.totp_last_step ?? -1)) {
        await db.query('update users set totp_last_step = $1 where id = $2', [step, u.id]);
        mfa = true;
      } else {
        const h = hashToken(normaliseRecovery(code));
        const used = await db.query('update users set recovery_hashes = array_remove(recovery_hashes, $1) where id = $2 and $1 = any(recovery_hashes)', [h, u.id]);
        if (used.rowCount) {
          mfa = true;
          await audit({ userId: u.id }, 'auth.recovery_code_used', 'user', u.id, req.ip);
        }
      }
      if (!mfa) {
        failures.set(key, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 15 * 60_000 });
        await audit(undefined, 'auth.mfa_failed', 'user', u.id, req.ip);
        throw new HttpError(401, 'That code is not right. Check the time on your phone, or use a recovery code.', 'mfa_code');
      }
    }
    failures.delete(key);
    const ms = (await db.query<{ clinic_id: string }>('select clinic_id from memberships where user_id = $1 order by created_at', [u.id])).rows;
    const clinicId = b.clinicId ? ms.find((m) => m.clinic_id === b.clinicId)?.clinic_id : ms[0]?.clinic_id;
    if (!clinicId) throw new HttpError(403, 'No access to this clinic');
    await setSession(req, reply, u.id, clinicId, mfa);
    await audit({ clinicId, userId: u.id }, mfa ? 'auth.login_mfa' : 'auth.login', 'user', u.id, req.ip);
    return { ok: true };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const ctx = await auth(req, { allowSetup: true }).catch(() => undefined);
    if (ctx) {
      await db.query('delete from sessions where token_hash = $1', [ctx.tokenHash]);
      await audit(ctx, 'auth.logout');
    }
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/me', async (req) => {
    const ctx = await auth(req, { allowSetup: true });
    const u = (await db.query<{ email: string; name: string; mfa: boolean }>('select email, name, totp_enc is not null as mfa from users where id = $1', [ctx.userId])).rows[0]!;
    const clinics = (
      await db.query<{ id: string; name: string; kind: string; role: Role }>(
        'select c.id, c.name, c.kind, m.role from memberships m join clinics c on c.id = m.clinic_id where m.user_id = $1 order by c.name',
        [ctx.userId],
      )
    ).rows;
    const prof = (
      await db.query<{ up: Profile; cp: ClinicProfile; require_mfa: boolean }>('select u.profile up, c.profile cp, c.require_mfa from users u, clinics c where u.id = $1 and c.id = $2', [
        ctx.userId,
        ctx.clinicId,
      ])
    ).rows[0]!;
    return {
      user: { id: ctx.userId, ...u, profile: prof.up },
      clinicId: ctx.clinicId,
      clinicProfile: prof.cp,
      requireMfa: prof.require_mfa,
      mfaSetupNeeded: ctx.mfaPending,
      role: ctx.role,
      clinicKind: ctx.clinicKind,
      clinics,
      assistant: !!assistant,
    };
  });

  app.post('/api/auth/switch-clinic', async (req, reply) => {
    const ctx = await auth(req, { allowSetup: true });
    const b = z.object({ clinicId: z.string().uuid() }).parse(req.body);
    const m = await db.query('select 1 from memberships where user_id = $1 and clinic_id = $2', [ctx.userId, b.clinicId]);
    if (!m.rowCount) throw new HttpError(403, 'No access to this clinic');
    const cur = (await db.query<{ mfa: boolean }>('select mfa from sessions where token_hash = $1', [ctx.tokenHash])).rows[0];
    await db.query('delete from sessions where token_hash = $1', [ctx.tokenHash]);
    await setSession(req, reply, ctx.userId, b.clinicId, !!cur?.mfa);
    return { ok: true };
  });

  // ---------------------------------------------------------------- clinic administration
  const profileSchema = z.object({ qualification: z.string().max(120).optional(), regNo: z.string().max(60).optional() }).strict();
  const clinicProfileSchema = z.object({ address: z.string().max(300).optional(), phone: z.string().max(60).optional() }).strict();
  app.put('/api/me/profile', async (req) => {
    const ctx = await auth(req);
    const b = profileSchema.parse(req.body);
    await db.query('update users set profile = $1 where id = $2', [b, ctx.userId]);
    await audit(ctx, 'user.profile', 'user', ctx.userId, req.ip);
    return { ok: true };
  });
  app.put('/api/clinic/profile', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const b = clinicProfileSchema.parse(req.body);
    await db.query('update clinics set profile = $1 where id = $2', [b, ctx.clinicId]);
    await audit(ctx, 'clinic.profile', 'clinic', ctx.clinicId, req.ip);
    return { ok: true };
  });

  app.get('/api/clinic/members', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    return (
      await db.query(
        `select u.id, u.name, u.email, m.role, u.totp_enc is not null as mfa,
                (select max(s.last_seen) from sessions s where s.user_id = u.id and s.clinic_id = m.clinic_id) as last_seen
           from memberships m join users u on u.id = m.user_id where m.clinic_id = $1 order by u.name`,
        [ctx.clinicId],
      )
    ).rows;
  });

  app.post('/api/clinic/members', async (req, reply) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const b = z
      .object({ email: z.string().email().max(200), name: z.string().min(1).max(200), role: z.enum(['admin', 'clinician', 'student']), password: z.string().min(12).max(200).optional() })
      .parse(req.body);
    if (b.role === 'student' && ctx.clinicKind !== 'teaching') throw new HttpError(400, 'Students can only join teaching clinics (no real patient data).');
    let u = (await db.query<{ id: string }>('select id from users where email = lower($1)', [b.email])).rows[0];
    if (!u) {
      if (!b.password) throw new HttpError(400, 'New user: set an initial password (12+ characters)');
      const weak = weakPassword(b.password, b.email);
      if (weak) throw new HttpError(400, weak);
      u = (await db.query<{ id: string }>('insert into users(email, name, password_hash) values (lower($1),$2,$3) returning id', [b.email, b.name, await hashPassword(b.password)])).rows[0]!;
    }
    await db.query('insert into memberships(user_id, clinic_id, role) values ($1,$2,$3) on conflict (user_id, clinic_id) do update set role = excluded.role', [u.id, ctx.clinicId, b.role]);
    await audit(ctx, 'member.set', 'user', u.id, req.ip);
    return reply.status(201).send({ userId: u.id });
  });

  app.get('/api/clinic/audit', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const q = z.object({ limit: z.coerce.number().int().min(1).max(500).default(100) }).parse(req.query);
    return (
      await db.query(
        'select a.at, a.action, a.entity, a.entity_id, a.ip, u.name as user_name from audit_log a left join users u on u.id = a.user_id where a.clinic_id = $1 order by a.at desc limit $2',
        [ctx.clinicId, q.limit],
      )
    ).rows;
  });

  app.get('/api/clinic/stats', async (req) => {
    const ctx = await auth(req);
    const [p, v, dx] = await Promise.all([
      db.query<{ n: string }>('select count(*) n from patients where clinic_id = $1', [ctx.clinicId]),
      db.query<{ n: string }>("select count(*) n from visits where clinic_id = $1 and visit_date > now() - interval '30 days'", [ctx.clinicId]),
      db.query<{ code: string; n: string }>(
        "select code, count(*) n from visits, jsonb_array_elements_text(summary->'dx') code where clinic_id = $1 group by code order by n desc limit 10",
        [ctx.clinicId],
      ),
    ]);
    return { patients: +p.rows[0]!.n, visitsLast30Days: +v.rows[0]!.n, diagnoses: dx.rows.map((r) => ({ code: r.code, n: +r.n })) };
  });

  // ---------------------------------------------------------------- patients
  const loadPatient = async (ctx: Ctx, id: string) => {
    const r = await db.query<{ id: string; identity_enc: Buffer; synthetic: boolean; created_at: Date }>(
      'select id, identity_enc, synthetic, created_at from patients where id = $1 and clinic_id = $2',
      [id, ctx.clinicId],
    );
    const row = r.rows[0];
    if (!row) throw notFound();
    return { id: row.id, synthetic: row.synthetic, createdAt: row.created_at, identity: vault.open<Identity>(ctx.clinicId, row.id, row.identity_enc) };
  };
  const uuidParam = z.object({ id: z.string().uuid() });

  app.get('/api/patients', async (req) => {
    const ctx = await auth(req);
    const q = z.object({ q: z.string().max(100).optional() }).parse(req.query);
    const rows = (
      await db.query<{ id: string; identity_enc: Buffer; synthetic: boolean; created_at: Date; last_visit: string | null; last_summary: unknown }>(
        `select p.id, p.identity_enc, p.synthetic, p.created_at, v.visit_date::text last_visit, v.summary last_summary
           from patients p
           left join lateral (select visit_date, summary from visits where patient_id = p.id order by visit_date desc, created_at desc limit 1) v on true
          where p.clinic_id = $1 order by coalesce(v.visit_date, p.created_at::date) desc limit 500`,
        [ctx.clinicId],
      )
    ).rows;
    // identity is encrypted, so name search happens after decryption (clinic-sized lists)
    const list = rows.map((r) => ({
      id: r.id,
      synthetic: r.synthetic,
      createdAt: r.created_at,
      lastVisit: r.last_visit,
      lastSummary: r.last_summary,
      identity: vault.open<Identity>(ctx.clinicId, r.id, r.identity_enc),
    }));
    await audit(ctx, 'patient.list', 'patient', undefined, req.ip);
    const needle = q.q?.toLowerCase().trim();
    return needle ? list.filter((p) => p.identity.name.toLowerCase().includes(needle) || p.identity.mrn?.toLowerCase().includes(needle)) : list;
  });

  app.post('/api/patients', async (req, reply) => {
    const ctx = await auth(req);
    can.write(ctx);
    const identity = identitySchema.parse(req.body);
    const id = randomUUID();
    await db.query('insert into patients(id, clinic_id, identity_enc, synthetic, created_by) values ($1,$2,$3,$4,$5)', [
      id,
      ctx.clinicId,
      vault.seal(ctx.clinicId, id, identity),
      ctx.clinicKind === 'teaching',
      ctx.userId,
    ]);
    await audit(ctx, 'patient.create', 'patient', id, req.ip);
    return reply.status(201).send({ id });
  });

  app.get('/api/patients/:id', async (req) => {
    const ctx = await auth(req);
    const { id } = uuidParam.parse(req.params);
    const p = await loadPatient(ctx, id);
    const visits = (
      await db.query('select id, visit_date::text date, status, summary, updated_at from visits where patient_id = $1 and clinic_id = $2 order by visit_date desc, created_at desc', [
        id,
        ctx.clinicId,
      ])
    ).rows;
    await audit(ctx, 'patient.read', 'patient', id, req.ip);
    return { ...p, visits };
  });

  app.put('/api/patients/:id', async (req) => {
    const ctx = await auth(req);
    can.write(ctx);
    const { id } = uuidParam.parse(req.params);
    await loadPatient(ctx, id);
    const identity = identitySchema.parse(req.body);
    await db.query('update patients set identity_enc = $1, updated_at = now() where id = $2 and clinic_id = $3', [vault.seal(ctx.clinicId, id, identity), id, ctx.clinicId]);
    await audit(ctx, 'patient.update', 'patient', id, req.ip);
    return { ok: true };
  });

  app.delete('/api/patients/:id', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const { id } = uuidParam.parse(req.params);
    const r = await db.query('delete from patients where id = $1 and clinic_id = $2', [id, ctx.clinicId]);
    if (!r.rowCount) throw notFound();
    await audit(ctx, 'patient.delete', 'patient', id, req.ip);
    return { ok: true };
  });

  // ---------------------------------------------------------------- visits
  app.post('/api/patients/:id/visits', async (req, reply) => {
    const ctx = await auth(req);
    can.write(ctx);
    const { id: patientId } = uuidParam.parse(req.params);
    await loadPatient(ctx, patientId);
    const b = z.object({ date: dateSchema, data: visitDataSchema.default(visitDataSchema.parse({})) }).parse(req.body);
    const id = randomUUID();
    const evaluation = evaluateVisit(b.data);
    await db.query('insert into visits(id, clinic_id, patient_id, visit_date, clinician_id, data_enc, summary) values ($1,$2,$3,$4,$5,$6,$7)', [
      id,
      ctx.clinicId,
      patientId,
      b.date,
      ctx.userId,
      vault.seal(ctx.clinicId, id, b.data),
      summaryOf(evaluation),
    ]);
    await audit(ctx, 'visit.create', 'visit', id, req.ip);
    return reply.status(201).send({ id, evaluation });
  });

  const loadVisit = async (ctx: Ctx, id: string) => {
    const r = await db.query<{ id: string; patient_id: string; date: string; status: string; data_enc: Buffer; updated_at: Date }>(
      'select id, patient_id, visit_date::text date, status, data_enc, updated_at from visits where id = $1 and clinic_id = $2',
      [id, ctx.clinicId],
    );
    const row = r.rows[0];
    if (!row) throw notFound();
    const data = visitDataSchema.parse(vault.open(ctx.clinicId, row.id, row.data_enc));
    return { id: row.id, patientId: row.patient_id, date: row.date, status: row.status, updatedAt: row.updated_at, data };
  };

  app.get('/api/visits/:id', async (req) => {
    const ctx = await auth(req);
    const { id } = uuidParam.parse(req.params);
    const v = await loadVisit(ctx, id);
    const p = await loadPatient(ctx, v.patientId);
    await audit(ctx, 'visit.read', 'visit', id, req.ip);
    // The patient's identity travels with the visit so the page can always show whose record is open.
    return { ...v, patient: { name: p.identity.name, dob: p.identity.dob, mrn: p.identity.mrn, synthetic: p.synthetic }, evaluation: evaluateVisit(v.data) };
  });

  /** Everything a report needs besides the visit: letterhead, patient identity and the signing clinician. */
  app.get('/api/visits/:id/report-context', async (req) => {
    const ctx = await auth(req);
    const { id } = uuidParam.parse(req.params);
    const v = await loadVisit(ctx, id);
    const p = await loadPatient(ctx, v.patientId);
    const r = (
      await db.query<{ cname: string; cprofile: ClinicProfile; uname: string | null; uprofile: Profile | null; signed_at: Date | null }>(
        `select c.name cname, c.profile cprofile, u.name uname, u.profile uprofile, v.signed_at
           from visits v join clinics c on c.id = v.clinic_id left join users u on u.id = coalesce(v.signed_by, v.clinician_id)
          where v.id = $1 and v.clinic_id = $2`,
        [id, ctx.clinicId],
      )
    ).rows[0]!;
    await audit(ctx, 'visit.report', 'visit', id, req.ip);
    return {
      clinic: { name: r.cname, ...r.cprofile },
      clinician: { name: r.uname ?? '', ...(r.uprofile ?? {}) },
      patient: { name: p.identity.name, dob: p.identity.dob, mrn: p.identity.mrn, sex: p.identity.sex },
      visitDate: v.date,
      signed: v.status === 'signed',
      signedAt: r.signed_at,
    };
  });

  app.put('/api/visits/:id', async (req) => {
    const ctx = await auth(req);
    can.write(ctx);
    const { id } = uuidParam.parse(req.params);
    const b = z.object({ date: dateSchema.optional(), data: visitDataSchema, baseUpdatedAt: z.string().optional() }).parse(req.body);
    const cur = await loadVisit(ctx, id);
    if (cur.status === 'signed') throw new HttpError(409, 'This visit is signed and can no longer be changed');
    if (b.baseUpdatedAt && new Date(b.baseUpdatedAt).getTime() !== cur.updatedAt.getTime())
      throw new HttpError(409, 'Someone else changed this visit. Reload to see their changes.');
    const evaluation = evaluateVisit(b.data);
    const r = await db.query<{ updated_at: Date }>(
      'update visits set data_enc = $1, summary = $2, visit_date = coalesce($3, visit_date), updated_at = now() where id = $4 and clinic_id = $5 returning updated_at',
      [vault.seal(ctx.clinicId, id, b.data), summaryOf(evaluation), b.date ?? null, id, ctx.clinicId],
    );
    await audit(ctx, 'visit.update', 'visit', id, req.ip);
    return { ok: true, updatedAt: r.rows[0]!.updated_at, evaluation };
  });

  app.post('/api/visits/:id/sign', async (req) => {
    const ctx = await auth(req);
    can.write(ctx);
    const { id } = uuidParam.parse(req.params);
    const r = await db.query("update visits set status = 'signed', signed_by = $3, signed_at = now(), updated_at = now() where id = $1 and clinic_id = $2 and status = 'open'", [
      id,
      ctx.clinicId,
      ctx.userId,
    ]);
    if (!r.rowCount) throw new HttpError(409, 'Visit not found or already signed');
    await audit(ctx, 'visit.sign', 'visit', id, req.ip);
    return { ok: true };
  });

  /** Stateless evaluation for live feedback while typing (nothing is stored or logged). */
  app.post('/api/evaluate', async (req) => {
    await auth(req);
    return evaluateVisit(visitDataSchema.parse(req.body));
  });

  app.post('/api/visits/:id/assistant', async (req) => {
    const ctx = await auth(req);
    if (!assistant) throw new HttpError(503, 'The AI assistant is not configured on this server');
    const { id } = uuidParam.parse(req.params);
    const b = z.object({ question: z.string().max(2000).optional() }).parse(req.body ?? {});
    const v = await loadVisit(ctx, id);
    await audit(ctx, 'visit.assistant', 'visit', id, req.ip);
    // only clinical findings are sent: no name, date of birth, MRN or contact details
    try {
      return await assistant({ evaluation: evaluateVisit(v.data), data: v.data, ...(b.question ? { question: b.question } : {}) });
    } catch (e) {
      if (e instanceof AssistantError) throw new HttpError(502, e.message);
      throw e;
    }
  });

  // ---------------------------------------------------------------- outcomes
  app.get('/api/patients/:id/outcomes', async (req) => {
    const ctx = await auth(req);
    const { id } = uuidParam.parse(req.params);
    await loadPatient(ctx, id);
    const rows = (
      await db.query<{ id: string; measure: 'DHI' | 'ABC'; value: string; taken_on: string; detail: unknown }>(
        'select id, measure, value, taken_on::text, detail, source from outcomes where patient_id = $1 and clinic_id = $2 order by taken_on',
        [id, ctx.clinicId],
      )
    ).rows.map((r) => ({ ...r, value: Number(r.value) }));
    const series = (m: 'DHI' | 'ABC') => rows.filter((r) => r.measure === m).map((r) => ({ date: r.taken_on, value: r.value }));
    return {
      items: rows,
      change: { DHI: outcomeChange(series('DHI'), DHI_MCID, true), ABC: outcomeChange(series('ABC'), 10, false) },
    };
  });

  app.post('/api/patients/:id/outcomes', async (req, reply) => {
    const ctx = await auth(req);
    can.write(ctx);
    const { id } = uuidParam.parse(req.params);
    await loadPatient(ctx, id);
    const b = z
      .discriminatedUnion('measure', [
        z.object({ measure: z.literal('DHI'), takenOn: dateSchema, answers: z.record(z.string(), z.enum(['yes', 'sometimes', 'no'])) }),
        z.object({ measure: z.literal('ABC'), takenOn: dateSchema, answers: z.array(z.number().min(0).max(100).nullable()).max(16) }),
      ])
      .parse(req.body);
    let value: number;
    let detail: object;
    if (b.measure === 'DHI') {
      const answers: Record<number, DhiAnswer> = {};
      for (const [k, v] of Object.entries(b.answers)) {
        const n = Number(k);
        if (Number.isInteger(n) && n >= 1 && n <= 25) answers[n] = v;
      }
      const s = scoreDhi(answers);
      value = s.total;
      detail = s;
    } else {
      const s = scoreAbc(b.answers);
      value = s.percent;
      detail = s;
    }
    const r = await db.query<{ id: string }>('insert into outcomes(clinic_id, patient_id, measure, value, taken_on, detail, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id', [
      ctx.clinicId,
      id,
      b.measure,
      value,
      b.takenOn,
      detail,
      ctx.userId,
    ]);
    await audit(ctx, 'outcome.create', 'patient', id, req.ip);
    return reply.status(201).send({ id: r.rows[0]!.id, value, detail });
  });

  // ---------------------------------------------------------------- teaching
  app.post('/api/teaching/seed', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    if (ctx.clinicKind !== 'teaching') throw new HttpError(400, 'Teaching cases can only be added to a teaching clinic');
    let n = 0;
    for (const tc of TEACHING_CASES) {
      const pid = randomUUID();
      await db.query('insert into patients(id, clinic_id, identity_enc, synthetic, created_by) values ($1,$2,$3,true,$4)', [pid, ctx.clinicId, vault.seal(ctx.clinicId, pid, tc.identity), ctx.userId]);
      const data = visitDataSchema.parse(tc.visit);
      const vid = randomUUID();
      const date = new Date(Date.now() - tc.daysAgo * 86400_000).toISOString().slice(0, 10);
      await db.query('insert into visits(id, clinic_id, patient_id, visit_date, clinician_id, data_enc, summary) values ($1,$2,$3,$4,$5,$6,$7)', [
        vid,
        ctx.clinicId,
        pid,
        date,
        ctx.userId,
        vault.seal(ctx.clinicId, vid, data),
        summaryOf(evaluateVisit(data)),
      ]);
      for (const [daysAgo, dhi] of tc.dhi ?? []) {
        await db.query("insert into outcomes(clinic_id, patient_id, measure, value, taken_on, detail, created_by) values ($1,$2,'DHI',$3,$4,'{}',$5)", [
          ctx.clinicId,
          pid,
          dhi,
          new Date(Date.now() - daysAgo * 86400_000).toISOString().slice(0, 10),
          ctx.userId,
        ]);
      }
      n++;
    }
    await audit(ctx, 'teaching.seed', undefined, undefined, req.ip);
    return { added: n };
  });

  registerSecurity(app, { db, vault, config, auth, audit, can, cookie: COOKIE, httpError: (s, m, c) => new HttpError(s, m, c) });
  registerDataOps(app, { db, vault, auth, audit, can, cookie: COOKIE, httpError: (s, m, c) => new HttpError(s, m, c) });
  registerHome(app, { db, vault, auth, audit, canWrite: can.write, loadPatient, loadVisit, httpError: (s, m) => new HttpError(s, m) });

  // ---------------------------------------------------------------- the web app (production)
  if (config.webDist) {
    const root = resolve(config.webDist);
    if (!existsSync(resolve(root, 'index.html'))) throw new Error(`WEB_DIST has no index.html: ${root}`);
    await app.register(staticFiles, {
      root,
      wildcard: false,
      index: ['index.html'],
      setHeaders: (res, path) => {
        // hashed build assets never change; everything else is revalidated
        res.header('Cache-Control', /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api/')) return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
      return reply.status(404).send({ error: 'Not found' });
    });
  }

  return app;
}
