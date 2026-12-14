// Documentation consistency: relative links in Markdown files point to files that exist, the
// README carries the generated status block, and the version in release.json matches package.json.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { ROOT } from './project-info.mjs';

const md = [];
const walk = (d) => {
  for (const n of readdirSync(d)) {
    if (['node_modules', '.git', 'test-results', 'coverage', 'playwright-report', 'dist'].includes(n)) continue;
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith('.md')) md.push(p);
  }
};
walk(ROOT);
const errors = [];
for (const f of md) {
  const text = readFileSync(f, 'utf8').replace(/```[\s\S]*?```/g, '');
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = m[1];
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const path = decodeURIComponent(target.split('#')[0].split('?')[0]);
    if (!path) continue;
    if (!existsSync(join(dirname(f), path))) errors.push(`${relative(ROOT, f)}: broken link ${target}`);
  }
}
const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
if (!readme.includes('<!-- status:start') || !readme.includes('docs/status/dev-status.svg')) errors.push('README.md: the generated status block is missing');
const rel = JSON.parse(readFileSync(join(ROOT, 'release.json'), 'utf8')).version;
const pk = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
if (rel !== pk) errors.push(`release.json version ${rel} differs from package.json ${pk}`);
for (const e of errors) console.error(e);
console.log(`${md.length} Markdown files checked, ${errors.length} problem(s).`);
process.exit(errors.length ? 1 : 0);
