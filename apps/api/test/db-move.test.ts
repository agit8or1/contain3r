/**
 * Rehearsal of the database move in deploy/install-root.sh, without root: the same commands in the
 * same order, on a fresh database filled through the API with SYNTHETIC data.
 *   1. `server.mjs backup` (restore-tested) from the source database
 *   2. a new UTF-8 database from template0 (as the installer's createdb), owned by the app role
 *   3. pg_restore with the installer's flags, as the non-superuser app role
 *   4. `server.mjs check-db` (live database vs the backup's manifest) and `verify-backup`
 * and that check-db notices a difference (exit code 1).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { emptyDesign } from '@contain3r/model/v4';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addUser, Client, createEnv, DB_OK, type Env } from './support.js';
import { dropDatabase } from '../src/backup.js';
import { guardPool } from '../src/db.js';

const d = describe.skipIf(!DB_OK);
const ROOT = resolve(__dirname, '../../..');
const CLI = join(ROOT, 'apps/api/dist/server.mjs');

d('database move rehearsal (deploy/install-root.sh)', () => {
  let env: Env;
  let home: string;
  const target = `c3move_${Date.now().toString(36)}`;
  const admin = () => guardPool(new pg.Pool({ ...env.cfg.db, database: 'contain3r_test', max: 1 }), 'test admin');
  const cli = (database: string, ...args: string[]) => {
    writeFileSync(join(home, 'api.json'), JSON.stringify({ db: { database }, backupsDir: env.cfg.backupsDir, filesDir: env.cfg.filesDir, secretsDir: join(home, 'secrets') }));
    return spawnSync(process.execPath, [CLI, ...args], { env: { ...process.env, CONTAIN3R_HOME: home }, encoding: 'utf8' });
  };

  beforeAll(async () => {
    execFileSync(process.execPath, [join(ROOT, 'scripts/build-api.mjs')], { cwd: ROOT, stdio: 'ignore' });
    env = await createEnv();
    home = join(env.dir, 'home');
    mkdirSync(join(home, 'secrets'), { recursive: true, mode: 0o700 });
    writeFileSync(join(home, 'secrets/db-app.pw'), env.cfg.db.password, { mode: 0o600 });
    // realistic content: an account, two projects with several revisions, a supplier with an encrypted credential
    const u = await addUser(env.db, 'admin');
    const c = await new Client(env.app).login(u.email, u.password);
    for (const name of ['Synthetic House A', 'Synthetic House B']) {
      const doc = emptyDesign(name, new Date('2026-12-13T12:00:00Z'));
      const p = (await c.req('POST', '/api/projects/import', { text: JSON.stringify(doc), source: 'browser-import' })).json();
      for (let rev = 1; rev <= 3; rev++) {
        const r = await c.req('POST', `/api/projects/${p.id}/revisions`, { baseRev: rev, doc: { ...doc, name: `${name} v${rev + 1}` } });
        expect(r.statusCode).toBe(200);
      }
    }
    const s = (await c.req('POST', '/api/suppliers', { name: 'Synthetic Supply (test)', kind: 'distributor' })).json();
    const i = (await c.req('POST', `/api/suppliers/${s.id}/integrations`, { adapter: 'partner-api' })).json();
    expect((await c.req('PUT', `/api/integrations/${i.id}/credentials`, { values: { apiKey: 'synthetic-key' } })).statusCode).toBe(204);
  }, 120_000);

  afterAll(async () => {
    if (env) {
      const a = admin();
      await dropDatabase(a, target);
      await a.end();
      await env.close();
    }
  });

  it('backs up, restores into a new database as the app role, and the result matches the backup exactly', async () => {
    const b = cli(env.cfg.db.database, 'backup');
    expect(b.status, b.stderr).toBe(0);
    expect(b.stdout).toContain('restore test passed');
    const file = /^backup .*\/([^/ ]*\.dump) /m.exec(b.stdout)?.[1]; // the installer's sed pattern
    expect(file).toBeTruthy();

    const a = admin();
    await a.query(`CREATE DATABASE ${target} ENCODING 'UTF8' TEMPLATE template0 LOCALE 'C.UTF-8'`);
    await a.end();
    const restore = spawnSync(join(env.cfg.pgBin, 'pg_restore'), ['-h', env.cfg.db.host, '-p', String(env.cfg.db.port), '-U', env.cfg.db.user, '-d', target, '--no-owner', '--exit-on-error', join(env.cfg.backupsDir, file!)], {
      env: { ...process.env, PGPASSWORD: env.cfg.db.password, ...(env.cfg.pgLibPath ? { LD_LIBRARY_PATH: env.cfg.pgLibPath } : {}) },
      encoding: 'utf8',
    });
    expect(restore.status, restore.stderr).toBe(0);

    const check = cli(target, 'check-db', file!);
    expect(check.stdout.trim()).toBe('database matches the backup');
    expect(check.status).toBe(0);
    const v = cli(target, 'verify-backup', file!);
    expect(v.stdout.trim()).toBe('restore test passed');

    // the moved database is usable: migrations current, projects and revisions present
    const t = guardPool(new pg.Pool({ ...env.cfg.db, database: target, max: 1 }), 'test target');
    expect((await t.query('SELECT count(*)::int AS n FROM design_revision')).rows[0].n).toBe(8);
    expect((await t.query('SELECT count(*)::int AS n FROM integration_credential')).rows[0].n).toBe(1);
    const st = cli(target, 'migrate', 'status');
    expect(JSON.parse(st.stdout).pending).toEqual([]);

    // a difference is caught: check-db fails with exit code 1
    await t.query("INSERT INTO audit_log(action, subject) VALUES ('after-backup', 'x')");
    await t.end();
    const bad = cli(target, 'check-db', file!);
    expect(bad.status).toBe(1);
    expect(bad.stdout).toContain('DIFFERS');
  }, 180_000);
});
