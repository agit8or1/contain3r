/**
 * Account administration and shared projects: an administrator adds people with a temporary
 * password, renames, resets and disables them; projects list as the user's own or shared with
 * them, and owners share a project by email with a role.
 */
import { emptyDesign } from '@contain3r/model/v4';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetLoginLimiter } from '../src/routes/auth.js';
import { Client, DB_OK, addUser, createEnv, type Env } from './support.js';

const d = describe.skipIf(!DB_OK);
const PW = 'a temporary passphrase';

d('account administration', () => {
  let env: Env;
  beforeAll(async () => (env = await createEnv()));
  afterAll(() => env?.close());

  it('an administrator adds a member with a temporary password; the member must choose their own', async () => {
    resetLoginLimiter();
    const a = await addUser(env.db, 'admin', 'boss@example.test');
    const admin = await new Client(env.app).login(a.email, a.password);
    const created = await admin.req('POST', '/api/users', { email: 'Sam@Example.test', displayName: 'Sam', password: PW });
    expect(created.statusCode).toBe(200);
    const id = created.json().id as string;
    // emails are case-insensitive: a second account for the same address is refused
    expect((await admin.req('POST', '/api/users', { email: 'sam@example.test', displayName: 'Sam 2', password: PW })).statusCode).toBe(409);
    expect((await admin.req('POST', '/api/users', { email: 'short@example.test', displayName: 'S', password: 'short' })).statusCode).toBe(400);

    const sam = await new Client(env.app).login('sam@example.test', PW);
    expect((await sam.req('GET', '/api/auth/me')).json().user).toMatchObject({ id, role: 'member', must_change_password: true });
    // a member cannot manage accounts
    expect((await sam.req('GET', '/api/users')).statusCode).toBe(403);
    expect((await sam.req('POST', '/api/users', { email: 'x@example.test', displayName: 'X', password: PW })).statusCode).toBe(403);
    // the same password again is refused; a new one clears the flag
    expect((await sam.req('POST', '/api/auth/password', { current: PW, next: PW })).statusCode).toBe(400);
    expect((await sam.req('POST', '/api/auth/password', { current: PW, next: 'sams own passphrase' })).statusCode).toBe(204);
    expect((await sam.req('GET', '/api/auth/me')).json().user.must_change_password).toBe(false);

    const list = (await admin.req('GET', '/api/users')).json() as { id: string; email: string; must_change_password: boolean; last_seen_at: string | null; project_count: number }[];
    const row = list.find((u) => u.id === id)!;
    expect(row).toMatchObject({ email: 'sam@example.test', must_change_password: false, project_count: 0 });
    expect(row.last_seen_at).not.toBeNull();
  });

  it('rename, temporary password reset (ends sessions, unlocks), disable and enable', async () => {
    resetLoginLimiter();
    const a = await addUser(env.db, 'admin', 'boss2@example.test');
    const admin = await new Client(env.app).login(a.email, a.password);
    const m = await addUser(env.db, 'member', 'kim@example.test');
    const kim = await new Client(env.app).login(m.email, m.password);
    expect((await admin.req('PATCH', `/api/users/${m.id}`, { displayName: 'Kim Lee' })).statusCode).toBe(204);
    expect((await kim.req('GET', '/api/auth/me')).json().user.display_name).toBe('Kim Lee');
    expect((await admin.req('PATCH', `/api/users/${m.id}`, { password: 'short' })).statusCode).toBe(400);
    await env.db.query("UPDATE app_user SET failed_logins = 9, locked_until = now() + interval '1 hour' WHERE id = $1", [m.id]);
    expect((await admin.req('PATCH', `/api/users/${m.id}`, { password: PW })).statusCode).toBe(204);
    expect((await kim.req('GET', '/api/auth/me')).statusCode).toBe(401); // the old session ended
    const again = await new Client(env.app).login(m.email, PW); // and the lock was lifted
    expect((await again.req('GET', '/api/auth/me')).json().user.must_change_password).toBe(true);
    // an administrator cannot reset their own password here, nor demote or disable themselves
    expect((await admin.req('PATCH', `/api/users/${a.id}`, { password: PW })).statusCode).toBe(400);
    expect((await admin.req('PATCH', `/api/users/${a.id}`, { disabled: true })).statusCode).toBe(400);
    expect((await admin.req('PATCH', `/api/users/${m.id}`, { disabled: true })).statusCode).toBe(204);
    expect((await again.req('GET', '/api/auth/me')).statusCode).toBe(401);
    await expect(new Client(env.app).login(m.email, PW)).rejects.toThrow(/login failed/);
    expect((await admin.req('PATCH', `/api/users/${m.id}`, { disabled: false })).statusCode).toBe(204);
    await new Client(env.app).login(m.email, PW);
    const actions = (await env.db.query("SELECT detail FROM audit_log WHERE subject = $1 AND action = 'user.updated' ORDER BY id", [`user:${m.id}`])).rows.map((r) => r.detail);
    expect(actions).toContainEqual({ passwordReset: true });
    expect(JSON.stringify(actions)).not.toContain(PW); // the password itself is never logged
  });
});

d('own and shared projects', () => {
  let env: Env;
  beforeAll(async () => (env = await createEnv()));
  afterAll(() => env?.close());

  it('the owner shares by email with a role; each side sees whose project it is; roles limit what members do', async () => {
    resetLoginLimiter();
    const o = await addUser(env.db, 'member', 'owner@example.test');
    const g = await addUser(env.db, 'member', 'guest@example.test');
    const v = await addUser(env.db, 'member', 'viewer@example.test');
    const owner = await new Client(env.app).login(o.email, o.password);
    const guest = await new Client(env.app).login(g.email, g.password);
    const viewer = await new Client(env.app).login(v.email, v.password);
    const doc = emptyDesign('Shared house', new Date('2026-12-16T12:00:00Z'));
    const p = (await owner.req('POST', '/api/projects', { doc })).json();
    await guest.req('POST', '/api/projects', { doc: emptyDesign('Guest own', new Date('2026-12-16T12:00:00Z')) });

    // not shared yet: the guest cannot open it (not found: its existence is not revealed)
    expect((await guest.req('GET', `/api/projects/${p.id}`)).statusCode).toBe(404);
    expect((await owner.req('PUT', `/api/projects/${p.id}/members`, { email: 'nobody@example.test', role: 'designer' })).statusCode).toBe(404);
    expect((await owner.req('PUT', `/api/projects/${p.id}/members`, { email: 'GUEST@example.test', role: 'designer' })).statusCode).toBe(204);
    expect((await owner.req('PUT', `/api/projects/${p.id}/members`, { email: v.email, role: 'viewer' })).statusCode).toBe(204);

    const mine = (await owner.req('GET', '/api/projects')).json();
    expect(mine).toEqual([expect.objectContaining({ id: p.id, mine: true, role: 'owner', member_count: 3, owner_name: 'owner' })]);
    const theirs = (await guest.req('GET', '/api/projects')).json() as { id: string; mine: boolean; role: string; owner_name: string }[];
    expect(theirs.map((x) => [x.mine, x.role, x.owner_name]).sort()).toEqual([
      [false, 'designer', 'owner'],
      [true, 'owner', 'guest'],
    ]);

    // a designer saves revisions; a viewer reads only; neither can share
    expect((await guest.req('POST', `/api/projects/${p.id}/revisions`, { baseRev: 1, doc: { ...doc, name: 'Shared house, edited' } })).json()).toMatchObject({ rev: 2 });
    // a renamed design renames the project for everyone
    expect((await owner.req('GET', '/api/projects')).json()[0].name).toBe('Shared house, edited');
    expect((await viewer.req('GET', `/api/projects/${p.id}`)).statusCode).toBe(200);
    expect((await viewer.req('POST', `/api/projects/${p.id}/revisions`, { baseRev: 2, doc })).statusCode).toBe(403);
    expect((await guest.req('PUT', `/api/projects/${p.id}/members`, { email: v.email, role: 'owner' })).statusCode).toBe(403);
    expect((await viewer.req('GET', `/api/projects/${p.id}/members`)).json().map((m: { email: string; role: string }) => `${m.email}:${m.role}`).sort()).toEqual([
      'guest@example.test:designer',
      'owner@example.test:owner',
      'viewer@example.test:viewer',
    ]);
    // the last owner cannot leave or be demoted
    expect((await owner.req('DELETE', `/api/projects/${p.id}/members/${o.id}`)).statusCode).toBe(409);
    expect((await owner.req('PUT', `/api/projects/${p.id}/members`, { email: o.email, role: 'viewer' })).statusCode).toBe(409);
    // unsharing removes access
    expect((await owner.req('DELETE', `/api/projects/${p.id}/members/${g.id}`)).statusCode).toBe(204);
    expect((await guest.req('GET', `/api/projects/${p.id}`)).statusCode).toBe(404);
  });
});
