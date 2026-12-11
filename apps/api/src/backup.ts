import { spawn } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { open, readdir, rename, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { PassThrough, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/**
 * Encrypted database backups.
 *
 * File layout: "VCPBAK1\n" (8 bytes) | iv (12) | AES-256-GCM ciphertext of a pg_dump custom-format
 * archive | tag (16). The key (BACKUP_KEY) is separate from MASTER_KEY: patient fields inside
 * the dump are already encrypted with the master key, and the backup key also covers the
 * metadata (user emails, dates, summaries, audit log). Keep both keys out of the backup location.
 */
const MAGIC = Buffer.from('VCPBAK1\n');
const HEAD = MAGIC.length + 12;
const TAG = 16;

function run(cmd: string, args: string[], input?: NodeJS.ReadableStream): { stdout: NodeJS.ReadableStream; done: Promise<void> } {
  const p = spawn(cmd, args, { stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
  let err = '';
  p.stderr!.on('data', (d) => (err += d));
  if (input) input.pipe(p.stdin!);
  const done = new Promise<void>((resolve, reject) => {
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited with ${code}: ${err.trim()}`))));
  });
  return { stdout: p.stdout!, done };
}

/** Dump the database and write an encrypted backup file. Returns its path and size. */
export async function createBackup(databaseUrl: string, key: Buffer, dir: string, pgDump = 'pg_dump'): Promise<{ file: string; bytes: number }> {
  const stamp = new Date().toISOString().replace(/[:]/g, '').replace(/\..+/, 'Z');
  const file = join(dir, `vcp-${stamp}.backup`);
  const tmp = `${file}.partial`;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const out = createWriteStream(tmp, { mode: 0o600 });
  out.write(Buffer.concat([MAGIC, iv]));
  const dump = run(pgDump, ['--format=custom', '--no-password', '--dbname', databaseUrl]);
  await Promise.all([pipeline(dump.stdout, cipher, out, { end: false }), dump.done]);
  await new Promise<void>((resolve, reject) => out.end(cipher.getAuthTag(), (e?: Error | null) => (e ? reject(e) : resolve())));
  await rename(tmp, file);
  return { file, bytes: (await stat(file)).size };
}

/** Decrypt a backup into a stream. Plaintext is only trustworthy once `done` resolves. */
async function decryptStream(file: string, key: Buffer) {
  const size = (await stat(file)).size;
  if (size < HEAD + TAG) throw new Error('not a backup file (too small)');
  const fh = await open(file, 'r');
  const head = Buffer.alloc(HEAD);
  const tag = Buffer.alloc(TAG);
  await fh.read(head, 0, HEAD, 0);
  await fh.read(tag, 0, TAG, size - TAG);
  await fh.close();
  if (!head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('not a backup file (bad header)');
  const d = createDecipheriv('aes-256-gcm', key, head.subarray(MAGIC.length));
  d.setAuthTag(tag);
  const body = createReadStream(file, { start: HEAD, end: size - TAG - 1 });
  return { body, decipher: d };
}

/** Check the backup decrypts and authenticates, and that pg_restore can read its table of contents. */
export async function verifyBackup(file: string, key: Buffer, pgRestore = 'pg_restore'): Promise<{ entries: number; tables: string[] }> {
  // 1. authenticate the whole file before trusting any of it
  {
    const { body, decipher } = await decryptStream(file, key);
    await pipeline(body, decipher, new Writable({ write: (_c, _e, cb) => cb() }));
  }
  // 2. ask pg_restore for the archive's contents
  const { body, decipher } = await decryptStream(file, key);
  const plain = new PassThrough();
  const list = run(pgRestore, ['--list'], plain);
  let text = '';
  list.stdout.on('data', (c) => (text += c));
  await Promise.all([pipeline(body, decipher, plain), list.done]);
  const lines = text.split('\n').filter((l) => /^\d+;/.test(l));
  const tables = lines.map((l) => / TABLE DATA \S+ (\S+) /.exec(l)?.[1]).filter((x): x is string => !!x);
  if (!tables.includes('patients')) throw new Error('backup does not contain the patients table');
  return { entries: lines.length, tables };
}

/**
 * Restore a backup into a database (which should be empty, e.g. a new database for a
 * restore test). The file is authenticated in full before anything is restored.
 */
export async function restoreBackup(file: string, key: Buffer, targetUrl: string, pgRestore = 'pg_restore'): Promise<void> {
  await verifyBackup(file, key, pgRestore);
  const { body, decipher } = await decryptStream(file, key);
  const plain = new PassThrough();
  const r = run(pgRestore, ['--no-owner', '--no-privileges', '--exit-on-error', '--dbname', targetUrl], plain);
  r.stdout.resume();
  await Promise.all([pipeline(body, decipher, plain), r.done]);
}

/** Delete backups older than keepDays, always keeping the newest `keepAtLeast`. */
export async function pruneBackups(dir: string, keepDays: number, keepAtLeast = 3): Promise<string[]> {
  const files = (await readdir(dir)).filter((f) => /^vcp-.*\.backup$/.test(f)).sort();
  const cutoff = Date.now() - keepDays * 86400_000;
  const removable = files.slice(0, Math.max(0, files.length - keepAtLeast));
  const removed: string[] = [];
  for (const f of removable) {
    const p = join(dir, f);
    if ((await stat(p)).mtimeMs < cutoff) {
      await unlink(p);
      removed.push(f);
    }
  }
  return removed;
}
