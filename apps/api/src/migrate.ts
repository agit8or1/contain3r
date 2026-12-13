/**
 * Versioned SQL migrations (ADR 0021): migrations/NNNN_name.up.sql and NNNN_name.down.sql.
 * Each runs in its own transaction and is recorded with the checksum of its up file; an
 * applied migration whose file has changed is refused.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tx, type Db } from './db.js';

export interface Migration {
  version: number;
  name: string;
  up: string;
  down: string;
  checksum: string;
}

export function migrationsDir(): string {
  // works from src/ (tests, tsx) and from dist/ (bundled)
  const here = dirname(fileURLToPath(import.meta.url));
  for (const c of [join(here, '../migrations'), join(here, 'migrations'), resolve(here, '../../migrations')]) {
    try {
      if (readdirSync(c).some((f) => f.endsWith('.up.sql'))) return c;
    } catch {
      /* try next */
    }
  }
  throw new Error('migrations directory not found');
}

export function loadMigrations(dir = migrationsDir()): Migration[] {
  const files = readdirSync(dir);
  const ups = files.filter((f) => /^\d{4}_[a-z0-9_]+\.up\.sql$/.test(f)).sort();
  return ups.map((f, i) => {
    const version = Number(f.slice(0, 4));
    if (version !== i + 1) throw new Error(`migration numbering gap at ${f}`);
    const base = f.replace(/\.up\.sql$/, '');
    const downFile = `${base}.down.sql`;
    if (!files.includes(downFile)) throw new Error(`missing ${downFile}`);
    const up = readFileSync(join(dir, f), 'utf8');
    return { version, name: base.slice(5), up, down: readFileSync(join(dir, downFile), 'utf8'), checksum: createHash('sha256').update(up).digest('hex') };
  });
}

async function ensureTable(db: Db) {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version integer PRIMARY KEY, name text NOT NULL, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
}

export async function migrationStatus(db: Db, ms = loadMigrations()) {
  await ensureTable(db);
  const applied = (await db.query('SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version')).rows as { version: number; name: string; checksum: string; applied_at: Date }[];
  for (const a of applied) {
    const m = ms.find((x) => x.version === a.version);
    if (!m) throw new Error(`database has migration ${a.version} (${a.name}) that this code does not know: the code is older than the database`);
    if (m.checksum !== a.checksum) throw new Error(`migration ${a.version} (${a.name}) was changed after it was applied; add a new migration instead`);
  }
  return { current: applied.at(-1)?.version ?? 0, latest: ms.at(-1)?.version ?? 0, applied, pending: ms.filter((m) => !applied.some((a) => a.version === m.version)) };
}

export async function migrateUp(db: Db, opts: { to?: number; ms?: Migration[] } = {}): Promise<number[]> {
  const ms = opts.ms ?? loadMigrations();
  const st = await migrationStatus(db, ms);
  const done: number[] = [];
  for (const m of st.pending) {
    if (opts.to !== undefined && m.version > opts.to) break;
    await tx(db, async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(727274)');
      await c.query(m.up);
      await c.query('INSERT INTO schema_migrations(version, name, checksum) VALUES ($1,$2,$3)', [m.version, m.name, m.checksum]);
    });
    done.push(m.version);
  }
  return done;
}

export async function migrateDown(db: Db, opts: { to?: number; steps?: number; ms?: Migration[] } = {}): Promise<number[]> {
  const ms = opts.ms ?? loadMigrations();
  const st = await migrationStatus(db, ms);
  const target = opts.to ?? Math.max(0, st.current - (opts.steps ?? 1));
  const done: number[] = [];
  for (const a of [...st.applied].reverse()) {
    if (a.version <= target) break;
    const m = ms.find((x) => x.version === a.version)!;
    await tx(db, async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(727274)');
      await c.query(m.down);
      await c.query('DELETE FROM schema_migrations WHERE version = $1', [m.version]);
    });
    done.push(m.version);
  }
  return done;
}
