import { loadConfig } from './config.ts';
import { createPool, migrate } from './db.ts';
import { buildApp } from './app.ts';
import { createAssistant } from './assistant.ts';

const config = loadConfig();
if (!process.env.MASTER_KEY) console.warn('⚠ MASTER_KEY not set: using the development key. Do not store real patient data.');
const db = createPool(config.databaseUrl);
// Migrations need the owner role; the server itself should run as the restricted app role
// (row-level security). Give MIGRATION_DATABASE_URL for the owner, or SKIP_MIGRATE=true.
if (process.env.SKIP_MIGRATE !== 'true') {
  const owner = process.env.MIGRATION_DATABASE_URL ? createPool(process.env.MIGRATION_DATABASE_URL) : db;
  const applied = await migrate(owner);
  if (applied.length) console.log(`applied migrations: ${applied.join(', ')}`);
  if (owner !== db) await owner.end();
}
const assistant = config.anthropicApiKey ? createAssistant(config.anthropicApiKey) : undefined;
const app = await buildApp({ config, db, ...(assistant ? { assistant } : {}) });
await app.listen({ port: config.port, host: config.production ? '0.0.0.0' : '127.0.0.1' });
console.log(`listening on :${config.port}${config.webDist ? ' (serving the web app)' : ''}${assistant ? ' (AI assistant on)' : ''}`);
for (const sig of ['SIGTERM', 'SIGINT'] as const)
  process.once(sig, async () => {
    await app.close();
    await db.end();
    process.exit(0);
  });
