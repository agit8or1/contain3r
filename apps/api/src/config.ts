/**
 * Configuration. Everything private lives under CONTAIN3R_HOME (default ~/contain3r-data), outside
 * the repository and the web directory (ADR 0021):
 *   api.json           settings (below); optional
 *   secrets/           db-app.pw, credentials.key (created on first use, mode 600)
 *   backups/           pg_dump files and manifests
 *   files/             uploaded files (spec PDFs, quotes, imports), by sha256
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export interface Config {
  home: string;
  host: string;
  port: number;
  /** public path prefix the reverse proxy forwards (nginx: location /api/) */
  basePath: string;
  db: { host: string; port: number; database: string; user: string; password: string; max: number };
  secretsDir: string;
  backupsDir: string;
  filesDir: string;
  /** directory with pg_dump / pg_restore / psql (Debian: /usr/lib/postgresql/17/bin) */
  pgBin: string;
  /** extra library path for an extracted PostgreSQL (development instance only) */
  pgLibPath: string | null;
  sessionHours: number;
  /** Secure cookies; on by default, off for plain-HTTP LAN development */
  secureCookies: boolean;
  backupKeep: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env, overrides: Partial<Config> & { database?: string } = {}): Config {
  const home = env.CONTAIN3R_HOME ?? join(homedir(), 'contain3r-data');
  const file = join(home, 'api.json');
  const j = (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const secretsDir = j.secretsDir ?? join(home, 'secrets');
  const pwFile = j.db?.passwordFile ?? join(secretsDir, 'db-app.pw');
  const password = env.CONTAIN3R_DB_PASSWORD ?? (existsSync(pwFile) ? readFileSync(pwFile, 'utf8').trim() : '');
  const cfg: Config = {
    home,
    host: env.CONTAIN3R_API_HOST ?? j.host ?? '127.0.0.1',
    port: Number(env.CONTAIN3R_API_PORT ?? j.port ?? 8787),
    basePath: j.basePath ?? '/api',
    db: {
      host: j.db?.host ?? '127.0.0.1',
      port: Number(j.db?.port ?? 5432),
      database: overrides.database ?? env.CONTAIN3R_DB ?? j.db?.database ?? 'contain3r',
      user: j.db?.user ?? 'contain3r_app',
      password,
      max: Number(j.db?.max ?? 10),
    },
    secretsDir,
    backupsDir: j.backupsDir ?? join(home, 'backups'),
    filesDir: j.filesDir ?? join(home, 'files'),
    pgBin: j.pgBin ?? (existsSync(join(homedir(), 'pg/root/usr/lib/postgresql/17/bin')) ? join(homedir(), 'pg/root/usr/lib/postgresql/17/bin') : '/usr/lib/postgresql/17/bin'),
    // an explicit null in api.json (system PostgreSQL) must not fall back to the extracted copy
    pgLibPath: 'pgLibPath' in j ? j.pgLibPath : (existsSync(join(homedir(), 'pg/root/usr/lib/x86_64-linux-gnu')) ? join(homedir(), 'pg/root/usr/lib/x86_64-linux-gnu') : null),
    sessionHours: Number(j.sessionHours ?? 12),
    secureCookies: env.CONTAIN3R_SECURE_COOKIES ? env.CONTAIN3R_SECURE_COOKIES !== '0' : (j.secureCookies ?? true),
    backupKeep: Number(j.backupKeep ?? 14),
  };
  return { ...cfg, ...overrides, db: { ...cfg.db, ...(overrides.db ?? {}) } };
}
