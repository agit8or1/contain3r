// License compliance: every package that ships (web bundle and API runtime dependency trees) must
// carry an allowed open-source licence. Development-only tools are listed separately and not
// distributed. Exit 1 on an unknown or disallowed licence.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './project-info.mjs';

const ALLOWED = new Set(['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'BlueOak-1.0.0', 'CC0-1.0', 'Unlicense', 'MIT OR Apache-2.0', '(MIT OR Apache-2.0)', '(MIT OR CC0-1.0)']);
const DEV_ONLY_OK = new Set([...ALLOWED, 'MPL-2.0', 'Python-2.0', 'CC-BY-4.0']);

function pkg(name, from) {
  for (let d = from; ; d = join(d, '..')) {
    const p = join(d, 'node_modules', name, 'package.json');
    if (existsSync(p)) return { json: JSON.parse(readFileSync(p, 'utf8')), dir: join(d, 'node_modules', name) };
    if (d === ROOT || d === '/') return null;
  }
}
const lic = (j) => (typeof j.license === 'string' ? j.license : j.license?.type) ?? (j.licenses ?? []).map((x) => x.type ?? x).join(' OR ') ?? 'UNKNOWN';

function tree(roots, base) {
  const seen = new Map();
  const walk = (name, from) => {
    const p = pkg(name, from);
    if (!p) return;
    const key = `${p.json.name}@${p.json.version}`;
    if (seen.has(key)) return;
    seen.set(key, lic(p.json) || 'UNKNOWN');
    for (const d of Object.keys(p.json.dependencies ?? {})) walk(d, p.dir);
  };
  for (const r of roots) walk(r, base);
  return seen;
}

const shipped = new Map();
for (const ws of ['apps/web', 'apps/api']) {
  const j = JSON.parse(readFileSync(join(ROOT, ws, 'package.json'), 'utf8'));
  for (const [k, v] of tree(Object.keys(j.dependencies ?? {}), join(ROOT, ws))) shipped.set(k, v);
}
const root = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const dev = tree(Object.keys(root.devDependencies ?? {}), ROOT);

const bad = [...shipped].filter(([, l]) => !ALLOWED.has(l));
const badDev = [...dev].filter(([k, l]) => !shipped.has(k) && !DEV_ONLY_OK.has(l));
const count = (m) => Object.entries([...m.values()].reduce((a, l) => ((a[l] = (a[l] ?? 0) + 1), a), {})).map(([l, n]) => `${l} ${n}`).join(', ');
console.log(`Shipped packages: ${shipped.size} (${count(shipped)})`);
console.log(`Development-only packages: ${dev.size} (${count(dev)})`);
for (const [k, l] of bad) console.error(`NOT ALLOWED in a shipped package: ${k} — ${l}`);
for (const [k, l] of badDev) console.error(`Review development dependency licence: ${k} — ${l}`);
process.exit(bad.length || badDev.length ? 1 : 0);
