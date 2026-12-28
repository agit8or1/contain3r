/**
 * Integration-test environment: a fresh PostgreSQL database per test file (created and dropped
 * here), migrated to the latest version, with secrets, backups and files in a temporary
 * directory. Needs the development database server (DEVELOPMENT.md). Without it the suites are
 * skipped with a message, unless CONTAIN3R_REQUIRE_DB=1 (then they fail).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import type { FastifyInstance } from 'fastify';
import { dropDatabase } from '../src/backup.js';
import { buildApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { loadConfig, type Config } from '../src/config.js';
import { createPool, guardPool, type Db } from '../src/db.js';
import { migrateUp } from '../src/migrate.js';
import { CredentialVault, newId } from '../src/secrets.js';

export interface Env {
  cfg: Config;
  db: Db;
  app: FastifyInstance;
  vault: CredentialVault;
  dir: string;
  close: () => Promise<void>;
}

export async function dbAvailable(): Promise<boolean> {
  const base = loadConfig();
  if (!base.db.password) return false;
  const p = guardPool(new pg.Pool({ ...base.db, database: 'contain3r_test', max: 1, connectionTimeoutMillis: 2000 }), 'test probe');
  try {
    await p.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await p.end();
  }
}
export const DB_OK = await dbAvailable();
if (!DB_OK) {
  if (process.env.CONTAIN3R_REQUIRE_DB === '1') throw new Error('PostgreSQL is required for the API tests (CONTAIN3R_REQUIRE_DB=1) but is not reachable.');
  console.warn('API integration tests SKIPPED: the PostgreSQL development server is not reachable (see DEVELOPMENT.md).');
}

export async function createEnv(opts: { migrate?: boolean } = {}): Promise<Env> {
  const base = loadConfig();
  const name = `c3t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const admin = guardPool(new pg.Pool({ ...base.db, database: 'contain3r_test', max: 1 }), 'test admin');
  await admin.query(`CREATE DATABASE ${name}`);
  const dir = mkdtempSync(join(tmpdir(), 'c3api-'));
  const cfg: Config = { ...base, db: { ...base.db, database: name, max: 5 }, secretsDir: join(dir, 'secrets'), backupsDir: join(dir, 'backups'), filesDir: join(dir, 'files'), home: dir };
  const db = createPool(cfg);
  if (opts.migrate !== false) await migrateUp(db);
  const vault = new CredentialVault(cfg.secretsDir);
  const app = await buildApp({ db, config: cfg, vault, version: '0.0.0-test', startedAt: new Date() }, { requestsPerMinute: 100_000 });
  return {
    cfg,
    db,
    app,
    vault,
    dir,
    close: async () => {
      await app.close();
      await db.end();
      await dropDatabase(admin, name);
      await admin.end();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export async function addUser(db: Db, role: 'admin' | 'member', email = `${newId('u').toLowerCase()}@example.test`, password = 'correct horse battery') {
  const id = newId('usr');
  await db.query('INSERT INTO app_user(id, email, display_name, password_hash, role) VALUES ($1,$2,$3,$4,$5)', [id, email, email.split('@')[0], await hashPassword(password), role]);
  return { id, email, password };
}

/** A signed-in HTTP client over app.inject (cookie + CSRF header). */
export class Client {
  cookie = '';
  csrf = '';
  constructor(private app: FastifyInstance) {}
  async login(email: string, password: string) {
    const r = await this.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
    if (r.statusCode !== 200) throw new Error(`login failed ${r.statusCode} ${r.body}`);
    this.cookie = String(r.headers['set-cookie']).split(';')[0]!;
    this.csrf = r.json().csrf;
    return this;
  }
  async req(method: string, url: string, payload?: unknown, opts: { csrf?: boolean } = {}) {
    const headers: Record<string, string> = {};
    if (this.cookie) headers.cookie = this.cookie;
    if (this.csrf && opts.csrf !== false) headers['x-csrf-token'] = this.csrf;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.app.inject({ method: method as any, url, headers, ...(payload !== undefined ? { payload: payload as any } : {}) });
  }
}
