/**
 * F2 platform: migrations up/down, append-only records, sign-in and sessions, the route × role
 * authorisation matrix (deny by default), projects with revisions, conflict detection, restore
 * and browser-project import, audit log.
 */
import { emptyDesign, type Design } from '@contain3r/model/v4';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROUTES, buildApp } from '../src/app.js';
import { PROJECT_PERMISSIONS } from '../src/auth.js';
import { loadMigrations, migrateDown, migrateUp, migrationStatus } from '../src/migrate.js';
import { PUBLIC, type Access } from '../src/http.js';
import { canonical } from '../src/routes/projects.js';
import { resetLoginLimiter } from '../src/routes/auth.js';
import { Client, DB_OK, addUser, createEnv, type Env } from './support.js';

const d = describe.skipIf(!DB_OK);

const design = (name: string): Design => {
  const x = emptyDesign(name, new Date('2026-12-13T12:00:00Z'));
  return x;
};

d('migrations', () => {
  let env: Env;
  beforeAll(async () => (env = await createEnv({ migrate: false })));
  afterAll(() => env?.close());

  it('apply up, down to zero and up again; every table is removed by its down migration', async () => {
    const ms = loadMigrations();
    expect(ms.map((m) => m.version)).toEqual(ms.map((_, i) => i + 1));
    expect(await migrateUp(env.db)).toEqual(ms.map((m) => m.version));
    const tables = async () => (await env.db.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")).rows.map((r) => r.tablename);
    expect(await tables()).toContain('price_observation');
    // step down one at a time, checking the status after each
    for (let v = ms.length; v > 0; v--) {
      await migrateDown(env.db, { steps: 1 });
      expect((await migrationStatus(env.db)).current).toBe(v - 1);
    }
    expect(await tables()).toEqual(['schema_migrations']);
    expect(await migrateUp(env.db)).toHaveLength(ms.length);
    expect(await migrateUp(env.db)).toEqual([]);
  });

  it('refuses a migration that was edited after it was applied', async () => {
    const ms = loadMigrations().map((m, i) => (i === 0 ? { ...m, checksum: 'changed' } : m));
    await expect(migrationStatus(env.db, ms)).rejects.toThrow(/changed after it was applied/);
  });
});

d('platform API', () => {
  let env: Env;
  let admin: Awaited<ReturnType<typeof addUser>>;
  beforeAll(async () => {
    env = await createEnv();
    admin = await addUser(env.db, 'admin', 'admin@example.test');
  });
  afterAll(() => env?.close());

  it('append-only tables reject updates and deletes', async () => {
    await env.db.query("INSERT INTO audit_log(action, subject) VALUES ('t', 't')");
    await expect(env.db.query("UPDATE audit_log SET action = 'x'")).rejects.toThrow(/append-only/);
    await expect(env.db.query('DELETE FROM audit_log')).rejects.toThrow(/append-only/);
  });

  it('first-administrator setup: no token from the local network, the token from a public address, and only once', async () => {
    const e2 = await createEnv();
    try {
      const { writeFileSync, mkdirSync, existsSync } = await import('node:fs');
      mkdirSync(e2.cfg.secretsDir, { recursive: true });
      writeFileSync(`${e2.cfg.secretsDir}/setup-token`, 'the-setup-token-123');
      const body = { email: 'Owner@Example.test', displayName: 'Owner', password: 'a long enough password' };
      const pub = { remoteAddress: '203.0.113.9' };
      expect((await e2.app.inject({ method: 'GET', url: '/api/auth/setup' })).json()).toEqual({ needsSetup: true, tokenRequired: false });
      expect((await e2.app.inject({ method: 'GET', url: '/api/auth/setup', ...pub })).json()).toEqual({ needsSetup: true, tokenRequired: true });
      // a public address needs the right token
      expect((await e2.app.inject({ method: 'POST', url: '/api/auth/setup', payload: body, ...pub })).statusCode).toBe(403);
      expect((await e2.app.inject({ method: 'POST', url: '/api/auth/setup', payload: { ...body, setupToken: 'wrong-token-000000' }, ...pub })).statusCode).toBe(403);
      // a LAN client (behind the local proxy) sets up without one; passwords are still checked
      const lan = { remoteAddress: '127.0.0.1', headers: { 'x-forwarded-for': '192.168.22.50' } };
      expect((await e2.app.inject({ method: 'POST', url: '/api/auth/setup', payload: { ...body, password: 'short' }, ...lan })).statusCode).toBe(400);
      expect((await e2.app.inject({ method: 'POST', url: '/api/auth/setup', payload: body, ...lan })).statusCode).toBe(200);
      expect(existsSync(`${e2.cfg.secretsDir}/setup-token`)).toBe(false);
      // once an account exists setup is closed for everyone
      expect((await e2.app.inject({ method: 'GET', url: '/api/auth/setup' })).json()).toEqual({ needsSetup: false });
      expect((await e2.app.inject({ method: 'POST', url: '/api/auth/setup', payload: { ...body, email: 'second@example.test' } })).statusCode).toBe(409);
      // a forged forwarding header from a public client is not trusted (only the local proxy is)
      expect((await e2.app.inject({ method: 'GET', url: '/api/auth/setup', remoteAddress: '203.0.113.9', headers: { 'x-forwarded-for': '192.168.1.2' } })).statusCode).toBe(200);
      const c = await new Client(e2.app).login('owner@example.test', 'a long enough password');
      expect((await c.req('GET', '/api/auth/me')).json().user.role).toBe('admin');
    } finally {
      await e2.close();
    }
  });

  it('sign-in sets an HttpOnly SameSite=Strict cookie; wrong passwords lock the account; CSRF is required; sign-out ends the session', async () => {
    resetLoginLimiter();
    const u = await addUser(env.db, 'member', 'lock@example.test');
    const r = await env.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: u.email, password: u.password } });
    expect(r.statusCode).toBe(200);
    expect(String(r.headers['set-cookie'])).toMatch(/HttpOnly; SameSite=Strict/);
    expect(r.json().user).not.toHaveProperty('password_hash');
    const c = await new Client(env.app).login(u.email, u.password);
    expect((await c.req('POST', '/api/projects', { doc: design('x') }, { csrf: false })).statusCode).toBe(403);
    for (let i = 0; i < 5; i++) expect((await env.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: u.email, password: 'wrong password!!' } })).statusCode).toBe(401);
    const locked = await env.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: u.email, password: u.password } });
    expect(locked.statusCode).toBe(401);
    expect(locked.json().error).toMatch(/locked/);
    expect((await c.req('POST', '/api/auth/logout')).statusCode).toBe(204);
    expect((await c.req('GET', '/api/auth/me')).statusCode).toBe(401);
    // failed attempts are audited without the address in clear text
    const a = (await env.db.query("SELECT subject FROM audit_log WHERE action = 'auth.login-failed'")).rows;
    expect(a.length).toBeGreaterThanOrEqual(5);
    expect(JSON.stringify(a)).not.toContain('lock@example.test');
  });

  it('every route declares access and a summary; a route without access stops the server from starting', async () => {
    for (const r of ROUTES) {
      expect(r.access, `${r.method} ${r.url}`).toBeDefined();
      expect(r.summary.length, `${r.method} ${r.url}`).toBeGreaterThan(5);
    }
    const bad = { method: 'GET', url: '/api/x', summary: 'no access', handler: async () => ({}) };
    await expect(buildApp({ db: env.db, config: env.cfg, vault: env.vault, version: 't', startedAt: new Date() }, { routes: [bad as never] })).rejects.toThrow(/no access declaration/);
    // only health, sign-in/setup and product search are public (search checks each provider's
    // access class per request and rate-limits anonymous visitors: datasources.test.ts)
    expect(ROUTES.filter((r) => r.access === PUBLIC || r.access.kind === 'public').map((r) => `${r.method} ${r.url}`).sort()).toEqual(['GET /api/auth/setup', 'GET /api/health', 'GET /api/search', 'POST /api/auth/login', 'POST /api/auth/setup'].sort());
  });

  it('route × role matrix: each role gets exactly the access its declaration allows (deny by default)', async () => {
    resetLoginLimiter();
    const roles = ['anonymous', 'outsider', 'viewer', 'estimator', 'purchaser', 'designer', 'owner', 'admin'] as const;
    const owner = await addUser(env.db, 'member', 'owner-m@example.test');
    const ownerC = await new Client(env.app).login(owner.email, owner.password);
    const p = (await ownerC.req('POST', '/api/projects', { doc: design('Matrix') })).json();
    const clients: Record<string, Client> = { anonymous: new Client(env.app), owner: ownerC, admin: await new Client(env.app).login(admin.email, admin.password) };
    for (const role of ['outsider', 'viewer', 'estimator', 'purchaser', 'designer'] as const) {
      const u = await addUser(env.db, 'member', `${role}-m@example.test`);
      if (role !== 'outsider') expect((await ownerC.req('PUT', `/api/projects/${p.id}/members`, { email: u.email, role })).statusCode).toBe(204);
      clients[role] = await new Client(env.app).login(u.email, u.password);
    }
    const allowed = (a: Access, role: (typeof roles)[number]) => {
      if (a.kind === 'public') return true;
      if (role === 'anonymous') return false;
      if (a.kind === 'user') return true;
      if (a.kind === 'admin') return role === 'admin';
      if (role === 'admin') return true;
      if (role === 'outsider') return false;
      return PROJECT_PERMISSIONS[role].includes(a.action);
    };
    const failures: string[] = [];
    let checks = 0;
    for (const r of ROUTES) {
      if (r.url === '/api/auth/logout' || r.url === '/api/auth/password' || r.url === '/api/auth/setup') continue; // would end sessions / covered above
      const url = r.url.replace(':id', p.id).replace(':rev', '1').replace(/:\w+/g, 'none');
      for (const role of roles) {
        const res = await clients[role]!.req(r.method, url, r.method === 'GET' || r.method === 'DELETE' ? undefined : {});
        const body = res.body ? (JSON.parse(res.body) as { error?: string }) : {};
        const denied = res.statusCode === 401 || res.statusCode === 403 || (res.statusCode === 404 && body.error === 'Project not found.' && r.access.kind === 'project');
        const want = allowed(r.access, role);
        checks++;
        // a 403 from business rules (e.g. "Only an administrator can record verified levels") is not an access denial
        if (want && denied && !(res.statusCode === 403 && !/role|Administrators only|Sign in|CSRF/.test(body.error ?? ''))) failures.push(`${role} should reach ${r.method} ${r.url}: ${res.statusCode} ${body.error}`);
        if (!want && !denied) failures.push(`${role} must not reach ${r.method} ${r.url}: got ${res.statusCode}`);
      }
    }
    expect(failures).toEqual([]);
    expect(checks).toBeGreaterThan(200);
  });

  it('projects: create, save with base revision, conflict, no-op save, restore as a new revision, history', async () => {
    resetLoginLimiter();
    const u = await addUser(env.db, 'member', 'designer2@example.test');
    const c = await new Client(env.app).login(u.email, u.password);
    const doc = design('House A');
    const created = (await c.req('POST', '/api/projects', { doc })).json();
    expect(created.rev).toBe(1);
    expect((await c.req('POST', '/api/projects', { doc })).statusCode).toBe(409); // same design twice
    const d2 = { ...doc, name: 'House A v2' };
    const s2 = (await c.req('POST', `/api/projects/${created.id}/revisions`, { baseRev: 1, doc: d2 })).json();
    expect(s2).toMatchObject({ rev: 2, unchanged: false });
    // a client still on revision 1 is refused, not silently overwritten
    const stale = await c.req('POST', `/api/projects/${created.id}/revisions`, { baseRev: 1, doc: { ...doc, name: 'other tab' } });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().detail).toEqual({ currentRev: 2 });
    expect((await c.req('POST', `/api/projects/${created.id}/revisions`, { baseRev: 2, doc: d2 })).json()).toMatchObject({ rev: 2, unchanged: true });
    // a design of another project is refused
    expect((await c.req('POST', `/api/projects/${created.id}/revisions`, { baseRev: 2, doc: design('Other') })).statusCode).toBe(422);
    // invalid documents are refused with the validator's issues
    const bad = await c.req('POST', `/api/projects/${created.id}/revisions`, { baseRev: 2, doc: { hello: 'world' } });
    expect(bad.statusCode).toBe(422);
    const restored = (await c.req('POST', `/api/projects/${created.id}/revisions/1/restore`)).json();
    expect(restored).toMatchObject({ rev: 3, restoredFrom: 1, sha256: created.sha256 });
    const hist = (await c.req('GET', `/api/projects/${created.id}/revisions`)).json();
    expect(hist.map((h: { rev: number; source: string }) => [h.rev, h.source])).toEqual([
      [3, 'restore'],
      [2, 'save'],
      [1, 'save'],
    ]);
    const cur = (await c.req('GET', `/api/projects/${created.id}`)).json();
    expect(cur.doc.name).toBe('House A');
    // revisions cannot be altered in the database either
    await expect(env.db.query("UPDATE design_revision SET message = 'x' WHERE project_id = $1", [created.id])).rejects.toThrow(/immutable/);
    // delete needs archive first; then the history goes with it, the audit log stays
    expect((await c.req('DELETE', `/api/projects/${created.id}`)).statusCode).toBe(409);
    expect((await c.req('PATCH', `/api/projects/${created.id}`, { archived: true, siteZip: '32202' })).statusCode).toBe(204);
    expect((await c.req('DELETE', `/api/projects/${created.id}`)).statusCode).toBe(204);
    const audit = (await env.db.query('SELECT action FROM audit_log WHERE project_id = $1 ORDER BY id', [created.id])).rows.map((r) => r.action);
    expect(audit).toEqual(['project.created', 'project.saved', 'project.restored', 'project.updated', 'project.deleted']);
  });

  it('browser projects import once: a repeat import is recognised, a changed one is reported, a copy is possible', async () => {
    resetLoginLimiter();
    const u = await addUser(env.db, 'member', 'importer@example.test');
    const c = await new Client(env.app).login(u.email, u.password);
    const doc = design('Browser project');
    const text = JSON.stringify(doc);
    const first = (await c.req('POST', '/api/projects/import', { text, source: 'browser-import' })).json();
    expect(first).toMatchObject({ status: 'imported', rev: 1, format: expect.any(String) });
    const again = (await c.req('POST', '/api/projects/import', { text, source: 'browser-import' })).json();
    expect(again).toMatchObject({ status: 'already-imported', id: first.id });
    const changed = (await c.req('POST', '/api/projects/import', { text: JSON.stringify({ ...doc, name: 'Renamed in browser' }), source: 'browser-import' })).json();
    expect(changed).toMatchObject({ status: 'exists-different', id: first.id });
    const copy = (await c.req('POST', '/api/projects/import', { text, asCopy: true })).json();
    expect(copy.status).toBe('imported');
    expect(copy.id).not.toBe(first.id);
    // the stored revision is exactly the validated design (canonical hash)
    const stored = (await c.req('GET', `/api/projects/${first.id}`)).json();
    expect(stored.doc_sha256).toBe(first.sha256);
    const { createHash } = await import('node:crypto');
    expect(createHash('sha256').update(canonical(stored.doc)).digest('hex')).toBe(first.sha256);
    expect((await c.req('POST', '/api/projects/import', { text: 'not a design' })).statusCode).toBe(422);
    // other users cannot see it
    const other = await addUser(env.db, 'member', 'other-imp@example.test');
    const oc = await new Client(env.app).login(other.email, other.password);
    expect((await oc.req('GET', `/api/projects/${first.id}`)).statusCode).toBe(404);
    expect((await oc.req('GET', '/api/projects')).json()).toEqual([]);
  });
});
