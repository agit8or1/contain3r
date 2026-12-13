/**
 * PostgreSQL job queue (ADR 0021): jobs are claimed with FOR UPDATE SKIP LOCKED, retried with
 * exponential backoff, and a job with a unique key is not queued twice while one is pending.
 */
import { hostname } from 'node:os';
import { one, type Db, type Queryable } from './db.js';

export interface Job {
  id: number;
  kind: string;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
}
export type JobHandler = (job: Job) => Promise<unknown>;

export async function enqueue(q: Queryable, kind: string, payload: Record<string, unknown> = {}, opts: { uniqueKey?: string; runAfter?: Date; maxAttempts?: number; createdBy?: string } = {}): Promise<number | null> {
  const r = await one<{ id: number }>(
    q,
    `INSERT INTO job(kind, payload, unique_key, run_after, max_attempts, created_by) VALUES ($1,$2,$3,coalesce($4, now()),$5,$6)
     ON CONFLICT (unique_key) WHERE unique_key IS NOT NULL AND status IN ('queued','running') DO NOTHING RETURNING id`,
    [kind, JSON.stringify(payload), opts.uniqueKey ?? null, opts.runAfter ?? null, opts.maxAttempts ?? 3, opts.createdBy ?? null],
  );
  return r?.id ?? null;
}

export async function claim(db: Db, worker: string, kinds: string[]): Promise<Job | null> {
  return one<Job>(
    db,
    `UPDATE job SET status = 'running', attempts = attempts + 1, locked_by = $1, locked_at = now()
     WHERE id = (SELECT id FROM job WHERE status = 'queued' AND run_after <= now() AND kind = ANY($2) ORDER BY run_after, id FOR UPDATE SKIP LOCKED LIMIT 1)
     RETURNING id, kind, payload, attempts, max_attempts`,
    [worker, kinds],
  );
}

export async function runOne(db: Db, worker: string, handlers: Record<string, JobHandler>): Promise<boolean> {
  const job = await claim(db, worker, Object.keys(handlers));
  if (!job) return false;
  try {
    const result = await handlers[job.kind]!(job);
    await db.query("UPDATE job SET status = 'done', result = $2, finished_at = now(), last_error = NULL WHERE id = $1", [job.id, JSON.stringify(result ?? null)]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const retry = job.attempts < job.max_attempts;
    await db.query(
      `UPDATE job SET status = $2, last_error = $3, locked_by = NULL, finished_at = CASE WHEN $2 = 'failed' THEN now() END,
         run_after = now() + make_interval(secs => $4) WHERE id = $1`,
      [job.id, retry ? 'queued' : 'failed', msg.slice(0, 2000), Math.min(3600, 30 * 2 ** job.attempts)],
    );
  }
  return true;
}

/** Jobs left 'running' by a crashed process go back to the queue. */
export async function recoverStale(db: Db, olderThanMinutes = 30) {
  await db.query("UPDATE job SET status = 'queued', locked_by = NULL WHERE status = 'running' AND locked_at < now() - make_interval(mins => $1)", [olderThanMinutes]);
}

export class Worker {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  readonly id = `${hostname()}:${process.pid}`;
  constructor(
    private db: Db,
    private handlers: Record<string, JobHandler>,
    private intervalMs = 2000,
  ) {}
  start() {
    const tick = async () => {
      if (this.stopped) return;
      try {
        while (!this.stopped && (await runOne(this.db, this.id, this.handlers)));
      } catch (e) {
        console.error('worker:', e);
      }
      if (!this.stopped) this.timer = setTimeout(() => void tick(), this.intervalMs);
    };
    void recoverStale(this.db).then(tick);
  }
  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }
}
