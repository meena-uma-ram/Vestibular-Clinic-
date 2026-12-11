import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';

function scrypt(pw: string, salt: Buffer, len: number, opts: { N: number; r: number; p: number; maxmem: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => scryptCb(pw, salt, len, opts, (err, key) => (err ? reject(err) : resolve(key))));
}

/** Where wrapped data keys live (the data_keys table). */
export interface KeyStore {
  load(scope: string): Promise<{ version: number; wrapped: Buffer; master_id: string }[]>;
  /** insert if (scope, version) is free; returns false if it was taken */
  insert(scope: string, version: number, wrapped: Buffer, masterId: string): Promise<boolean>;
}

export const masterId = (k: Buffer) => createHash('sha256').update(k).digest('hex').slice(0, 12);

function gcm(key: Buffer, aad: string, pt: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(pt), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}
function ungcm(key: Buffer, aad: string, blob: Buffer): Buffer {
  const d = createDecipheriv('aes-256-gcm', key, blob.subarray(0, 12));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]);
}

/**
 * Field encryption for patient data: AES-256-GCM, envelope style.
 *
 * Each scope (a clinic id, or 'users' for sign-in secrets) has numbered 256-bit data keys,
 * stored wrapped by the master key in the data_keys table. The record id is bound as
 * associated data, so a ciphertext cannot be moved to another record without failing.
 *
 *   v2 layout: 0x02 | key version (uint32 BE) | iv(12) | tag(16) | ciphertext
 *   v1 layout: 0x01 | iv(12) | tag(16) | ciphertext   (key derived from the master key with
 *              HKDF; read-only, converted to v2 by `npm run keys -- rotate-data-key`)
 *
 * seal() and open() are synchronous: call `await ensure(scope)` once per request first
 * (auth() does this for the request's clinic).
 */
export class Vault {
  readonly #masters: Buffer[];
  readonly #store: KeyStore | undefined;
  readonly #deks = new Map<string, { current: number; keys: Map<number, Buffer>; at: number }>();
  readonly #v1 = new Map<string, Buffer[]>();
  /**
   * @param masterKey current master key (wraps new data keys)
   * @param oldMasters previous master keys, still accepted for unwrapping during rotation
   * @param store data key storage; without one, only the legacy v1 scheme is available
   */
  constructor(masterKey: Buffer, oldMasters: Buffer[] = [], store?: KeyStore) {
    for (const k of [masterKey, ...oldMasters]) if (k.length !== 32) throw new Error('master keys must be 32 bytes');
    this.#masters = [masterKey, ...oldMasters];
    this.#store = store;
  }
  get masterId() {
    return masterId(this.#masters[0]!);
  }
  #master(id: string): Buffer {
    const k = this.#masters.find((m) => masterId(m) === id);
    if (!k) throw new Error(`data key was wrapped by master key ${id}, which is not configured (set MASTER_KEYS_OLD)`);
    return k;
  }
  wrap(scope: string, version: number, dek: Buffer) {
    return gcm(this.#masters[0]!, `vcp/dek/${scope}/${version}`, dek);
  }
  unwrap(scope: string, version: number, wrapped: Buffer, mid: string) {
    return ungcm(this.#master(mid), `vcp/dek/${scope}/${version}`, wrapped);
  }
  /** Load the scope's data keys (creating the first if none), refreshing every five minutes. */
  async ensure(scope: string, force = false): Promise<void> {
    const cached = this.#deks.get(scope);
    if (!this.#store || (!force && cached && Date.now() - cached.at < 5 * 60_000)) return;
    let rows = await this.#store.load(scope);
    if (!rows.length) {
      await this.#store.insert(scope, 1, this.wrap(scope, 1, randomBytes(32)), this.masterId);
      rows = await this.#store.load(scope);
    }
    const keys = new Map(rows.map((r) => [r.version, this.unwrap(scope, r.version, r.wrapped, r.master_id)]));
    this.#deks.set(scope, { current: Math.max(...keys.keys()), keys, at: Date.now() });
  }
  /** Add a new data key version for the scope and make it current. Returns the version. */
  async addKey(scope: string): Promise<number> {
    if (!this.#store) throw new Error('no key store');
    await this.ensure(scope, true);
    for (;;) {
      const v = (this.#deks.get(scope)?.current ?? 0) + 1;
      if (await this.#store.insert(scope, v, this.wrap(scope, v, randomBytes(32)), this.masterId)) {
        await this.ensure(scope, true);
        return v;
      }
      await this.ensure(scope, true);
    }
  }
  /** Forget cached keys (after a rotation by another process, or when a clinic is deleted). */
  forget(scope?: string) {
    if (scope) this.#deks.delete(scope);
    else this.#deks.clear();
  }
  currentVersion(scope: string): number | undefined {
    return this.#deks.get(scope)?.current;
  }
  #v1Keys(scope: string): Buffer[] {
    let ks = this.#v1.get(scope);
    if (!ks) {
      ks = this.#masters.map((m) => Buffer.from(hkdfSync('sha256', m, Buffer.from(scope), Buffer.from('vcp/clinic-data/v1'), 32)));
      this.#v1.set(scope, ks);
    }
    return ks;
  }
  seal(scope: string, recordId: string, value: unknown): Buffer {
    const pt = Buffer.from(JSON.stringify(value), 'utf8');
    if (!this.#store) return Buffer.concat([Buffer.from([1]), gcm(this.#v1Keys(scope)[0]!, recordId, pt)]);
    const d = this.#deks.get(scope);
    if (!d) throw new Error(`data key for ${scope} not loaded: call vault.ensure() first`);
    const head = Buffer.alloc(5);
    head[0] = 2;
    head.writeUInt32BE(d.current, 1);
    return Buffer.concat([head, gcm(d.keys.get(d.current)!, recordId, pt)]);
  }
  open<T>(scope: string, recordId: string, blob: Buffer): T {
    return JSON.parse(this.openRaw(scope, recordId, blob).toString('utf8')) as T;
  }
  openRaw(scope: string, recordId: string, blob: Buffer): Buffer {
    if (blob[0] === 2) {
      const v = blob.readUInt32BE(1);
      const k = this.#deks.get(scope)?.keys.get(v);
      if (!k) throw new Error(`data key ${scope} v${v} not loaded`);
      return ungcm(k, recordId, blob.subarray(5));
    }
    if (blob[0] === 1) {
      let last: unknown;
      for (const k of this.#v1Keys(scope)) {
        try {
          return ungcm(k, recordId, blob.subarray(1));
        } catch (e) {
          last = e;
        }
      }
      throw last;
    }
    throw new Error('unknown ciphertext version');
  }
  /** Key version of a ciphertext: 0 for legacy v1. */
  static keyVersion(blob: Buffer): number {
    return blob[0] === 2 ? blob.readUInt32BE(1) : 0;
  }
}

/** The data_keys table as a KeyStore. */
export const pgKeyStore = (db: { query: (t: string, p?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> }): KeyStore => ({
  load: async (scope) => (await db.query('select version, wrapped, master_id from data_keys where scope = $1 order by version', [scope])).rows,
  insert: async (scope, version, wrapped, mid) =>
    !!(await db.query('insert into data_keys(scope, version, wrapped, master_id) values ($1,$2,$3,$4) on conflict do nothing', [scope, version, wrapped, mid])).rowCount,
});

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
