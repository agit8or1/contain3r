/**
 * Accounts and sessions. Argon2id password hashes (OWASP parameters: m=19 MiB, t=2, p=1),
 * random 256-bit session tokens stored only as SHA-256, per-session CSRF token, account lockout
 * after repeated failures.
 */
import { hash, verify } from '@node-rs/argon2';
import { one, type Queryable } from './db.js';
import { sha256, token } from './secrets.js';

export type InstanceRole = 'admin' | 'member';
export type ProjectRole = 'owner' | 'designer' | 'estimator' | 'purchaser' | 'viewer';
export const PROJECT_ROLES: ProjectRole[] = ['owner', 'designer', 'estimator', 'purchaser', 'viewer'];

/** What each project role may do. Admins may do everything (instance administration and recovery). */
export type ProjectAction = 'read' | 'design' | 'manage';
export const PROJECT_PERMISSIONS: Record<ProjectRole, ProjectAction[]> = {
  owner: ['read', 'design', 'manage'],
  designer: ['read', 'design'],
  estimator: ['read'],
  purchaser: ['read'],
  viewer: ['read'],
};

export interface User {
  id: string;
  email: string;
  display_name: string;
  role: InstanceRole;
  /** an administrator set the password: ask the user to choose their own */
  must_change_password?: boolean;
}
export interface Session {
  user: User;
  csrf: string;
  tokenHash: string;
}

const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1, algorithm: 2 as const }; // 2 = Argon2id
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

export function validatePassword(pw: string): string | null {
  if (pw.length < 12) return 'Use at least 12 characters.';
  if (pw.length > 256) return 'Use at most 256 characters.';
  return null;
}
export const hashPassword = (pw: string) => hash(pw, ARGON);
// a fixed hash so unknown accounts take as long as known ones
const DUMMY = hash('not-a-real-password-000', ARGON);

export async function checkLogin(q: Queryable, email: string, password: string): Promise<{ ok: true; user: User } | { ok: false; reason: 'invalid' | 'locked' | 'disabled' }> {
  const u = await one<User & { password_hash: string; disabled_at: Date | null; locked_until: Date | null; failed_logins: number }>(q, 'SELECT * FROM app_user WHERE email = $1', [email.toLowerCase()]);
  if (!u) {
    await verify(await DUMMY, password).catch(() => false);
    return { ok: false, reason: 'invalid' };
  }
  if (u.locked_until && u.locked_until > new Date()) return { ok: false, reason: 'locked' };
  const good = await verify(u.password_hash, password).catch(() => false);
  if (!good) {
    await q.query(
      `UPDATE app_user SET failed_logins = failed_logins + 1,
         locked_until = CASE WHEN failed_logins + 1 >= $2 THEN now() + make_interval(mins => $3) ELSE locked_until END
       WHERE id = $1`,
      [u.id, MAX_FAILED_LOGINS, LOCK_MINUTES],
    );
    return { ok: false, reason: 'invalid' };
  }
  if (u.disabled_at) return { ok: false, reason: 'disabled' };
  await q.query('UPDATE app_user SET failed_logins = 0, locked_until = NULL WHERE id = $1', [u.id]);
  return { ok: true, user: { id: u.id, email: u.email, display_name: u.display_name, role: u.role, must_change_password: !!u.must_change_password } };
}

export async function createSession(q: Queryable, userId: string, hours: number, meta: { ip?: string; ua?: string }) {
  const t = token(32);
  const csrf = token(24);
  await q.query("INSERT INTO app_session(token_sha256, user_id, csrf_token, expires_at, ip, user_agent) VALUES ($1,$2,$3, now() + make_interval(hours => $4), $5, $6)", [sha256(t), userId, csrf, hours, meta.ip ?? null, (meta.ua ?? '').slice(0, 300)]);
  return { token: t, csrf };
}

export async function loadSession(q: Queryable, t: string | undefined): Promise<Session | null> {
  if (!t || t.length > 100) return null;
  const h = sha256(t);
  const r = await one<User & { csrf_token: string; last_seen_at: Date }>(
    q,
    `SELECT u.id, u.email, u.display_name, u.role, u.must_change_password, s.csrf_token, s.last_seen_at FROM app_session s JOIN app_user u ON u.id = s.user_id
     WHERE s.token_sha256 = $1 AND s.expires_at > now() AND u.disabled_at IS NULL`,
    [h],
  );
  if (!r) return null;
  if (Date.now() - r.last_seen_at.getTime() > 60_000) await q.query('UPDATE app_session SET last_seen_at = now() WHERE token_sha256 = $1', [h]);
  return { user: { id: r.id, email: r.email, display_name: r.display_name, role: r.role, must_change_password: !!r.must_change_password }, csrf: r.csrf_token, tokenHash: h };
}

export async function projectRole(q: Queryable, user: User, projectId: string): Promise<ProjectRole | 'admin' | null> {
  const m = await one<{ role: ProjectRole }>(q, 'SELECT role FROM project_member WHERE project_id = $1 AND user_id = $2', [projectId, user.id]);
  if (m) return m.role;
  return user.role === 'admin' ? 'admin' : null;
}
export function may(role: ProjectRole | 'admin' | null, action: ProjectAction): boolean {
  if (!role) return false;
  return role === 'admin' || PROJECT_PERMISSIONS[role].includes(action);
}
