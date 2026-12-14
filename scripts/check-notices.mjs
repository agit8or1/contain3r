#!/usr/bin/env node
/**
 * Fails if a required copyright, licence or attribution notice is removed or altered, or if
 * preserved upstream licensing evidence changes. Runs in CI (npm run check:notices).
 *
 *  1. LICENSE = the original upstream MIT LICENSE (preserved evidence, blob ff488ad) with exactly
 *     one added line, "Copyright (c) 2026 Dewey Straughn", directly after the Oasis line.
 *  2. README.md: "Acknowledgments & Project Origins" is the first section, before "Features",
 *     with both links, the non-affiliation statement and both copyright holders under License.
 *  3. About page: the acknowledgment card with the three links and both copyright lines.
 *  4. Distributed builds: the web build and the deploy script ship LICENSE and the notices.
 *  5. Original notices in source files (legacy studio, web entry page) are still present.
 *  6. Evidence: every snapshot listed in index.json is intact (SHA256SUMS, and its hash as
 *     registered), and the preserved LICENSE has the verified blob id.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EVIDENCE = 'docs/legal/upstream/oasis-engineering';
const LICENSE_BLOB = 'ff488ade23dc2bd8b3f417cb67339ef259c26508';
const OASIS = 'Copyright (c) 2025 Oasis Engineering';
const OURS = 'Copyright (c) 2026 Dewey Straughn';
const UPSTREAM = 'https://github.com/oasiseng/container_home_layout_tool';
const OASIS_SITE = 'https://oasisengineering.com';
const CONTAIN3R = 'https://github.com/agit8or1/contain3r';

const problems = [];
const fail = (m) => problems.push(m);
const read = (p) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p)) : (fail(`${p} is missing`), Buffer.alloc(0)));
const text = (p) => read(p).toString('utf8');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const gitBlob = (b) => createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b])).digest('hex');
const need = (p, s, what = s) => text(p).includes(s) || fail(`${p}: missing ${what}`);

/* 6. evidence (first: the LICENSE check uses it) */
const index = JSON.parse(text(`${EVIDENCE}/index.json`) || '{"snapshots":[]}');
if (!index.snapshots?.length) fail(`${EVIDENCE}/index.json lists no snapshot`);
let original = null;
for (const s of index.snapshots ?? []) {
  const dir = `${EVIDENCE}/snapshots/${s.id}`;
  const sums = read(`${dir}/SHA256SUMS`);
  if (sha256(sums) !== s.sha256OfSHA256SUMS) fail(`${dir}/SHA256SUMS differs from the hash registered in index.json (evidence must never be changed)`);
  for (const line of sums.toString().split('\n').filter(Boolean)) {
    const [hash, file] = line.split(/\s{2}/);
    if (sha256(read(`${dir}/${file}`)) !== hash) fail(`${dir}/${file} has changed since it was captured`);
  }
  const lic = read(`${dir}/files/LICENSE`);
  if (gitBlob(lic) !== LICENSE_BLOB) fail(`${dir}/files/LICENSE is not the original licence blob ${LICENSE_BLOB}`);
  else original ??= lic.toString('utf8');
}

/* 1. LICENSE */
const license = text('LICENSE');
if (original) {
  const expected = original.replace(`${OASIS}\n`, `${OASIS}\n${OURS}\n`);
  if (license !== expected) fail(`LICENSE must be the original MIT licence (${EVIDENCE}) with only "${OURS}" added after the Oasis line`);
}

/* 2. README */
const readme = text('README.md');
const h2 = [...readme.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
if (h2[0] !== 'Acknowledgments & Project Origins') fail(`README.md: the first section must be "Acknowledgments & Project Origins" (found "${h2[0]}")`);
const ack = readme.slice(readme.indexOf('## Acknowledgments & Project Origins'), readme.indexOf('\n## ', readme.indexOf('## Acknowledgments & Project Origins') + 5));
for (const s of [`(${UPSTREAM})`, `(${OASIS_SITE})`, '**Original Project:** Oasis Engineering', '**Continued Development & Enhancements:** Dewey Straughn', 'not affiliated with or endorsed by Oasis Engineering'])
  if (!ack.includes(s)) fail(`README.md acknowledgment: missing ${s}`);
const lic = readme.slice(readme.indexOf('## License'));
for (const s of ['2025 Oasis Engineering', '2026 Dewey Straughn', '(LICENSE)']) if (!lic.includes(s)) fail(`README.md License section: missing ${s}`);

/* 3. About page */
const about = 'apps/web/src/ui/About.tsx';
for (const s of ['id="about-acknowledgments"', 'Acknowledgments &amp; Project Origins', UPSTREAM, OASIS_SITE, CONTAIN3R, 'Copyright © 2025 Oasis Engineering', 'Copyright © 2026 Dewey Straughn', 'MIT License', 'not affiliated with or endorsed by Oasis Engineering', "rel: 'noopener noreferrer'"])
  need(about, s);

/* 4. distributed builds */
need('scripts/build-web.mjs', "join(ROOT, 'LICENSE'), join(OUT, 'LICENSE.txt')", 'LICENSE copied into the web build');
need('scripts/build-web.mjs', "'THIRD_PARTY_NOTICES.md'", 'THIRD_PARTY_NOTICES copied into the web build');
need('scripts/deploy.mjs', "join(ROOT, 'LICENSE'), join(stage, 'LICENSE.txt')", 'LICENSE copied into deployments');
need('scripts/deploy.mjs', "'THIRD_PARTY_NOTICES.md'", 'THIRD_PARTY_NOTICES copied into deployments');
need('THIRD_PARTY_NOTICES.md', 'Oasis Engineering');

/* 5. original notices in source files */
for (const [p, s] of [
  ['legacy/index.html', 'Copyright (c) 2025 Oasis Engineering'],
  ['legacy/app.js', 'Copyright (c) 2025 Oasis Engineering'],
  ['apps/web/public/index.html', 'Copyright (c) 2025 Oasis Engineering'],
  ['index.html', '(c) 2025 Oasis Engineering'],
])
  need(p, s, `original notice "${s}"`);

if (problems.length) {
  console.error(`Notice check failed (${problems.length}):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Notices intact: LICENSE, README, About page, builds, source headers, ${index.snapshots.length} evidence snapshot(s).`);
