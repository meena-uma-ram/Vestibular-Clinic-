import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';

function scrypt(pw: string, salt: Buffer, len: number, opts: { N: number; r: number; p: number; maxmem: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => scryptCb(pw, salt, len, opts, (err, key) => (err ? reject(err) : resolve(key))));
}

/**
 * Field encryption for patient data: AES-256-GCM with a per-clinic key derived from the
 * master key (HKDF-SHA256). The record id is bound as associated data, so a ciphertext
 * cannot be moved to another record or clinic without failing authentication.
 * Layout: version(1) | iv(12) | tag(16) | ciphertext
 */
export class Vault {
  readonly #master: Buffer;
  readonly #keys = new Map<string, Buffer>();
  constructor(masterKey: Buffer) {
    if (masterKey.length !== 32) throw new Error('master key must be 32 bytes');
    this.#master = masterKey;
  }
  #key(clinicId: string): Buffer {
    let k = this.#keys.get(clinicId);
    if (!k) {
      k = Buffer.from(hkdfSync('sha256', this.#master, Buffer.from(clinicId), Buffer.from('vcp/clinic-data/v1'), 32));
      this.#keys.set(clinicId, k);
    }
    return k;
  }
  seal(clinicId: string, recordId: string, value: unknown): Buffer {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.#key(clinicId), iv);
    c.setAAD(Buffer.from(recordId));
    const ct = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
    return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), ct]);
  }
  open<T>(clinicId: string, recordId: string, blob: Buffer): T {
    if (blob[0] !== 1) throw new Error('unknown ciphertext version');
    const iv = blob.subarray(1, 13);
    const tag = blob.subarray(13, 29);
    const d = createDecipheriv('aes-256-gcm', this.#key(clinicId), iv);
    d.setAAD(Buffer.from(recordId));
    d.setAuthTag(tag);
    const pt = Buffer.concat([d.update(blob.subarray(29)), d.final()]);
    return JSON.parse(pt.toString('utf8')) as T;
  }
}

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const h = await scrypt(pw, salt, 32, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${h.toString('base64')}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, N, r, p, salt, hash] = stored.split('$');
  if (alg !== 'scrypt' || !N || !r || !p || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const h = await scrypt(pw, Buffer.from(salt, 'base64'), expected.length, { N: +N, r: +r, p: +p, maxmem: SCRYPT.maxmem });
  return timingSafeEqual(h, expected);
}

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

// ---------------------------------------------------------------- TOTP (RFC 6238, SHA-1, 6 digits, 30 s)
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function unbase32(s: string): Buffer {
  const clean = s.replace(/[\s=]/g, '').toUpperCase();
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('invalid base32');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
export const newTotpSecret = () => base32(randomBytes(20));
export function totpAt(secret: string, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', unbase32(secret)).update(msg).digest();
  const o = h[h.length - 1]! & 15;
  const n = (h.readUInt32BE(o) & 0x7fffffff) % 1_000_000;
  return n.toString().padStart(6, '0');
}
/** Returns the matching step (±1 step of clock drift), or null. */
export function verifyTotp(secret: string, code: string, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const step = Math.floor(now / 30_000);
  for (const s of [step, step - 1, step + 1]) {
    if (timingSafeEqual(Buffer.from(totpAt(secret, s)), Buffer.from(code))) return s;
  }
  return null;
}
export function totpUri(secret: string, account: string, issuer = 'Vestibular Clinic'): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}
/** Ten single-use recovery codes like "k7qd-3mxa-p9tf". */
export function newRecoveryCodes(n = 10): string[] {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: n }, () => {
    const b = randomBytes(12);
    const s = Array.from(b, (x) => alphabet[x % alphabet.length]).join('');
    return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
  });
}
export const normaliseRecovery = (c: string) => c.toLowerCase().replace(/[^a-z0-9]/g, '');

// ---------------------------------------------------------------- password policy
const COMMON = new Set([
  'password1234', 'password12345', 'password123456', '123456789012', 'qwertyuiop12', 'iloveyou1234', 'letmein12345',
  'welcome12345', 'changeme1234', 'administrator', 'passwordpassword', '111111111111', '000000000000', 'abc123abc123',
]);
/** Returns a reason the password is too weak, or null. Length is checked by the schema (12+). */
export function weakPassword(pw: string, email?: string): string | null {
  const p = pw.toLowerCase();
  if (COMMON.has(p) || /^(.)\1+$/.test(p)) return 'This password is too common. Choose something less predictable.';
  const local = email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && p.includes(local)) return 'Do not use your email name in your password.';
  return null;
}
