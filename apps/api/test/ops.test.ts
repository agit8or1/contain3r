/**
 * Operations: backups restore into a scratch database and reproduce every project revision and
 * file (hash check); tampering is detected; the job queue claims each job once under
 * concurrency, retries and fails cleanly; the scheduler queues due work once; health and
 * capacity warnings.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { emptyDesign } from '@contain3r/model/v4';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compareManifests, computeManifest, createBackup, dropDatabase, pruneBackups, scratchPrefix, verifyBackup } from '../src/backup.js';
import { claim, enqueue, runOne } from '../src/jobs.js';
import { capacityWarnings } from '../src/routes/admin.js';
import { resetLoginLimiter } from '../src/routes/auth.js';
import { scheduleDue } from '../src/scheduler.js';
import { Client, DB_OK, addUser, createEnv, type Env } from './support.js';

const d = describe.skipIf(!DB_OK);

d('backups and restore', () => {
  let env: Env;
  beforeAll(async () => (env = await createEnv()));
  afterAll(() => env?.close());

  it('a scratch database is dropped as soon as the server’s own cleaning has left it; other errors are not waited for', async () => {
    const said = (code: string) => Object.assign(new Error(code), { code });
    let n = 0;
    const busy = { query: async () => { if (++n < 3) throw said('42501'); return { rows: [] }; } };
    await dropDatabase(busy as never, 'x', 1);
    expect(n).toBe(3);
    let m = 0;
    await expect(dropDatabase({ query: async () => { m++; throw said('08006'); } } as never, 'x', 1)).rejects.toThrow('08006');
    expect(m).toBe(1);
    let k = 0;
    await expect(dropDatabase({ query: async () => { k++; throw said('42501'); } } as never, 'x', 1)).rejects.toThrow('42501');
    expect(k).toBe(20);
  });
  it('a backup restores into a scratch database with identical projects, revisions and files; tampering is detected', async () => {
    resetLoginLimiter();
    const u = await addUser(env.db, 'member', 'bk@example.test');
    const c = await new Client(env.app).login(u.email, u.password);
    for (const name of ['One', 'Two']) {
      const doc = emptyDesign(name);
      const p = (await c.req('POST', '/api/projects', { doc })).json();
      await c.req('POST', `/api/projects/${p.id}/revisions`, { baseRev: 1, doc: { ...doc, name: `${name} v2` } });
    }
    // a stored file (content-addressed) is part of the backup
    const content = Buffer.from('synthetic spec sheet');
    const h = createHash('sha256').update(content).digest('hex');
    mkdirSync(join(env.cfg.filesDir, h.slice(0, 2)), { recursive: true });
    writeFileSync(join(env.cfg.filesDir, h.slice(0, 2), h), content);
    await env.db.query("INSERT INTO stored_file(id, name, media_type, sha256, bytes, uploaded_by) VALUES ('f1','spec.pdf','application/pdf',$1,$2,$3)", [h, content.length, u.id]);

    const before = await computeManifest(env.db);
    expect(Object.keys(before.projects)).toHaveLength(2);
    const b = await createBackup(env.db, env.cfg);
    const file = b.file.split('/').pop()!;
    const v = await verifyBackup(env.db, env.cfg, file);
    expect(v).toEqual({ ok: true, differences: [] });
    expect((await env.db.query('SELECT verified_at FROM backup_run WHERE file_name = $1', [file])).rows[0].verified_at).not.toBeNull();
    // the manifest compares projects revision by revision
    const altered = { ...before, projects: { ...before.projects, [Object.keys(before.projects)[0]!]: 'x' } };
    expect(compareManifests(before, altered)).toEqual([expect.stringMatching(/revision hashes differ/)]);
    // a corrupted file copy and a corrupted dump are both detected
    writeFileSync(join(env.cfg.backupsDir, 'files', h), 'tampered');
    const v2 = await verifyBackup(env.db, env.cfg, file);
    expect(v2.ok).toBe(false);
    expect(v2.differences).toContain('file f1: copy is corrupt');
    const dump = readFileSync(b.file);
    dump[dump.length - 10] = dump[dump.length - 10]! ^ 0xff;
    writeFileSync(b.file, dump);
    expect((await verifyBackup(env.db, env.cfg, file).catch((e: Error) => ({ ok: false, differences: [e.message] }))).ok).toBe(false);
    // no scratch databases are left behind
    // (only this test database's own scratch copies: other test files may be restoring in parallel)
    expect((await env.db.query('SELECT count(*)::int AS n FROM pg_database WHERE starts_with(datname, $1)', [scratchPrefix(env.cfg)])).rows[0].n).toBe(0);
  });

  it('writes during a backup do not break its restore test (manifest and dump share one snapshot)', async () => {
    let stop = false;
    const writer = (async () => {
      let n = 0;
      while (!stop) {
        await env.db.query("INSERT INTO audit_log(action, subject) VALUES ('concurrent', $1)", [`w${n++}`]);
      }
      return n;
    })();
    const b = await createBackup(env.db, env.cfg);
    stop = true;
    expect(await writer).toBeGreaterThan(0);
    const v = await verifyBackup(env.db, env.cfg, b.file.split('/').pop()!);
    expect(v.differences).toEqual([]);
    expect(v.ok).toBe(true);
  });

  it('keeps only the newest backups', async () => {
    for (let i = 0; i < 3; i++) await createBackup(env.db, env.cfg);
    const removed = await pruneBackups(env.cfg, 2);
    expect(removed.length).toBeGreaterThanOrEqual(2);
  });
});

d('jobs and scheduler', () => {
  let env: Env;
  beforeAll(async () => (env = await createEnv()));
  afterAll(() => env?.close());

  it('each job is claimed exactly once by concurrent workers; unique keys prevent duplicates', async () => {
    for (let i = 0; i < 20; i++) await enqueue(env.db, 'noop', { i });
    expect(await enqueue(env.db, 'noop', {}, { uniqueKey: 'k' })).not.toBeNull();
    expect(await enqueue(env.db, 'noop', {}, { uniqueKey: 'k' })).toBeNull();
    const seen: number[] = [];
    await Promise.all(
      Array.from({ length: 4 }, async (_, w) => {
        for (;;) {
          const j = await claim(env.db, `w${w}`, ['noop']);
          if (!j) return;
          seen.push(j.id);
          await env.db.query("UPDATE job SET status = 'done' WHERE id = $1", [j.id]);
        }
      }),
    );
    expect(seen).toHaveLength(21);
    expect(new Set(seen).size).toBe(21);
  });

  it('failures retry with backoff and then fail with the error recorded', async () => {
    const id = await enqueue(env.db, 'flaky', {}, { maxAttempts: 2 });
    const handlers = { flaky: async () => Promise.reject(new Error('supplier timeout')) };
    expect(await runOne(env.db, 'w', handlers)).toBe(true);
    let j = (await env.db.query('SELECT status, attempts, run_after > now() AS later, last_error FROM job WHERE id = $1', [id])).rows[0];
    expect(j).toMatchObject({ status: 'queued', attempts: 1, later: true, last_error: 'supplier timeout' });
    await env.db.query('UPDATE job SET run_after = now() WHERE id = $1', [id]);
    await runOne(env.db, 'w', handlers);
    j = (await env.db.query('SELECT status, attempts FROM job WHERE id = $1', [id])).rows[0];
    expect(j).toMatchObject({ status: 'failed', attempts: 2 });
  });

  it('the scheduler queues a backup when none is recent, and nothing twice', async () => {
    const q1 = await scheduleDue(env.db);
    expect(q1).toContain('backup');
    const q2 = await scheduleDue(env.db);
    expect(q2).not.toContain('backup');
  });
});

d('health', () => {
  let env: Env;
  beforeAll(async () => (env = await createEnv()));
  afterAll(() => env?.close());

  it('public health gives version and schema; admin health gives resources and warnings; members are refused', async () => {
    resetLoginLimiter();
    const h = (await env.app.inject({ method: 'GET', url: '/api/health' })).json();
    expect(h).toMatchObject({ status: 'ok', version: '0.0.0-test', database: 'ok' });
    expect(h.schemaVersion).toBe(h.schemaLatest);
    const admin = await addUser(env.db, 'admin', 'h-admin@example.test');
    const c = await new Client(env.app).login(admin.email, admin.password);
    const full = (await c.req('GET', '/api/admin/health')).json();
    expect(full.cpus).toBeGreaterThan(0);
    expect(full.memory.totalBytes).toBeGreaterThan(0);
    expect(full.database.bytes).toBeGreaterThan(0);
    expect(full.warnings).toContain('No backup has been made yet.');
    const member = await addUser(env.db, 'member', 'h-m@example.test');
    expect((await (await new Client(env.app).login(member.email, member.password)).req('GET', '/api/admin/health')).statusCode).toBe(403);
  });

  it('capacity warnings (hand-checked thresholds)', () => {
    const base = { memory: { totalBytes: 100, availableBytes: 50 }, load: [1, 1, 1], cpus: 6, disks: [{ path: '/', totalBytes: 100, freeBytes: 50 }], lastBackup: { status: 'ok', finished_at: new Date(Date.now() - 3600_000), verified_at: new Date() } };
    expect(capacityWarnings(base)).toEqual([]);
    expect(capacityWarnings({ ...base, memory: { totalBytes: 100, availableBytes: 9 } })).toEqual(['Less than 10% of memory is available.']);
    expect(capacityWarnings({ ...base, load: [6, 5.5, 1] })).toEqual(['Five-minute load is above 90% of the CPU count.']);
    expect(capacityWarnings({ ...base, disks: [{ path: '/x', totalBytes: 100, freeBytes: 14 }] })).toEqual(['Less than 15% free disk space at /x.']);
    expect(capacityWarnings({ ...base, lastBackup: { ...base.lastBackup, verified_at: null } })).toEqual(['The last backup has not passed a restore test.']);
    expect(capacityWarnings({ ...base, lastBackup: { ...base.lastBackup, finished_at: new Date(Date.now() - 40 * 3600_000) } })).toEqual(['The last good backup is more than 36 hours old.']);
  });
});
