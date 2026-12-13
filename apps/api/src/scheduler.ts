/**
 * Background work: job handlers and the periodic scheduler (daily verified backups, authorised
 * supplier refreshes at their configured interval, session cleanup).
 */
import type { Config } from './config.js';
import { all, one, type Db } from './db.js';
import { createBackup, pruneBackups, verifyBackup } from './backup.js';
import { enqueue, type JobHandler } from './jobs.js';
import type { CredentialVault } from './secrets.js';
import { runSync } from './suppliers/sync.js';
import { adapterByKey } from './suppliers/registry.js';

export function jobHandlers(db: Db, cfg: Config, vault: CredentialVault): Record<string, JobHandler> {
  return {
    backup: async (job) => {
      const b = await createBackup(db, cfg);
      const fileName = b.file.split('/').pop()!;
      const v = job.payload.verify === false ? null : await verifyBackup(db, cfg, fileName);
      if (v && !v.ok) throw new Error(`restore test failed: ${v.differences.slice(0, 5).join('; ')}`);
      const pruned = await pruneBackups(cfg);
      return { file: fileName, bytes: b.bytes, sha256: b.sha256, verified: v?.ok ?? false, pruned };
    },
    'supplier-sync': async (job) => {
      const r = await runSync(db, vault, String(job.payload.integrationId));
      return { runId: r.runId, status: r.status, productsSeen: r.productsSeen, message: r.message };
    },
    'cleanup-sessions': async () => {
      const r = await db.query('DELETE FROM app_session WHERE expires_at < now()');
      return { removed: r.rowCount };
    },
  };
}

/** Queue what is due. Unique keys prevent duplicates across restarts and processes. */
export async function scheduleDue(db: Db, now = new Date()): Promise<string[]> {
  const queued: string[] = [];
  const last = await one<{ finished_at: Date | null }>(db, "SELECT max(finished_at) AS finished_at FROM backup_run WHERE status = 'ok' AND verified_at IS NOT NULL");
  if (!last?.finished_at || now.getTime() - last.finished_at.getTime() > 24 * 3600_000) {
    if (await enqueue(db, 'backup', { verify: true, scheduled: true }, { uniqueKey: 'backup', maxAttempts: 2 })) queued.push('backup');
  }
  const due = await all<{ id: string; adapter: string; refresh_interval_hours: number; last: Date | null }>(
    db,
    `SELECT i.id, i.adapter, i.refresh_interval_hours, (SELECT max(started_at) FROM sync_run r WHERE r.integration_id = i.id) AS last
     FROM integration i WHERE i.enabled AND i.refresh_interval_hours IS NOT NULL`,
  );
  for (const i of due) {
    if (!adapterByKey(i.adapter)?.schedulable) continue;
    if (i.last && now.getTime() - i.last.getTime() < i.refresh_interval_hours * 3600_000) continue;
    if (await enqueue(db, 'supplier-sync', { integrationId: i.id, scheduled: true }, { uniqueKey: `sync:${i.id}`, maxAttempts: 1 })) queued.push(`sync:${i.id}`);
  }
  if (await enqueue(db, 'cleanup-sessions', {}, { uniqueKey: 'cleanup-sessions', maxAttempts: 1 })) queued.push('cleanup-sessions');
  return queued;
}
