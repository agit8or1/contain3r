/**
 * Measures every home the program can offer: floor, halls, floor of no use, bedrooms, score, findings, cost.
 *   npm run audit:designs                      a table on the screen
 *     --out=<file.json>                        the figures, to compare with later
 *     --only=<part of an id>                   some of them; several with commas
 *     --before=<file.json>                     beside each figure the one from that file
 *     AUDIT_WORKERS=2                          processes side by side
 * Ends with 1 when a home could not be made or measured: none is skipped silently.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);

if (process.argv[2] === '--part') {
  // one home after another, as they are handed out
  const { auditRow, templates } = await import(pathToFileURL(process.argv[3]).href);
  const all = new Map(templates().map((t) => [t.id, t]));
  process.on('message', (id) => {
    if (id === null) process.exit(0);
    let row;
    try {
      row = auditRow(all.get(id));
    } catch (e) {
      row = { id, error: String(e?.stack ?? e).slice(0, 600) };
    }
    process.send(row);
  });
  process.send('ready');
} else {
  const N = Math.max(1, Number(process.env.AUDIT_WORKERS ?? 2));
  const dir = await mkdtemp(join(tmpdir(), 'design-audit-'));
  try {
    const bundle = join(dir, 'audit.mjs');
    await build({
      stdin: { contents: "export * from './packages/reports/test/design-audit.ts'; export * from './packages/reports/test/templates.ts';", resolveDir: ROOT, loader: 'ts' },
      bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error',
    });
    const { templates } = await import(pathToFileURL(bundle).href);
    const only = arg('only')?.split(',');
    const ids = templates().map((t) => t.id).filter((id) => !only || only.some((o) => id.includes(o)));
    const queue = [...ids];
    const rows = [];
    await Promise.all(Array.from({ length: Math.min(N, ids.length) }, () => new Promise((done) => {
      const c = spawn(process.execPath, [fileURLToPath(import.meta.url), '--part', bundle], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
      let now = null;
      c.on('message', (m) => {
        if (m !== 'ready') {
          rows.push(m);
          console.error(`${rows.length}/${ids.length} ${m.id}${m.error ? ` ERROR ${m.error}` : ` ${(m.ms / 1000).toFixed(1)} s`}`);
        }
        now = queue.shift() ?? null;
        c.send(now);
      });
      c.on('close', (code) => {
        if (code && now) rows.push({ id: now, error: `the process ended with ${code}` });
        done();
      });
    })));
    rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    if (arg('out')) await writeFile(arg('out'), `${JSON.stringify(rows)}\n`);
    const before = new Map((arg('before') ? JSON.parse(await readFile(arg('before'), 'utf8')) : []).map((r) => [r.id, r]));
    const pct = (f, k) => (100 * f[k]) / f.floorMm2;
    const cell = (r, get, digits = 0) => {
      const was = before.get(r.id);
      const v = get(r.finished);
      return `${was && !was.error ? `${get(was.finished)?.toFixed(digits) ?? '–'} → ` : ''}${v?.toFixed(digits) ?? '–'}`;
    };
    console.log('| Home | Containers | Finished sq ft | Halls % | No use % | Free, not in use % | Bedrooms sq ft | Score | Left |\n|---|---:|---:|---:|---:|---:|---|---:|---:|');
    for (const r of rows) {
      if (r.error) console.log(`| ${r.id} | ERROR ${r.error.split('\n')[0]} |`);
      else console.log(`| ${r.id} | ${cell(r, (f) => f.containers)} | ${cell(r, (f) => f.floorMm2 / 92903)} | ${cell(r, (f) => pct(f, 'hallMm2'))} | ${cell(r, (f) => pct(f, 'spareMm2'))} | ${cell(r, (f) => pct(f, 'freeMm2'))} | ${r.finished.bedrooms.map((b) => Math.round(b.areaMm2 / 92903)).join(' ')} | ${cell(r, (f) => f.score)} | ${r.left.length} |`);
    }
    const lost = [...ids.filter((id) => !rows.some((r) => r.id === id)), ...rows.filter((r) => r.error).map((r) => r.id)];
    if (lost.length) {
      console.error(`Not measured: ${lost.join(', ')}`);
      process.exitCode = 1;
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
