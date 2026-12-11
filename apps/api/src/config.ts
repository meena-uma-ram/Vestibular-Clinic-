export interface Config {
  databaseUrl: string;
  masterKey: Buffer;
  /** previous master keys, accepted only to unwrap data keys during a rotation */
  oldMasterKeys: Buffer[];
  port: number;
  allowSignup: boolean;
  production: boolean;
  anthropicApiKey: string | undefined;
  sessionHours: number;
  /** sign out after this many minutes without activity */
  idleMinutes: number;
  /** built web app to serve (apps/web/dist); unset = API only */
  webDist: string | undefined;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === 'production';
  const databaseUrl = env.DATABASE_URL ?? 'postgres://vcp@localhost:54329/vcp';
  const raw = env.MASTER_KEY;
  let masterKey: Buffer;
  if (raw) {
    masterKey = Buffer.from(raw, 'base64');
    if (masterKey.length !== 32) throw new Error('MASTER_KEY must be 32 bytes, base64-encoded');
  } else if (production) {
    throw new Error('MASTER_KEY is required in production');
  } else {
    // development only: a fixed, publicly known key. Never use with real patient data.
    masterKey = Buffer.alloc(32, 7);
  }
  const oldMasterKeys = (env.MASTER_KEYS_OLD ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const k = Buffer.from(x, 'base64');
      if (k.length !== 32) throw new Error('each MASTER_KEYS_OLD entry must be 32 bytes, base64-encoded');
      return k;
    });
  return {
    databaseUrl,
    masterKey,
    oldMasterKeys,
    port: Number(env.PORT ?? 8787),
    allowSignup: env.ALLOW_SIGNUP === 'true',
    production,
    anthropicApiKey: env.ANTHROPIC_API_KEY || undefined,
    sessionHours: Number(env.SESSION_HOURS ?? 12),
    idleMinutes: Number(env.IDLE_MINUTES ?? 30),
    webDist: env.WEB_DIST || undefined,
  };
}
