// Deploy the built app to the web server and give it the next build number.
//
//   node scripts/deploy.mjs [--allow-dirty] [--url http://127.0.0.1/] [--dry-run]
//
// 1. Builds apps/web (deterministic; the committed dist must match unless --allow-dirty).
// 2. Copies only the files that are meant to be served (root index.html, apps/web/dist, legacy,
//    LICENSE) into the web directory named in the deploy config, or, while nginx still serves the
//    repository itself ("in-place" mode, before deploy/install-root.sh has run), writes only
//    version.json next to the built app.
// 3. Writes version.json (version, build, commit, time, hashed script name, recent history).
// 4. Checks over HTTP that the server returns the new version.json and an index.html that loads
//    the new script. Only then is the build number recorded as used.
//
// State and config live outside the web directory: $CONTAIN3R_HOME (default ~/contain3r-data)
//   deploy.json        { "mode": "www" | "in-place", "target": "/srv/contain3r/www", "url": "http://127.0.0.1/", "api": "/api/" }
//   deploy-state.json  { "build": N, "history": [...] }   (written only after a verified deploy)
import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ROOT, readRelease } from './project-info.mjs';

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
const HOME = process.env.CONTAIN3R_HOME ?? join(homedir(), 'contain3r-data');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const KEEP_OLD_BUILDS = 5;

async function readJson(p, fallback) {
  try {
    return JSON.parse(await readFile(p, 'utf8'));
  } catch {
    return fallback;
  }
}
async function writeAtomic(p, text) {
  await writeFile(p + '.tmp', text);
  await rename(p + '.tmp', p);
}

const config = {
  mode: 'in-place',
  target: ROOT,
  url: 'http://127.0.0.1/',
  ...(await readJson(join(HOME, 'deploy.json'), {})),
};
const url = opt('--url') ?? config.url;
const state = await readJson(join(HOME, 'deploy-state.json'), { build: 0, history: [] });

// 1. source state and build
const dirty = git('status', '--porcelain').length > 0;
if (dirty && !flag('--allow-dirty')) {
  console.error(
    'The working tree has uncommitted changes. Commit first, or pass --allow-dirty (the build is then marked "+").',
  );
  process.exit(1);
}
const commit = git('rev-parse', '--short=7', 'HEAD');
execFileSync(process.execPath, [join(ROOT, 'scripts/build-web.mjs'), '--fresh'], { cwd: ROOT, stdio: 'inherit' });
execFileSync(process.execPath, [join(ROOT, 'scripts/build-api.mjs')], { cwd: ROOT, stdio: 'inherit' });
if (!dirty && git('status', '--porcelain', '--', 'apps/web/dist')) {
  console.error('The fresh build differs from the committed apps/web/dist. Run npm run build:web and commit.');
  process.exit(1);
}
const info = JSON.parse(await readFile(join(ROOT, 'apps/web/dist/build-info.json'), 'utf8'));
const release = readRelease();
const build = state.build + 1;
const deployedAt = new Date().toISOString();
const entry = { build, version: release.version, commit, dirty, deployedAt, app: info.app };
const version = {
  name: 'Contain3r',
  version: release.version,
  channel: release.channel,
  phase: release.phase,
  build,
  commit,
  dirty,
  deployedAt,
  app: info.app,
  styles: info.styles,
  frontend: release.version,
  backend: config.api ? { url: config.api } : null,
  history: state.history.slice(0, 19),
};
console.log(
  `Deploying Contain3r v${release.version} build ${build} (${commit}${dirty ? '+' : ''}) — ${config.mode} → ${config.target}`,
);
if (flag('--dry-run')) process.exit(0);

// 2–3. copy and write version.json
const webDir = join(config.target, 'apps/web/dist');
if (config.mode === 'www') {
  if (config.target === ROOT || !existsSync(config.target))
    throw new Error(`deploy target ${config.target} does not exist (run deploy/install-root.sh)`);
  const stage = join(config.target, '.stage');
  await rm(stage, { recursive: true, force: true });
  await mkdir(join(stage, 'apps/web'), { recursive: true });
  await cp(join(ROOT, 'apps/web/dist'), join(stage, 'apps/web/dist'), { recursive: true });
  // vendored 3D textures and environments (served beside dist: ../assets/ from index.html)
  await cp(join(ROOT, 'apps/web/assets'), join(stage, 'apps/web/assets'), { recursive: true });
  await cp(join(ROOT, 'legacy'), join(stage, 'legacy'), { recursive: true });
  await cp(join(ROOT, 'index.html'), join(stage, 'index.html'));
  await cp(join(ROOT, 'LICENSE'), join(stage, 'LICENSE.txt'));
  await cp(join(ROOT, 'THIRD_PARTY_NOTICES.md'), join(stage, 'THIRD_PARTY_NOTICES.txt'));
  // keep the scripts of recent builds so pages still open on them keep working until reloaded
  const keep = new Set(state.history.slice(0, KEEP_OLD_BUILDS).flatMap((h) => [h.app, h.app.replace(/\.js$/, '.css')]));
  for (const f of await readdir(webDir).catch(() => []))
    if (keep.has(f) && !existsSync(join(stage, 'apps/web/dist', f)))
      await cp(join(webDir, f), join(stage, 'apps/web/dist', f));
  await writeFile(join(stage, 'apps/web/dist/version.json'), JSON.stringify(version, null, 2) + '\n');
  // swap directories (index.html and version.json switch together)
  for (const d of ['apps', 'legacy']) {
    await rm(join(config.target, d + '.old'), { recursive: true, force: true });
    if (existsSync(join(config.target, d))) await rename(join(config.target, d), join(config.target, d + '.old'));
    await rename(join(stage, d), join(config.target, d));
    await rm(join(config.target, d + '.old'), { recursive: true, force: true });
  }
  for (const f of ['index.html', 'LICENSE.txt', 'THIRD_PARTY_NOTICES.txt']) await rename(join(stage, f), join(config.target, f));
  await rm(stage, { recursive: true, force: true });
} else {
  // in-place: nginx serves the repository; only version.json is written (git-ignored)
  await writeAtomic(join(webDir, 'version.json'), JSON.stringify(version, null, 2) + '\n');
}

// 4. verify over HTTP
const base = url.endsWith('/') ? url : url + '/';
const vj = await fetch(`${base}apps/web/dist/version.json?t=${Date.now()}`, { cache: 'no-store' })
  .then((r) => (r.ok ? r.json() : null))
  .catch(() => null);
const html = await fetch(`${base}apps/web/dist/index.html?build=${build}`, { cache: 'no-store' })
  .then((r) => (r.ok ? r.text() : ''))
  .catch(() => '');
const js = await fetch(`${base}apps/web/dist/${info.app}`, { method: 'HEAD' })
  .then((r) => r.ok)
  .catch(() => false);
if (vj?.build !== build || !html.includes(info.app) || !js) {
  console.error(
    `Verification failed at ${base}: version.json build ${vj?.build ?? 'missing'}, index.html ${html.includes(info.app) ? 'ok' : 'does not load ' + info.app}, script ${js ? 'ok' : 'missing'}. Build number not recorded.`,
  );
  process.exit(1);
}
// 5. backend: restart the API service (user unit) and check it reports this version
const hasApi = (() => {
  try {
    execFileSync('systemctl', ['--user', 'cat', 'contain3r-api.service'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
if (hasApi) {
  // the service runs the server program of one folder, which need not be the checkout that is deployed: put the new one there
  const runs = /argv\[\]=[^;]*?(\/[^\s;]*\/apps\/api\/dist)\/server\.mjs/.exec(execFileSync('systemctl', ['--user', 'show', 'contain3r-api.service', '-p', 'ExecStart', '--value'], { encoding: 'utf8' }))?.[1];
  const built = join(ROOT, 'apps/api/dist');
  if (!runs) {
    console.error('The API service does not run an apps/api/dist/server.mjs, so its program cannot be replaced. Build number not recorded.');
    process.exit(1);
  }
  if (runs !== built) {
    await rm(`${runs}.new`, { recursive: true, force: true });
    await cp(built, `${runs}.new`, { recursive: true });
    await rm(`${runs}.old`, { recursive: true, force: true });
    await rename(runs, `${runs}.old`);
    await rename(`${runs}.new`, runs);
    console.log(`API program put in ${runs}; the one before it is in ${runs}.old`);
  }
  execFileSync('systemctl', ['--user', 'restart', 'contain3r-api.service'], { stdio: 'inherit' });
  let health = null;
  for (let i = 0; i < 30 && health?.version !== release.version; i++) {
    await new Promise((r) => setTimeout(r, 500));
    health = await fetch('http://127.0.0.1:8787/api/health', { cache: 'no-store' })
      .then((r) => r.json())
      .catch(() => null);
  }
  if (health?.version !== release.version || health.status !== 'ok') {
    console.error(`API verification failed: ${JSON.stringify(health)}. Build number not recorded.`);
    process.exit(1);
  }
  console.log(`API ${health.version} healthy, schema ${health.schemaVersion}`);
}
await mkdir(HOME, { recursive: true });
await writeAtomic(
  join(HOME, 'deploy-state.json'),
  JSON.stringify({ build, history: [entry, ...state.history].slice(0, 50) }, null, 2) + '\n',
);
console.log(
  `Deployed and verified: Contain3r v${release.version} | Build ${build} | ${commit}${dirty ? '+' : ''} at ${base}`,
);
