/**
 * The quality gate of the templates: every home the program can offer goes through all steps of
 * packages/reports/test/template-gate.ts, and docs/TEMPLATE-QUALITY.md says how it went.
 *   npm run gate:templates                 all of them; --only=<part of an id>  some, without writing the report
 *   GATE_WORKERS=3                         processes side by side
 * Ends with 1 when a template fails a step: it is not to be released like that.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? '';
const N = Math.max(1, Number(process.env.GATE_WORKERS ?? 3));

if (process.argv[2] === '--part') {
  const require = createRequire(import.meta.url);
  const [, , , bundle, part, pattern = ''] = process.argv;
  // what the page loads as scripts with the first PDF
  globalThis.jspdf = { jsPDF: require(join(ROOT, 'legacy/vendor/jspdf.umd.min.js')).jsPDF };
  globalThis.qrcode = require('qrcode-generator');
  const face = (n) => readFileSync(join(ROOT, `apps/web/assets/fonts/Arimo-${n}.ttf`)).toString('base64');
  globalThis.__contain3rPdfFonts = { normal: face('Regular'), bold: face('Bold'), italic: face('Italic') };
  const { gate, templates, reportPdf } = await import(bundle);
  for (const [i, t] of templates().filter((x) => x.id.includes(pattern)).entries())
    if (i % N === Number(part)) process.stdout.write(`@@${JSON.stringify(await gate(t, reportPdf))}\n`);
  process.exit(0);
}

const dir = await mkdtemp(join(tmpdir(), 'template-gate-'));
const results = [];
let broken = 0;
try {
  const bundle = join(dir, 'gate.mjs');
  await build({
    stdin: { contents: "export * from './packages/reports/test/template-gate.ts'; export * from './packages/reports/test/templates.ts'; export { reportPdf } from './apps/web/src/reportPdf.ts';", resolveDir: ROOT, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error',
    // the page's own scripts (3D view, dialogs) are not needed for a PDF
    plugins: [{ name: 'page', setup(b) { b.onResolve({ filter: /^contain3r:/ }, (a) => ({ path: a.path, namespace: 'page' })); b.onLoad({ filter: /.*/, namespace: 'page' }, () => ({ contents: 'export default ""' })); } }],
  });
  await Promise.all(Array.from({ length: N }, (_, k) => new Promise((done) => {
    const c = spawn(process.execPath, [fileURLToPath(import.meta.url), '--part', bundle, `${k}`, only], { env: { ...process.env, GATE_WORKERS: `${N}` }, stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    c.stdout.on('data', (b) => {
      text += b;
      for (let at; (at = text.indexOf('\n')) >= 0; text = text.slice(at + 1)) {
        if (!text.startsWith('@@')) continue;
        const r = JSON.parse(text.slice(2, at));
        results.push(r);
        const bad = Object.entries(r.failed);
        console.log(`${bad.length ? 'FAILED' : 'passed'}  ${r.id}  ${(r.ms / 1000).toFixed(1)} s${bad.map(([s, w]) => `\n        ${s}: ${w.join(' | ')}`).join('')}`);
      }
    });
    c.on('close', (code) => { if (code) broken++; done(); });
  })));
} finally {
  await rm(dir, { recursive: true, force: true });
}
const bad = results.filter((r) => Object.keys(r.failed).length);
console.log(`${results.length} templates, ${bad.length} failed${broken ? `, ${broken} processes stopped early` : ''}`);
if (!only && !broken) {
  results.sort((a, b) => a.id.localeCompare(b.id));
  const cell = (s) => `${s}`.replace(/\|/g, '/');
  const lines = [
    '# Quality of the templates',
    '',
    'Written by `npm run gate:templates`; do not edit. Every sample, and every layout and kind of building of the design wizard, is',
    'made, finished and put through fifteen steps: ' + 'rooms, geometry, furniture, ways through, utilities, Auto-Correct, Auto-Correct once more, saving and reading, the 2D plans, the 3D parts, a whole PDF of the build plans, materials, costs and the whole check.',
    '',
    `**${results.length} templates, ${bad.length ? `${bad.length} not ready to release` : 'none with a failed step'}.**`,
    '',
    'A pass is about the drawing. No template is an engineered design: *for a professional* and *not entered* count what stays open in each',
    'one, and *may stay* names problems that wait for an answer of the owner, with the reasons in `packages/reports/test/may-stay.ts`.',
    '',
    '| Template | Result | Problems as drawn | Corrections | Problems left | For a professional | Not entered | May stay | Sheets |',
    '|---|---|---:|---:|---:|---:|---:|---|---:|',
    ...results.map((r) => `| ${cell(r.label)} (\`${r.id}\`) | ${Object.keys(r.failed).length ? `Failed: ${Object.keys(r.failed).join(', ')}` : 'Passed'} | ${r.before} | ${r.corrected} | ${r.after} | ${r.open.professional} | ${r.open.missing} | ${r.open.mayStay.map((x) => `\`${x}\``).join(', ')} | ${r.sheets} |`),
    ...(bad.length ? ['', '## What failed', '', ...bad.flatMap((r) => [`- \`${r.id}\``, ...Object.entries(r.failed).map(([s, w]) => `  - ${s}: ${w.map(cell).join('; ')}`)])] : []),
    '',
  ];
  await writeFile(join(ROOT, 'docs/TEMPLATE-QUALITY.md'), lines.join('\n'));
}
process.exit(bad.length || broken ? 1 : 0);
