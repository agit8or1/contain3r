import { statfs } from 'node:fs/promises';
import { cpus, freemem, loadavg, totalmem, uptime } from 'node:os';
import { z } from 'zod';
import { audit } from '../audit.js';
import { backupDirBytes } from '../backup.js';
import { all, one } from '../db.js';
import { ADMIN, PUBLIC, type RouteDef } from '../http.js';
import { enqueue } from '../jobs.js';
import { migrationStatus } from '../migrate.js';

async function disk(path: string) {
  try {
    const s = await statfs(path);
    return { path, totalBytes: s.blocks * s.bsize, freeBytes: s.bavail * s.bsize };
  } catch {
    return { path, totalBytes: null, freeBytes: null };
  }
}

/** Thresholds for capacity warnings (reported, never acted on automatically). */
export function capacityWarnings(h: { memory: { totalBytes: number; availableBytes: number }; load: number[]; cpus: number; disks: { path: string; totalBytes: number | null; freeBytes: number | null }[]; lastBackup: { status: string; finished_at: Date | null; verified_at: Date | null } | null }, now = Date.now()): string[] {
  const w: string[] = [];
  if (h.memory.availableBytes / h.memory.totalBytes < 0.1) w.push('Less than 10% of memory is available.');
  if ((h.load[1] ?? 0) > h.cpus * 0.9) w.push('Five-minute load is above 90% of the CPU count.');
  for (const d of h.disks) if (d.totalBytes && d.freeBytes !== null && d.freeBytes / d.totalBytes < 0.15) w.push(`Less than 15% free disk space at ${d.path}.`);
  if (!h.lastBackup) w.push('No backup has been made yet.');
  else if (h.lastBackup.status !== 'ok') w.push('The last backup failed.');
  else if (!h.lastBackup.verified_at) w.push('The last backup has not passed a restore test.');
  else if (h.lastBackup.finished_at && now - h.lastBackup.finished_at.getTime() > 36 * 3600_000) w.push('The last good backup is more than 36 hours old.');
  return w;
}

export const adminRoutes: RouteDef<any, any>[] = [ // eslint-disable-line @typescript-eslint/no-explicit-any
  {
    method: 'GET',
    url: '/api/health',
    access: PUBLIC,
    summary: 'Service health: version, database reachability and schema version',
    handler: async ({ deps }) => {
      try {
        const st = await migrationStatus(deps.db);
        return { status: st.current === st.latest ? 'ok' : 'migrations-pending', version: deps.version, schemaVersion: st.current, schemaLatest: st.latest, database: 'ok' };
      } catch (e) {
        return { status: 'degraded', version: deps.version, schemaVersion: null, database: 'unavailable', error: (e as Error).message.slice(0, 200) };
      }
    },
  },
  {
    method: 'GET',
    url: '/api/admin/health',
    access: ADMIN,
    summary: 'Resource monitoring: memory, load, disk, database, jobs, backups, with capacity warnings',
    handler: async ({ deps }) => {
      const { db, config } = deps;
      const mem = process.memoryUsage();
      const dbInfo = await one<{ version: string; bytes: number; connections: number }>(
        db,
        "SELECT version() AS version, pg_database_size(current_database()) AS bytes, (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database()) AS connections",
      );
      const jobs = await all<{ status: string; n: number }>(db, 'SELECT status, count(*)::int AS n FROM job GROUP BY status');
      const lastBackup = await one<{ status: string; finished_at: Date | null; verified_at: Date | null; bytes: number | null; file_name: string | null }>(db, 'SELECT status, finished_at, verified_at, bytes, file_name FROM backup_run ORDER BY started_at DESC LIMIT 1');
      const h = {
        version: deps.version,
        uptimeS: Math.round((Date.now() - deps.startedAt.getTime()) / 1000),
        hostUptimeS: Math.round(uptime()),
        cpus: cpus().length,
        load: loadavg().map((x) => Math.round(x * 100) / 100),
        memory: { totalBytes: totalmem(), availableBytes: freemem(), processRssBytes: mem.rss, heapUsedBytes: mem.heapUsed },
        disks: await Promise.all([disk(config.home), disk(config.backupsDir)]),
        database: dbInfo,
        schema: await migrationStatus(db).then((s) => ({ current: s.current, latest: s.latest })),
        jobs: Object.fromEntries(jobs.map((j) => [j.status, j.n])),
        lastBackup,
        backupBytes: await backupDirBytes(config),
      };
      return { ...h, warnings: capacityWarnings(h) };
    },
  },
  {
    method: 'GET',
    url: '/api/admin/audit',
    access: ADMIN,
    summary: 'Audit log (newest first)',
    query: z.object({ limit: z.coerce.number().int().min(1).max(500).default(100), before: z.coerce.number().int().optional(), projectId: z.string().optional() }),
    handler: async ({ deps, query }) =>
      all(deps.db, 'SELECT * FROM audit_log WHERE ($1::bigint IS NULL OR id < $1) AND ($2::text IS NULL OR project_id = $2) ORDER BY id DESC LIMIT $3', [query.before ?? null, query.projectId ?? null, query.limit]),
  },
  {
    method: 'GET',
    url: '/api/admin/jobs',
    access: ADMIN,
    summary: 'Recent background jobs',
    handler: async ({ deps }) => all(deps.db, 'SELECT id, kind, status, attempts, max_attempts, run_after, created_at, finished_at, last_error, result FROM job ORDER BY id DESC LIMIT 100'),
  },
  {
    method: 'GET',
    url: '/api/admin/backups',
    access: ADMIN,
    summary: 'Backups with their restore-test status',
    handler: async ({ deps }) => all(deps.db, 'SELECT id, started_at, finished_at, status, file_name, bytes, sha256, verified_at, error FROM backup_run ORDER BY started_at DESC LIMIT 50'),
  },
  {
    method: 'POST',
    url: '/api/admin/backups',
    access: ADMIN,
    summary: 'Queue a backup now (followed by a restore test)',
    handler: async (ctx) => {
      const id = await enqueue(ctx.deps.db, 'backup', { verify: true }, { uniqueKey: 'backup', createdBy: ctx.user.id, maxAttempts: 2 });
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'backup.requested', subject: `job:${id ?? 'already-queued'}` });
      return { jobId: id, alreadyQueued: id === null };
    },
  },
];
