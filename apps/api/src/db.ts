import pg from 'pg';
import type { Config } from './config.js';

// bigint columns (counts, ids, cents) as numbers; values stay far below 2^53
pg.types.setTypeParser(20, (v) => Number(v));

export type Db = pg.Pool;
export type Tx = pg.PoolClient;
export type Queryable = Db | Tx;

/**
 * An idle client can lose its connection (database restart, administrator command, network).
 * pg reports that as an 'error' event on the pool; without a listener Node would crash the API.
 * The broken client is discarded by the pool; the next query opens a new connection.
 */
export function guardPool<T extends pg.Pool>(pool: T, label: string): T {
  pool.on('error', (e: Error & { code?: string }) => {
    console.warn(`[db] ${label}: idle connection lost (${e.code ?? 'error'}: ${e.message}); it will be replaced`);
  });
  return pool;
}

export function createPool(cfg: Config): Db {
  return guardPool(new pg.Pool({ ...cfg.db, application_name: 'contain3r-api', idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5_000 }), 'pool');
}

/** Run `fn` in a transaction; rolled back if it throws. */
export async function tx<T>(db: Db, fn: (c: Tx) => Promise<T>): Promise<T> {
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export async function one<T = Record<string, unknown>>(q: Queryable, sql: string, params: unknown[] = []): Promise<T | null> {
  const r = await q.query(sql, params);
  return (r.rows[0] as T) ?? null;
}
export async function all<T = Record<string, unknown>>(q: Queryable, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await q.query(sql, params)).rows as T[];
}
