#!/usr/bin/env node
/**
 * Contain3r API service and administration commands.
 *
 *   node apps/api/dist/server.mjs                 serve (default): migrate, start HTTP + worker
 *   node apps/api/dist/server.mjs migrate [up|down|status] [--to N]
 *   node apps/api/dist/server.mjs create-admin --email a@b --name "Name"   (password from CONTAIN3R_ADMIN_PASSWORD or stdin)
 *   node apps/api/dist/server.mjs backup [--no-verify]
 *   node apps/api/dist/server.mjs verify-backup <file name>
 *   node apps/api/dist/server.mjs check-db <backup file name>    compare the live database with a backup's manifest
 *   node apps/api/dist/server.mjs sync <integration id>
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from './app.js';
import { hashPassword, validatePassword } from './auth.js';
import { compareManifests, computeManifest, createBackup, verifyBackup, type Manifest } from './backup.js';
import { readFileSync } from 'node:fs';
import { loadConfig } from './config.js';
import { createPool, one } from './db.js';
import { Worker } from './jobs.js';
import { migrateDown, migrateUp, migrationStatus } from './migrate.js';
import { SETUP_TOKEN_FILE } from './routes/auth.js';
import { jobHandlers, scheduleDue } from './scheduler.js';
import { CredentialVault, newId, token } from './secrets.js';
import { runSync } from './suppliers/sync.js';
import { apiVersion } from './version.js';

const [cmd = 'serve', ...rest] = process.argv.slice(2);
const flag = (f: string) => rest.includes(f);
const opt = (f: string) => (rest.includes(f) ? rest[rest.indexOf(f) + 1] : undefined);

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString('utf8').trim();
}

async function main() {
  const cfg = loadConfig();
  if (!cfg.db.password) throw new Error(`No database password: put it in ${join(cfg.secretsDir, 'db-app.pw')} or CONTAIN3R_DB_PASSWORD`);
  for (const d of [cfg.secretsDir, cfg.backupsDir, cfg.filesDir]) mkdirSync(d, { recursive: true, mode: 0o700 });
  const db = createPool(cfg);
  const vault = new CredentialVault(cfg.secretsDir);
  try {
    if (cmd === 'migrate') {
      const sub = rest[0] ?? 'up';
      if (sub === 'status') console.log(JSON.stringify(await migrationStatus(db).then((s) => ({ current: s.current, latest: s.latest, pending: s.pending.map((m) => m.version) }))));
      else if (sub === 'up') console.log('applied', await migrateUp(db, { to: opt('--to') ? Number(opt('--to')) : undefined }));
      else if (sub === 'down') console.log('reverted', await migrateDown(db, { to: opt('--to') ? Number(opt('--to')) : undefined }));
      return;
    }
    if (cmd === 'create-admin') {
      const email = opt('--email')?.toLowerCase();
      const name = opt('--name') ?? 'Administrator';
      if (!email) throw new Error('--email is required');
      const pw = process.env.CONTAIN3R_ADMIN_PASSWORD ?? (await readStdin());
      const bad = validatePassword(pw);
      if (bad) throw new Error(bad);
      await migrateUp(db);
      const id = newId('usr');
      await db.query("INSERT INTO app_user(id, email, display_name, password_hash, role) VALUES ($1,$2,$3,$4,'admin')", [id, email, name, await hashPassword(pw)]);
      await db.query("INSERT INTO audit_log(user_id, action, subject) VALUES ($1, 'setup.admin-created-cli', $2)", [id, `user:${id}`]);
      console.log(`administrator ${email} created (${id})`);
      return;
    }
    if (cmd === 'backup') {
      const b = await createBackup(db, cfg);
      console.log(`backup ${b.file} (${b.bytes} bytes, sha256 ${b.sha256})`);
      if (!flag('--no-verify')) {
        const v = await verifyBackup(db, cfg, b.file.split('/').pop()!);
        console.log(v.ok ? 'restore test passed' : `restore test FAILED:\n  ${v.differences.join('\n  ')}`);
        if (!v.ok) process.exitCode = 1;
      }
      return;
    }
    if (cmd === 'check-db') {
      // used by deploy/install-root.sh after moving the data to another cluster
      const meta = JSON.parse(readFileSync(join(cfg.backupsDir, `${rest[0] ?? ''}.manifest.json`), 'utf8')) as { manifest: Manifest };
      const diff = compareManifests(meta.manifest, await computeManifest(db));
      console.log(diff.length ? `database DIFFERS from the backup:\n  ${diff.join('\n  ')}` : 'database matches the backup');
      if (diff.length) process.exitCode = 1;
      return;
    }
    if (cmd === 'verify-backup') {
      const v = await verifyBackup(db, cfg, rest[0] ?? '');
      console.log(v.ok ? 'restore test passed' : `restore test FAILED:\n  ${v.differences.join('\n  ')}`);
      if (!v.ok) process.exitCode = 1;
      return;
    }
    if (cmd === 'sync') {
      console.log(JSON.stringify(await runSync(db, vault, rest[0] ?? ''), null, 2));
      return;
    }
    if (cmd !== 'serve') throw new Error(`unknown command ${cmd}`);

    const applied = await migrateUp(db);
    if (applied.length) console.log(`migrations applied: ${applied.join(', ')}`);
    if ((await one<{ n: number }>(db, 'SELECT count(*)::int AS n FROM app_user'))!.n === 0) {
      const f = join(cfg.secretsDir, SETUP_TOKEN_FILE);
      if (!existsSync(f)) writeFileSync(f, token(24), { mode: 0o600 });
      console.log(`No accounts yet. Create the first administrator in the app (Set up server, top right) from this network; from a public address it needs the setup token in ${f}. Or run: create-admin --email … --name …`);
    }
    const version = apiVersion();
    const app = await buildApp({ db, config: cfg, vault, version, startedAt: new Date() });
    await app.listen({ host: cfg.host, port: cfg.port });
    console.log(`Contain3r API ${version} listening on http://${cfg.host}:${cfg.port}${cfg.basePath}`);
    const worker = new Worker(db, jobHandlers(db, cfg, vault));
    worker.start();
    const tick = () => void scheduleDue(db).catch((e) => console.error('scheduler:', e));
    tick();
    const sched = setInterval(tick, 10 * 60_000);
    const stop = async () => {
      clearInterval(sched);
      worker.stop();
      await app.close();
      await db.end();
      process.exit(0);
    };
    process.on('SIGTERM', () => void stop());
    process.on('SIGINT', () => void stop());
    return 'serving';
  } finally {
    if (cmd !== 'serve') await db.end();
  }
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
