import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';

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
