import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { audit } from '../audit.js';
import { checkLogin, createSession, hashPassword, validatePassword } from '../auth.js';
import { one, tx } from '../db.js';
import { ADMIN, COOKIE, HttpError, PUBLIC, USER, type Ctx, type RouteDef } from '../http.js';
import { newId, safeEqual, sha256 } from '../secrets.js';

const email = z.string().trim().toLowerCase().email().max(200);

function setCookie(ctx: Ctx<unknown, unknown>, value: string, maxAgeS: number) {
  const c = ctx.deps.config;
  ctx.reply.header('set-cookie', `${COOKIE}=${encodeURIComponent(value)}; Path=${c.basePath}; HttpOnly; SameSite=Strict; Max-Age=${maxAgeS}${c.secureCookies ? '; Secure' : ''}`);
}

// simple in-memory limiter for sign-in attempts per IP (account lockout is in auth.ts)
const attempts = new Map<string, number[]>();
export function loginRateLimited(ip: string, now = Date.now(), max = 10, windowMs = 60_000): boolean {
  const l = (attempts.get(ip) ?? []).filter((t) => now - t < windowMs);
  l.push(now);
  attempts.set(ip, l);
  return l.length > max;
}
export const resetLoginLimiter = () => attempts.clear();

export const SETUP_TOKEN_FILE = 'setup-token';

/** Loopback and private-network clients (RFC 1918, unique-local, link-local) may set up without the token. */
export function onLocalNetwork(ip: string | undefined): boolean {
  if (!ip) return false;
  const a = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (a === '::1' || /^127\./.test(a) || /^10\./.test(a) || /^192\.168\./.test(a) || /^169\.254\./.test(a)) return true;
  const m = /^172\.(\d+)\./.exec(a);
  if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true;
  return /^f[cd][0-9a-f]{2}:/i.test(a) || /^fe[89ab][0-9a-f]:/i.test(a);
}

export const authRoutes: RouteDef<any, any>[] = [ // eslint-disable-line @typescript-eslint/no-explicit-any
  {
    method: 'GET',
    url: '/api/auth/setup',
    access: PUBLIC,
    summary: 'Whether the first administrator still has to be created, and whether this client needs the setup token',
    handler: async ({ deps, ip }) => {
      const needsSetup = (await one<{ n: number }>(deps.db, 'SELECT count(*)::int AS n FROM app_user'))!.n === 0;
      return needsSetup ? { needsSetup, tokenRequired: !onLocalNetwork(ip) } : { needsSetup };
    },
  },
  {
    method: 'POST',
    url: '/api/auth/setup',
    access: PUBLIC,
    summary: 'Create the first administrator while no account exists (from the local network directly; from a public address only with the one-time setup token)',
    body: z.object({ setupToken: z.string().max(200).optional(), email, displayName: z.string().trim().min(1).max(120), password: z.string() }),
    handler: async (ctx) => {
      const { deps, body } = ctx;
      const file = join(deps.config.secretsDir, SETUP_TOKEN_FILE);
      if (!onLocalNetwork(ctx.ip)) {
        // a server reachable from the internet must not hand its first administrator account to whoever arrives first
        const expected = existsSync(file) ? readFileSync(file, 'utf8').trim() : '';
        if (!expected || !body.setupToken || !safeEqual(sha256(body.setupToken), sha256(expected))) throw new HttpError(403, 'Setup from a public address needs the one-time setup token from the server.');
      }
      const bad = validatePassword(body.password);
      if (bad) throw new HttpError(400, bad);
      const hashv = await hashPassword(body.password);
      const id = newId('usr');
      await tx(deps.db, async (c) => {
        await c.query('LOCK TABLE app_user IN EXCLUSIVE MODE');
        if ((await one<{ n: number }>(c, 'SELECT count(*)::int AS n FROM app_user'))!.n > 0) throw new HttpError(409, 'Setup is already complete.');
        await c.query("INSERT INTO app_user(id, email, display_name, password_hash, role) VALUES ($1,$2,$3,$4,'admin')", [id, body.email, body.displayName, hashv]);
        await audit(c, { userId: id, ip: ctx.ip, action: 'setup.admin-created', subject: `user:${id}` });
      });
      rmSync(file, { force: true });
      return { id };
    },
  },
  {
    method: 'POST',
    url: '/api/auth/login',
    access: PUBLIC,
    summary: 'Sign in; sets an HttpOnly session cookie and returns the CSRF token',
    body: z.object({ email, password: z.string().max(256) }),
    handler: async (ctx) => {
      const { deps, body } = ctx;
      if (loginRateLimited(ctx.ip)) throw new HttpError(429, 'Too many sign-in attempts. Wait a minute.');
      const r = await checkLogin(deps.db, body.email, body.password);
      if (!r.ok) {
        await audit(deps.db, { ip: ctx.ip, action: 'auth.login-failed', subject: `email:${sha256(body.email).slice(0, 16)}`, detail: { reason: r.reason } });
        throw new HttpError(401, r.reason === 'locked' ? 'Too many failed attempts; the account is locked for 15 minutes.' : 'Wrong email or password.');
      }
      const s = await createSession(deps.db, r.user.id, deps.config.sessionHours, { ip: ctx.ip, ua: ctx.req.headers['user-agent'] });
      setCookie(ctx, s.token, deps.config.sessionHours * 3600);
      await audit(deps.db, { userId: r.user.id, ip: ctx.ip, action: 'auth.login', subject: `user:${r.user.id}` });
      return { user: r.user, csrf: s.csrf };
    },
  },
  {
    method: 'POST',
    url: '/api/auth/logout',
    access: USER,
    summary: 'Sign out (ends this session)',
    handler: async (ctx) => {
      await ctx.deps.db.query('DELETE FROM app_session WHERE token_sha256 = $1', [ctx.session!.tokenHash]);
      setCookie(ctx, '', 0);
      await audit(ctx.deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'auth.logout', subject: `user:${ctx.user.id}` });
      return undefined;
    },
  },
  {
    method: 'GET',
    url: '/api/auth/me',
    access: USER,
    summary: 'The signed-in user and the CSRF token for this session',
    handler: async (ctx) => ({ user: ctx.user, csrf: ctx.session!.csrf }),
  },
  {
    method: 'POST',
    url: '/api/auth/password',
    access: USER,
    summary: 'Change your password (ends your other sessions)',
    body: z.object({ current: z.string().max(256), next: z.string() }),
    handler: async (ctx) => {
      const { deps, body, user } = ctx;
      const r = await checkLogin(deps.db, user.email, body.current);
      if (!r.ok) throw new HttpError(401, 'Current password is wrong.');
      const bad = validatePassword(body.next);
      if (bad) throw new HttpError(400, bad);
      if (body.next === body.current) throw new HttpError(400, 'Choose a password different from the current one.');
      await deps.db.query('UPDATE app_user SET password_hash = $2, password_changed_at = now(), must_change_password = false WHERE id = $1', [user.id, await hashPassword(body.next)]);
      await deps.db.query('DELETE FROM app_session WHERE user_id = $1 AND token_sha256 <> $2', [user.id, ctx.session!.tokenHash]);
      await audit(deps.db, { userId: user.id, ip: ctx.ip, action: 'auth.password-changed', subject: `user:${user.id}` });
      return undefined;
    },
  },
  {
    method: 'GET',
    url: '/api/users',
    access: ADMIN,
    summary: 'List accounts',
    handler: async ({ deps }) =>
      (
        await deps.db.query(
          `SELECT u.id, u.email, u.display_name, u.role, u.disabled_at, u.created_at, u.must_change_password,
             (SELECT max(s.last_seen_at) FROM app_session s WHERE s.user_id = u.id) AS last_seen_at,
             (SELECT count(*)::int FROM project_member m WHERE m.user_id = u.id) AS project_count
           FROM app_user u ORDER BY u.created_at`,
        )
      ).rows,
  },
  {
    method: 'POST',
    url: '/api/users',
    access: ADMIN,
    summary: 'Create an account',
    body: z.object({ email, displayName: z.string().trim().min(1).max(120), password: z.string(), role: z.enum(['admin', 'member']).default('member') }),
    handler: async (ctx) => {
      const { deps, body } = ctx;
      const bad = validatePassword(body.password);
      if (bad) throw new HttpError(400, bad);
      const id = newId('usr');
      try {
        await deps.db.query('INSERT INTO app_user(id, email, display_name, password_hash, role, must_change_password) VALUES ($1,$2,$3,$4,$5,true)', [id, body.email, body.displayName, await hashPassword(body.password), body.role]);
      } catch (e) {
        if ((e as { code?: string }).code === '23505') throw new HttpError(409, 'An account with this email exists.');
        throw e;
      }
      await audit(deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'user.created', subject: `user:${id}`, detail: { role: body.role } });
      return { id };
    },
  },
  {
    method: 'PATCH',
    url: '/api/users/:userId',
    access: ADMIN,
    summary: 'Change an account: name, role, disable/enable, or set a temporary password',
    body: z.object({
      role: z.enum(['admin', 'member']).optional(),
      disabled: z.boolean().optional(),
      displayName: z.string().trim().min(1).max(120).optional(),
      /** a new temporary password: the user's sessions end and they choose their own at sign-in */
      password: z.string().optional(),
    }),
    handler: async (ctx) => {
      const { deps, body, params } = ctx;
      if (params.userId === ctx.user.id && (body.disabled || body.role === 'member')) throw new HttpError(400, 'You cannot remove your own administrator access.');
      if (params.userId === ctx.user.id && body.password !== undefined) throw new HttpError(400, 'Change your own password under Account.');
      if (body.password !== undefined) {
        const bad = validatePassword(body.password);
        if (bad) throw new HttpError(400, bad);
      }
      const hashv = body.password !== undefined ? await hashPassword(body.password) : null;
      const r = await deps.db.query(
        `UPDATE app_user SET role = coalesce($2, role), disabled_at = CASE WHEN $3::boolean IS NULL THEN disabled_at WHEN $3 THEN now() ELSE NULL END,
           display_name = coalesce($4, display_name),
           password_hash = coalesce($5, password_hash),
           password_changed_at = CASE WHEN $5::text IS NULL THEN password_changed_at ELSE now() END,
           must_change_password = CASE WHEN $5::text IS NULL THEN must_change_password ELSE true END,
           failed_logins = CASE WHEN $5::text IS NULL THEN failed_logins ELSE 0 END,
           locked_until = CASE WHEN $5::text IS NULL THEN locked_until ELSE NULL END
         WHERE id = $1`,
        [params.userId, body.role ?? null, body.disabled ?? null, body.displayName ?? null, hashv],
      );
      if (!r.rowCount) throw new HttpError(404, 'No such account.');
      if (body.disabled || hashv) await deps.db.query('DELETE FROM app_session WHERE user_id = $1', [params.userId]);
      const { password, ...rest } = body;
      await audit(deps.db, { userId: ctx.user.id, ip: ctx.ip, action: 'user.updated', subject: `user:${params.userId}`, detail: { ...rest, ...(password !== undefined ? { passwordReset: true } : {}) } });
      return undefined;
    },
  },
];
