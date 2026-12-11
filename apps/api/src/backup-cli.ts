// Encrypted backups. Run as a database role that bypasses row-level security (the owner
// with BYPASSRLS, or a superuser): pg_dump refuses tables whose policies would hide rows.
//   npm run backup                        dump, encrypt, write to BACKUP_DIR, prune old ones
//   npm run backup -- verify <file>       decrypt, authenticate and list the archive
//   npm run backup -- restore <file> <database url>   restore into an empty database
// Environment: DATABASE_URL, BACKUP_KEY (32 bytes, base64), BACKUP_DIR (default ./backups),
// BACKUP_KEEP_DAYS (default 35).
import { mkdir } from 'node:fs/promises';
import { createBackup, pruneBackups, restoreBackup, verifyBackup } from './backup.ts';

const env = process.env;
const key = Buffer.from(env.BACKUP_KEY ?? '', 'base64');
if (key.length !== 32) {
  console.error('BACKUP_KEY must be 32 bytes, base64-encoded. Generate one with:\n  node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))"');
  process.exit(2);
}
const [cmd, file, target] = process.argv.slice(2);
if (!cmd || cmd === 'create') {
  const dir = env.BACKUP_DIR ?? 'backups';
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const b = await createBackup(env.DATABASE_URL ?? 'postgres://vcp@localhost:54329/vcp', key, dir);
  const v = await verifyBackup(b.file, key);
  const removed = await pruneBackups(dir, Number(env.BACKUP_KEEP_DAYS ?? 35));
  console.log(`backup ${b.file} (${(b.bytes / 1024).toFixed(0)} KiB, ${v.entries} archive entries, verified)${removed.length ? `; removed ${removed.length} old backup(s)` : ''}`);
} else if (cmd === 'verify' && file) {
  const v = await verifyBackup(file, key);
  console.log(`OK: ${file} decrypts, authenticates and lists ${v.entries} entries (${v.tables.length} tables with data)`);
} else if (cmd === 'restore' && file && target) {
  await restoreBackup(file, key, target);
  console.log(`restored ${file} into ${target.replace(/:[^:@/]*@/, ':***@')}`);
} else {
  console.error('usage: npm run backup [-- verify <file> | -- restore <file> <database url>]');
  process.exit(2);
}
