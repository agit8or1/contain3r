#!/usr/bin/env node
/**
 * Captures a NEW dated snapshot of the upstream licensing evidence for the original project
 * (Oasis Engineering, Container Home Layout Tool) into
 *   docs/legal/upstream/oasis-engineering/snapshots/<UTC timestamp>/
 * It never overwrites: if the directory exists it stops. Earlier snapshots are never touched.
 *
 * What it records (all from public GitHub, unauthenticated, read-only):
 *   - the files LICENSE, README.md, container_home_layout_tool.md and index.html at the verified
 *     snapshot commit, byte for byte, plus LICENSE at the license creation commit and at HEAD
 *   - GitHub API metadata: repository, license detection, both commits, current HEAD, LICENSE history
 *   - real browser screenshots (Playwright/Chromium) of the repository page, the LICENSE pages and
 *     the license creation commit
 *   - UTC acquisition time of every item, SHA-256 and git blob ids, verified against the expected ids
 *
 * Usage: node scripts/capture-upstream-evidence.mjs [--archive <dir outside the repo>]
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = join(ROOT, 'docs/legal/upstream/oasis-engineering');
const OWNER_REPO = 'oasiseng/container_home_layout_tool';
const REPO_URL = `https://github.com/${OWNER_REPO}`;
export const EXPECTED = {
  licenseCreationCommit: 'af740cdc6caa5a363c41baac02d2617db5032bf4',
  snapshotCommit: 'a8945695fab60d5a459306df6d539515a6f01b05',
  licenseBlob: 'ff488ade23dc2bd8b3f417cb67339ef259c26508',
};
const UA = { 'user-agent': 'contain3r-license-evidence (read-only)', accept: 'application/vnd.github+json' };

const now = () => new Date().toISOString();
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const gitBlob = (b) => createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b])).digest('hex');

async function get(url, accept) {
  const r = await fetch(url, { headers: accept ? { ...UA, accept } : UA });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

const args = process.argv.slice(2);
const archiveArg = args.includes('--archive') ? args[args.indexOf('--archive') + 1] : null;

const stamp = now().replace(/[:]/g, '').replace(/\.\d+Z$/, 'Z'); // 20261214T230512Z
const dir = join(BASE, 'snapshots', stamp);
if (existsSync(dir)) throw new Error(`${relative(ROOT, dir)} already exists; evidence is never overwritten`);
mkdirSync(join(dir, 'files'), { recursive: true });
mkdirSync(join(dir, 'github-api'), { recursive: true });
mkdirSync(join(dir, 'screenshots'), { recursive: true });

const log = [];
const save = (rel, buf, source) => {
  writeFileSync(join(dir, rel), buf);
  log.push({ path: rel, source, acquiredAt: now(), bytes: buf.length, sha256: sha256(buf), gitBlob: gitBlob(buf) });
  return buf;
};

/* files */
const raw = (ref, path) => `https://raw.githubusercontent.com/${OWNER_REPO}/${ref}/${path}`;
for (const f of ['LICENSE', 'README.md', 'container_home_layout_tool.md', 'index.html'])
  save(`files/${f}`, await get(raw(EXPECTED.snapshotCommit, f)), raw(EXPECTED.snapshotCommit, f));
save('files/LICENSE.at-license-creation-commit', await get(raw(EXPECTED.licenseCreationCommit, 'LICENSE')), raw(EXPECTED.licenseCreationCommit, 'LICENSE'));
const head = JSON.parse((await get(`https://api.github.com/repos/${OWNER_REPO}/commits/HEAD`)).toString());
save('files/LICENSE.at-current-head', await get(raw(head.sha, 'LICENSE')), raw(head.sha, 'LICENSE'));

/* API metadata */
const api = {
  'repository.json': `https://api.github.com/repos/${OWNER_REPO}`,
  'license.json': `https://api.github.com/repos/${OWNER_REPO}/license`,
  'commit-license-creation.json': `https://api.github.com/repos/${OWNER_REPO}/commits/${EXPECTED.licenseCreationCommit}`,
  'commit-snapshot.json': `https://api.github.com/repos/${OWNER_REPO}/commits/${EXPECTED.snapshotCommit}`,
  'commit-current-head.json': `https://api.github.com/repos/${OWNER_REPO}/commits/${head.sha}`,
  'license-file-history.json': `https://api.github.com/repos/${OWNER_REPO}/commits?path=LICENSE`,
  'tree-snapshot.json': `https://api.github.com/repos/${OWNER_REPO}/git/trees/${EXPECTED.snapshotCommit}`,
};
const meta = {};
for (const [name, url] of Object.entries(api)) {
  const b = await get(url);
  meta[name] = JSON.parse(b.toString());
  save(`github-api/${name}`, Buffer.from(JSON.stringify(meta[name], null, 2) + '\n'), url);
}

/* screenshots (real pages, real browser) */
const shots = {
  '01-repository-home.png': REPO_URL,
  '02-license-at-snapshot-commit.png': `${REPO_URL}/blob/${EXPECTED.snapshotCommit}/LICENSE`,
  '03-license-creation-commit.png': `${REPO_URL}/commit/${EXPECTED.licenseCreationCommit}`,
  '04-license-current-main.png': `${REPO_URL}/blob/main/LICENSE`,
};
const { chromium } = await import('@playwright/test');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
for (const [name, url] of Object.entries(shots)) {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 });
  const shotAt = now();
  const png = await page.screenshot({ fullPage: true });
  writeFileSync(join(dir, 'screenshots', name), png);
  log.push({ path: `screenshots/${name}`, source: url, acquiredAt: shotAt, bytes: png.length, sha256: sha256(png), pageTitle: await page.title() });
}
await browser.close();

/* verification */
const byPath = Object.fromEntries(log.map((l) => [l.path, l]));
const checks = [
  ['LICENSE at snapshot commit has the verified blob id', byPath['files/LICENSE'].gitBlob === EXPECTED.licenseBlob],
  ['LICENSE at license creation commit has the verified blob id', byPath['files/LICENSE.at-license-creation-commit'].gitBlob === EXPECTED.licenseBlob],
  ['license creation commit added LICENSE with that blob', meta['commit-license-creation.json'].files?.some((f) => f.filename === 'LICENSE' && f.status === 'added' && f.sha === EXPECTED.licenseBlob)],
  ['snapshot commit exists', meta['commit-snapshot.json'].sha === EXPECTED.snapshotCommit],
  ['GitHub detects the license as MIT', meta['license.json'].license?.spdx_id === 'MIT' && meta['repository.json'].license?.spdx_id === 'MIT'],
  ['LICENSE has exactly one commit (never changed since creation)', Array.isArray(meta['license-file-history.json']) && meta['license-file-history.json'].length === 1 && meta['license-file-history.json'][0].sha === EXPECTED.licenseCreationCommit],
  ['current HEAD LICENSE unchanged', byPath['files/LICENSE.at-current-head'].gitBlob === EXPECTED.licenseBlob],
];
const manifest = {
  subject: 'Upstream licensing evidence: Oasis Engineering, Container Home Layout Tool',
  repository: REPO_URL,
  capturedAt: stamp,
  method: 'scripts/capture-upstream-evidence.mjs: public GitHub API and raw.githubusercontent.com (unauthenticated, read-only); screenshots by Playwright/Chromium of the live pages',
  expected: EXPECTED,
  currentHead: { sha: head.sha, date: head.commit?.committer?.date },
  checks: checks.map(([name, ok]) => ({ name, ok: !!ok })),
  items: log,
};
writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

/* SHA256SUMS over everything in the snapshot (manifest included) */
const files = [];
const walk = (d) => readdirSync(d).forEach((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : files.push(join(d, n))));
walk(dir);
const sums = files.sort().map((f) => `${sha256(readFileSync(f))}  ${relative(dir, f)}`).join('\n') + '\n';
writeFileSync(join(dir, 'SHA256SUMS'), sums);

if (archiveArg) {
  const target = join(resolve(archiveArg), stamp);
  if (existsSync(target)) throw new Error(`${target} exists; not overwriting`);
  cpSync(dir, target, { recursive: true });
  console.log(`archived to ${target}`);
}
for (const c of manifest.checks) console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name}`);
console.log(`snapshot ${relative(ROOT, dir)} (${log.length} items)`);
if (manifest.checks.some((c) => !c.ok)) process.exit(1);
