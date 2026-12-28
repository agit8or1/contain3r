/**
 * Backups (ADR 0021): pg_dump (custom format) plus uploaded files (content-addressed copies) and a
 * manifest of row counts, per-project revision hashes and file hashes. `verifyBackup` restores
 * the dump into a scratch database and compares the manifest: a backup counts as good only after
 * that check passes. Backups live in CONTAIN3R_HOME/backups, outside the web directory.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import type { Config } from './config.js';
import { all, guardPool, one, type Db, type Queryable } from './db.js';
import { newId } from './secrets.js';

const run = promisify(execFile);

export interface Manifest {
  schemaVersion: number;
  tables: Record<string, number>;
  /** project id → sha256 over "rev:doc_sha256" lines in revision order */
  projects: Record<string, string>;
  files: Record<string, string>; // stored_file id → sha256
}

const sha = (b: string | Buffer) => createHash('sha256').update(b).digest('hex');

export async function computeManifest(q: Queryable): Promise<Manifest> {
  const tables = await all<{ tablename: string }>(q, "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename");
  const counts: Record<string, number> = {};
  for (const t of tables) counts[t.tablename] = (await one<{ n: number }>(q, `SELECT count(*)::int AS n FROM "${t.tablename.replace(/"/g, '')}"`))!.n;
  const revs = await all<{ project_id: string; rev: number; doc_sha256: string }>(q, 'SELECT project_id, rev, doc_sha256 FROM design_revision ORDER BY project_id, rev');
  const projects: Record<string, string[]> = {};
  for (const r of revs) (projects[r.project_id] ??= []).push(`${r.rev}:${r.doc_sha256}`);
  const files = await all<{ id: string; sha256: string }>(q, 'SELECT id, sha256 FROM stored_file ORDER BY id');
  const v = await one<{ v: number }>(q, 'SELECT coalesce(max(version), 0)::int AS v FROM schema_migrations');
  return {
    schemaVersion: v?.v ?? 0,
    tables: counts,
    projects: Object.fromEntries(Object.entries(projects).map(([k, l]) => [k, sha(l.join('\n'))])),
    files: Object.fromEntries(files.map((f) => [f.id, f.sha256])),
  };
}

function pgEnv(cfg: Config) {
  return { ...process.env, PGPASSWORD: cfg.db.password, ...(cfg.pgLibPath ? { LD_LIBRARY_PATH: cfg.pgLibPath } : {}) };
}
const connArgs = (cfg: Config, db: string) => ['-h', cfg.db.host, '-p', String(cfg.db.port), '-U', cfg.db.user, '-d', db];

export async function createBackup(db: Db, cfg: Config): Promise<{ id: string; file: string; bytes: number; sha256: string; manifest: Manifest }> {
  const id = newId('bk');
  await mkdir(join(cfg.backupsDir, 'files'), { recursive: true, mode: 0o700 });
  await db.query("INSERT INTO backup_run(id, status) VALUES ($1, 'running')", [id]);
  try {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `contain3r-${cfg.db.database}-${stamp}.dump`;
    const file = join(cfg.backupsDir, fileName);
    // the manifest and the dump read the same exported snapshot, so concurrent writes cannot make them differ
    const c = await db.connect();
    let manifest: Manifest;
    try {
      await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const snap = (await c.query('SELECT pg_export_snapshot() AS s')).rows[0].s as string;
      manifest = await computeManifest(c);
      await run(join(cfg.pgBin, 'pg_dump'), [...connArgs(cfg, cfg.db.database), '-Fc', '--no-owner', `--snapshot=${snap}`, '-f', file], { env: pgEnv(cfg), maxBuffer: 1 << 24 });
      await c.query('COMMIT');
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      c.release();
    }
    for (const [, h] of Object.entries(manifest.files)) {
      const src = join(cfg.filesDir, h.slice(0, 2), h);
      const dst = join(cfg.backupsDir, 'files', h);
      // a missing or damaged copy is (re)made from the original
      if (existsSync(src) && (!existsSync(dst) || sha(await readFile(dst)) !== h)) await copyFile(src, dst);
    }
    const buf = await readFile(file);
    const out = { id, file, bytes: buf.length, sha256: sha(buf), manifest };
    await writeFile(file + '.manifest.json', JSON.stringify({ id, createdAt: new Date().toISOString(), sha256: out.sha256, bytes: out.bytes, manifest }, null, 2), { mode: 0o600 });
    await db.query("UPDATE backup_run SET status = 'ok', finished_at = now(), file_name = $2, bytes = $3, sha256 = $4, manifest = $5 WHERE id = $1", [id, fileName, out.bytes, out.sha256, JSON.stringify(manifest)]);
    return out;
  } catch (e) {
    await db.query("UPDATE backup_run SET status = 'failed', finished_at = now(), error = $2 WHERE id = $1", [id, String((e as Error).message).slice(0, 2000)]);
    throw e;
  }
}

export interface VerifyResult {
  ok: boolean;
  differences: string[];
}

export function compareManifests(a: Manifest, b: Manifest): string[] {
  const d: string[] = [];
  if (a.schemaVersion !== b.schemaVersion) d.push(`schema version ${a.schemaVersion} ≠ ${b.schemaVersion}`);
  for (const k of new Set([...Object.keys(a.tables), ...Object.keys(b.tables)])) {
    // backup_run changes while the backup itself runs; it is not project data
    if (k === 'backup_run') continue;
    if (a.tables[k] !== b.tables[k]) d.push(`table ${k}: ${a.tables[k] ?? 'missing'} rows ≠ ${b.tables[k] ?? 'missing'}`);
  }
  for (const k of new Set([...Object.keys(a.projects), ...Object.keys(b.projects)])) if (a.projects[k] !== b.projects[k]) d.push(`project ${k}: revision hashes differ`);
  for (const k of new Set([...Object.keys(a.files), ...Object.keys(b.files)])) if (a.files[k] !== b.files[k]) d.push(`file ${k}: hash differs`);
  return d;
}

/** Prefix of the scratch databases restore tests create for one source database (lower-case, ≤ 31 chars). */
export function scratchPrefix(cfg: Config): string {
  return `contain3r_restore_${createHash('sha256').update(cfg.db.database).digest('hex').slice(0, 8)}_`;
}

/**
 * Drop a database made here. PostgreSQL's own cleaning (autovacuum) may be in it for a moment, and only a
 * superuser may end that: refused then, and right a little later.
 */
export async function dropDatabase(db: Pick<Db, 'query'>, name: string, waitMs = 250): Promise<void> {
  for (let tries = 1; ; tries++) {
    try {
      await db.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      return;
    } catch (e) {
      // 42501: may not end the process; 55006: still in use
      if (tries >= 20 || !['42501', '55006'].includes((e as { code?: string }).code ?? '')) throw e;
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}

/** Restore a backup into a scratch database, compare its manifest, check file copies, drop the scratch database. */
export async function verifyBackup(db: Db, cfg: Config, fileName: string): Promise<VerifyResult> {
  const file = join(cfg.backupsDir, fileName);
  const meta = JSON.parse(await readFile(file + '.manifest.json', 'utf8')) as { sha256: string; manifest: Manifest; id: string };
  const differences: string[] = [];
  if (sha(await readFile(file)) !== meta.sha256) differences.push('dump file checksum differs from the manifest');
  const scratch = `${scratchPrefix(cfg)}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  await db.query(`CREATE DATABASE ${scratch}`);
  try {
    await run(join(cfg.pgBin, 'pg_restore'), [...connArgs(cfg, scratch), '--no-owner', '--exit-on-error', file], { env: pgEnv(cfg), maxBuffer: 1 << 24 });
    const p = guardPool(new pg.Pool({ ...cfg.db, database: scratch, max: 2 }), 'restore check');
    try {
      differences.push(...compareManifests(meta.manifest, await computeManifest(p)));
    } finally {
      await p.end();
    }
    for (const [id, h] of Object.entries(meta.manifest.files)) {
      const f = join(cfg.backupsDir, 'files', h);
      if (!existsSync(f)) differences.push(`file ${id}: copy missing from backup`);
      else if (sha(await readFile(f)) !== h) differences.push(`file ${id}: copy is corrupt`);
    }
  } finally {
    await dropDatabase(db, scratch);
  }
  const ok = differences.length === 0;
  if (ok) await db.query('UPDATE backup_run SET verified_at = now() WHERE file_name = $1', [fileName]);
  return { ok, differences };
}

/** Keep the newest `keep` good backups; delete older dump files (file copies are shared and kept). */
export async function pruneBackups(cfg: Config, keep = cfg.backupKeep): Promise<string[]> {
  const dumps = (await readdir(cfg.backupsDir).catch(() => [] as string[])).filter((f) => f.endsWith('.dump')).sort().reverse();
  const removed: string[] = [];
  for (const f of dumps.slice(keep)) {
    await rm(join(cfg.backupsDir, f), { force: true });
    await rm(join(cfg.backupsDir, f + '.manifest.json'), { force: true });
    removed.push(f);
  }
  return removed;
}

export async function backupDirBytes(cfg: Config): Promise<number> {
  let n = 0;
  for (const f of await readdir(cfg.backupsDir).catch(() => [] as string[])) {
    const s = await stat(join(cfg.backupsDir, f)).catch(() => null);
    if (s?.isFile()) n += s.size;
  }
  return n;
}
