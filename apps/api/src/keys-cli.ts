// Key management. Run as the database owner (not the restricted app role).
//   npm run keys -- status
//   npm run keys -- rewrap                    after setting MASTER_KEY=<new> and MASTER_KEYS_OLD=<old>
//   npm run keys -- rotate-data-key <clinic id | users | all>
//   npm run keys -- prune <clinic id | users | all>     some minutes after rotating
import { loadConfig } from './config.ts';
import { createPool, migrate } from './db.ts';
import { Vault, pgKeyStore } from './crypto.ts';
import { keyStatus, pruneKeys, rewrapAll, rotateDataKey } from './keys.ts';

const [cmd, arg] = process.argv.slice(2);
const config = loadConfig();
const db = createPool(config.databaseUrl);
await migrate(db);
const vault = new Vault(config.masterKey, config.oldMasterKeys, pgKeyStore(db));
try {
  if (cmd === 'status') {
    const s = await keyStatus(db);
    const name = (scope: string) => (scope === 'users' ? 'users (sign-in secrets)' : (s.clinics.find((c) => c.id === scope)?.name ?? scope));
    console.log(`current master key: ${vault.masterId}`);
    for (const k of s.keys) console.log(`key   ${name(k.scope)} v${k.version}, wrapped by ${k.master_id}${k.master_id === vault.masterId ? '' : '  <- run rewrap'}`);
    for (const v of s.values) console.log(`data  ${name(v.scope)}  ${v.table}.${v.column}  ${v.keyVersion ? `key v${v.keyVersion}` : 'legacy v1'}: ${v.n}`);
  } else if (cmd === 'rewrap') {
    console.log(`re-wrapped ${await rewrapAll(db, vault)} data keys with master key ${vault.masterId}`);
  } else if ((cmd === 'rotate-data-key' || cmd === 'prune') && arg) {
    const scopes = arg === 'all' ? ['users', ...(await db.query<{ id: string }>('select id from clinics')).rows.map((r) => r.id)] : [arg];
    for (const scope of scopes) {
      if (cmd === 'prune') {
        const r = await pruneKeys(db, scope);
        console.log(`${scope}: removed ${r.removed.map((v) => `v${v}`).join(', ') || 'nothing'}${r.inUse.length ? `; still in use: ${r.inUse.map((v) => `v${v}`).join(', ')} (rotate again)` : ''}`);
      } else {
        const r = await rotateDataKey(db, vault, scope);
        console.log(`${scope}: now on key v${r.version}, re-encrypted ${r.reencrypted} values. Run prune in 10 minutes.`);
      }
    }
  } else {
    console.log('usage: npm run keys -- status | rewrap | rotate-data-key <scope> | prune <scope>   (scope: clinic id, users or all)');
    process.exitCode = 2;
  }
} finally {
  await db.end();
}
