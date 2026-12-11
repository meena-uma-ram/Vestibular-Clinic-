import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Ctx } from './app.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { Vault, hashPassword, verifyPassword, newToken, hashToken, newTotpSecret, totpUri, verifyTotp, newRecoveryCodes, normaliseRecovery, weakPassword } from './crypto.ts';

/**
 * Account security: two-step sign-in (TOTP authenticator apps), recovery codes, password
 * change and administrator-issued reset links, and session management (list, sign out).
 * TOTP secrets are encrypted with the vault under a per-user record id.
 */
export interface SecurityDeps {
  db: Db;
  vault: Vault;
  config: Config;
  auth: (req: FastifyRequest, opts?: { allowSetup?: boolean }) => Promise<Ctx>;
  audit: (ctx: Partial<Ctx> | undefined, action: string, entity?: string, entityId?: string, ip?: string) => Promise<unknown>;
  can: { admin: (c: Ctx) => void; write: (c: Ctx) => void };
  cookie: string;
  httpError: (status: number, message: string, code?: string) => Error;
}

const RESET_MINUTES = 60;
const password = z.string().min(12, 'At least 12 characters').max(200);
const uuid = z.object({ id: z.string().uuid() });
const USERS = 'users'; // vault key context for per-user secrets

export function registerSecurity(app: FastifyInstance, d: SecurityDeps) {
  const { db, vault, auth, audit, can, httpError } = d;

  const loadUser = async (id: string) =>
    (
      await db.query<{ id: string; email: string; password_hash: string; totp_enc: Buffer | null; totp_pending_enc: Buffer | null; totp_last_step: string | null }>(
        'select id, email, password_hash, totp_enc, totp_pending_enc, totp_last_step from users where id = $1',
        [id],
      )
    ).rows[0]!;
  const checkPassword = async (u: { password_hash: string }, pw: string) => {
    if (!(await verifyPassword(pw, u.password_hash))) throw httpError(401, 'Your current password is wrong', 'password');
  };
  /** accept a fresh TOTP code (not one already used) and remember its step */
  const acceptCode = async (userId: string, secret: string, code: string, lastStep: string | null) => {
    const step = verifyTotp(secret, code.replace(/\s/g, ''));
    if (step === null || step <= Number(lastStep ?? -1)) throw httpError(400, 'That code is not right. Check the time on your phone and try the newest code.', 'mfa_code');
    await db.query('update users set totp_last_step = $1 where id = $2', [step, userId]);
  };
  const issueRecovery = async (userId: string) => {
    const codes = newRecoveryCodes();
    await db.query('update users set recovery_hashes = $1 where id = $2', [codes.map((c) => hashToken(normaliseRecovery(c))), userId]);
    return codes;
  };
  const requiredBySomeClinic = async (userId: string) =>
    (await db.query<{ name: string }>('select c.name from memberships m join clinics c on c.id = m.clinic_id where m.user_id = $1 and c.require_mfa', [userId])).rows.map((r) => r.name);

  // ------------------------------------------------------------ two-step sign-in
  app.get('/api/me/security', async (req) => {
    const ctx = await auth(req, { allowSetup: true });
    const u = (
      await db.query<{ mfa: boolean; recovery_left: number; password_changed_at: Date }>(
        'select totp_enc is not null mfa, cardinality(recovery_hashes) recovery_left, password_changed_at from users where id = $1',
        [ctx.userId],
      )
    ).rows[0]!;
    return { mfa: u.mfa, recoveryCodesLeft: u.recovery_left, passwordChangedAt: u.password_changed_at, requiredBy: await requiredBySomeClinic(ctx.userId) };
  });

  app.post('/api/me/mfa/setup', async (req) => {
    const ctx = await auth(req, { allowSetup: true });
    const u = await loadUser(ctx.userId);
    if (u.totp_enc) throw httpError(409, 'Two-step sign-in is already on. Turn it off first to move it to a new phone.');
    const secret = newTotpSecret();
    await db.query('update users set totp_pending_enc = $1 where id = $2', [vault.seal(USERS, ctx.userId, secret), ctx.userId]);
    return { secret, uri: totpUri(secret, u.email) };
  });

  app.post('/api/me/mfa/enable', async (req) => {
    const ctx = await auth(req, { allowSetup: true });
    const b = z.object({ code: z.string().max(20) }).parse(req.body);
    const u = await loadUser(ctx.userId);
    if (u.totp_enc) throw httpError(409, 'Two-step sign-in is already on');
    if (!u.totp_pending_enc) throw httpError(400, 'Start the setup again');
    const secret = vault.open<string>(USERS, ctx.userId, u.totp_pending_enc);
    await acceptCode(ctx.userId, secret, b.code, null);
    await db.query('update users set totp_enc = totp_pending_enc, totp_pending_enc = null where id = $1', [ctx.userId]);
    // this session has now proved the second factor; other sessions must sign in again
    await db.query('update sessions set mfa = true where token_hash = $1', [ctx.tokenHash]);
    await db.query('delete from sessions where user_id = $1 and token_hash <> $2', [ctx.userId, ctx.tokenHash]);
    const codes = await issueRecovery(ctx.userId);
    await audit(ctx, 'user.mfa_enabled', 'user', ctx.userId, req.ip);
    return { recoveryCodes: codes };
  });

  app.post('/api/me/mfa/disable', async (req) => {
    const ctx = await auth(req);
    const b = z.object({ password: z.string().max(200), code: z.string().max(40) }).parse(req.body);
    const required = await requiredBySomeClinic(ctx.userId);
    if (required.length) throw httpError(400, `Two-step sign-in is required by ${required.join(', ')}. It cannot be turned off.`);
    const u = await loadUser(ctx.userId);
    if (!u.totp_enc) return { ok: true };
    await checkPassword(u, b.password);
    await acceptCode(ctx.userId, vault.open<string>(USERS, ctx.userId, u.totp_enc), b.code, u.totp_last_step);
    await db.query("update users set totp_enc = null, totp_pending_enc = null, recovery_hashes = '{}' where id = $1", [ctx.userId]);
    await db.query('update sessions set mfa = false where user_id = $1', [ctx.userId]);
    await audit(ctx, 'user.mfa_disabled', 'user', ctx.userId, req.ip);
    return { ok: true };
  });

  app.post('/api/me/mfa/recovery-codes', async (req) => {
    const ctx = await auth(req);
    const b = z.object({ password: z.string().max(200) }).parse(req.body);
    const u = await loadUser(ctx.userId);
    if (!u.totp_enc) throw httpError(400, 'Turn on two-step sign-in first');
    await checkPassword(u, b.password);
    const codes = await issueRecovery(ctx.userId);
    await audit(ctx, 'user.recovery_codes', 'user', ctx.userId, req.ip);
    return { recoveryCodes: codes };
  });

  // ------------------------------------------------------------ passwords
  app.post('/api/me/password', async (req) => {
    const ctx = await auth(req, { allowSetup: true });
    const b = z.object({ current: z.string().max(200), next: password }).parse(req.body);
    const u = await loadUser(ctx.userId);
    await checkPassword(u, b.current);
    const weak = weakPassword(b.next, u.email);
    if (weak) throw httpError(400, weak);
    await db.query('update users set password_hash = $1, password_changed_at = now() where id = $2', [await hashPassword(b.next), ctx.userId]);
    await db.query('delete from sessions where user_id = $1 and token_hash <> $2', [ctx.userId, ctx.tokenHash]);
    await audit(ctx, 'user.password_changed', 'user', ctx.userId, req.ip);
    return { ok: true };
  });

  /** members of the caller's clinic only */
  const member = async (ctx: Ctx, userId: string) => {
    const r = await db.query<{ id: string; role: string }>('select u.id, m.role from memberships m join users u on u.id = m.user_id where m.clinic_id = $1 and u.id = $2', [ctx.clinicId, userId]);
    if (!r.rows[0]) throw httpError(404, 'Not found');
    return r.rows[0];
  };

  app.post('/api/clinic/members/:id/reset-link', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const { id } = uuid.parse(req.params);
    await member(ctx, id);
    if (id === ctx.userId) throw httpError(400, 'Change your own password from your account page');
    const token = newToken();
    const expires = new Date(Date.now() + RESET_MINUTES * 60_000);
    await db.query('update password_resets set used_at = now() where user_id = $1 and used_at is null', [id]);
    await db.query('insert into password_resets(token_hash, user_id, created_by, clinic_id, expires_at) values ($1,$2,$3,$4,$5)', [hashToken(token), id, ctx.userId, ctx.clinicId, expires]);
    await audit(ctx, 'member.reset_link', 'user', id, req.ip);
    return { token, expiresAt: expires.toISOString() };
  });

  const resetFailures = new Map<string, { n: number; until: number }>();
  app.post('/api/auth/reset', async (req) => {
    const f = resetFailures.get(req.ip);
    if (f && f.n >= 10 && f.until > Date.now()) throw httpError(429, 'Too many attempts. Try again later.');
    const b = z.object({ token: z.string().min(20).max(100), password }).parse(req.body);
    const r = (
      await db.query<{ user_id: string; clinic_id: string | null; email: string }>(
        `select r.user_id, r.clinic_id, u.email from password_resets r join users u on u.id = r.user_id
          where r.token_hash = $1 and r.used_at is null and r.expires_at > now()`,
        [hashToken(b.token)],
      )
    ).rows[0];
    if (!r) {
      resetFailures.set(req.ip, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 15 * 60_000 });
      throw httpError(400, 'This reset link has expired or was already used. Ask your clinic administrator for a new one.');
    }
    const weak = weakPassword(b.password, r.email);
    if (weak) throw httpError(400, weak);
    await db.query('update users set password_hash = $1, password_changed_at = now() where id = $2', [await hashPassword(b.password), r.user_id]);
    await db.query('update password_resets set used_at = now() where token_hash = $1', [hashToken(b.token)]);
    await db.query('delete from sessions where user_id = $1', [r.user_id]);
    await audit({ userId: r.user_id, clinicId: r.clinic_id ?? undefined }, 'user.password_reset', 'user', r.user_id, req.ip);
    return { ok: true };
  });

  app.post('/api/clinic/members/:id/reset-mfa', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const { id } = uuid.parse(req.params);
    await member(ctx, id);
    if (id === ctx.userId) throw httpError(400, 'Another administrator must do this for you');
    await db.query("update users set totp_enc = null, totp_pending_enc = null, recovery_hashes = '{}' where id = $1", [id]);
    await db.query('delete from sessions where user_id = $1', [id]);
    await audit(ctx, 'member.mfa_reset', 'user', id, req.ip);
    return { ok: true };
  });

  app.post('/api/clinic/members/:id/sign-out', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const { id } = uuid.parse(req.params);
    await member(ctx, id);
    const r = await db.query('delete from sessions where user_id = $1 and clinic_id = $2 and token_hash <> $3', [id, ctx.clinicId, ctx.tokenHash]);
    await audit(ctx, 'member.signed_out', 'user', id, req.ip);
    return { ended: r.rowCount };
  });

  app.delete('/api/clinic/members/:id', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const { id } = uuid.parse(req.params);
    const m = await member(ctx, id);
    if (id === ctx.userId) throw httpError(400, 'You cannot remove yourself');
    if (m.role === 'admin') {
      const admins = (await db.query<{ n: string }>("select count(*) n from memberships where clinic_id = $1 and role = 'admin'", [ctx.clinicId])).rows[0]!;
      if (+admins.n <= 1) throw httpError(400, 'A clinic needs at least one administrator');
    }
    await db.query('delete from memberships where user_id = $1 and clinic_id = $2', [id, ctx.clinicId]);
    await db.query('delete from sessions where user_id = $1 and clinic_id = $2', [id, ctx.clinicId]);
    await audit(ctx, 'member.removed', 'user', id, req.ip);
    return { ok: true };
  });

  app.put('/api/clinic/security', async (req) => {
    const ctx = await auth(req);
    can.admin(ctx);
    const b = z.object({ requireMfa: z.boolean() }).parse(req.body);
    if (b.requireMfa) {
      const me = await loadUser(ctx.userId);
      if (!me.totp_enc) throw httpError(400, 'Turn on two-step sign-in for your own account first, so you cannot be locked out.');
    }
    await db.query('update clinics set require_mfa = $1 where id = $2', [b.requireMfa, ctx.clinicId]);
    await audit(ctx, b.requireMfa ? 'clinic.mfa_required' : 'clinic.mfa_optional', 'clinic', ctx.clinicId, req.ip);
    return { ok: true };
  });

  // ------------------------------------------------------------ sessions
  app.get('/api/me/sessions', async (req) => {
    const ctx = await auth(req, { allowSetup: true });
    const rows = (
      await db.query<{ id: string; token_hash: string; clinic: string; created_at: Date; last_seen: Date; ip: string | null; user_agent: string | null; mfa: boolean }>(
        `select s.id, s.token_hash, c.name clinic, s.created_at, s.last_seen, s.ip, s.user_agent, s.mfa
           from sessions s join clinics c on c.id = s.clinic_id
          where s.user_id = $1 and s.expires_at > now() and s.last_seen > now() - make_interval(mins => $2)
          order by s.last_seen desc`,
        [ctx.userId, d.config.idleMinutes],
      )
    ).rows;
    return rows.map(({ token_hash, ...r }) => ({ ...r, current: token_hash === ctx.tokenHash }));
  });

  app.delete('/api/me/sessions/:id', async (req) => {
    const ctx = await auth(req, { allowSetup: true });
    const { id } = uuid.parse(req.params);
    await db.query('delete from sessions where id = $1 and user_id = $2 and token_hash <> $3', [id, ctx.userId, ctx.tokenHash]);
    await audit(ctx, 'session.revoked', 'session', id, req.ip);
    return { ok: true };
  });

  app.post('/api/me/sessions/revoke-others', async (req) => {
    const ctx = await auth(req, { allowSetup: true });
    const r = await db.query('delete from sessions where user_id = $1 and token_hash <> $2', [ctx.userId, ctx.tokenHash]);
    await audit(ctx, 'session.revoked_others', undefined, undefined, req.ip);
    return { ended: r.rowCount };
  });
}
