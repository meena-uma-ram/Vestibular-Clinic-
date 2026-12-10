import { loadConfig } from './config.ts';
import { createPool, migrate } from './db.ts';
import { buildApp } from './app.ts';
import { createAssistant } from './assistant.ts';

const config = loadConfig();
if (!process.env.MASTER_KEY) console.warn('⚠ MASTER_KEY not set: using the development key. Do not store real patient data.');
const db = createPool(config.databaseUrl);
await migrate(db);
const assistant = config.anthropicApiKey ? createAssistant(config.anthropicApiKey) : undefined;
const app = await buildApp({ config, db, ...(assistant ? { assistant } : {}) });
await app.listen({ port: config.port, host: config.production ? '0.0.0.0' : '127.0.0.1' });
console.log(`API listening on :${config.port}${assistant ? ' (AI assistant on)' : ''}`);
