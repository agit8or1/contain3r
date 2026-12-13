import type { Queryable } from './db.js';

/** Append an audit record (the table is append-only by trigger). Never put secrets in `detail`. */
export async function audit(q: Queryable, e: { userId?: string | null; ip?: string | null; action: string; subject: string; projectId?: string | null; detail?: unknown }) {
  await q.query('INSERT INTO audit_log(user_id, ip, action, subject, project_id, detail) VALUES ($1,$2,$3,$4,$5,$6)', [e.userId ?? null, e.ip ?? null, e.action, e.subject, e.projectId ?? null, e.detail === undefined ? null : JSON.stringify(e.detail)]);
}
