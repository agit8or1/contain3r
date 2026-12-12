// Build the Phase 2 editor (apps/web) into apps/web/dist as a classic IIFE script, so it runs
// from file:// as well as any static host (ADR 0006). Usage: node scripts/build-web.mjs [--watch] [--dev]
import { build, context } from 'esbuild';
import { copyFile, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WEB = join(ROOT, 'apps/web');
const OUT = join(WEB, 'dist');
const watch = process.argv.includes('--watch');
const dev = process.argv.includes('--dev') || watch;

const banner =
  '/*! Contain3r editor | MIT License | Copyright (c) 2025 Oasis Engineering and Contain3r contributors.\n' +
  ' * Based on Oasis Container Home Studio (https://github.com/oasiseng/container_home_layout_tool).\n' +
  ' * Bundles React, React DOM, scheduler (MIT, Meta Platforms), Immer (MIT), RBush and quickselect (ISC, Vladimir Agafonkin),\n' +
  ' * three.js (MIT, three.js authors) and zod (MIT, Colin McDonnell). See docs/THIRD-PARTY.md. */';

const options = {
  entryPoints: [join(WEB, 'src/main.tsx')],
  bundle: true,
  format: 'iife',
  target: ['es2022', 'chrome110', 'firefox115', 'safari16'],
  outfile: join(OUT, 'app.js'),
  jsx: 'automatic',
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  legalComments: 'eof',
  banner: { js: banner, css: '/*! Contain3r editor | MIT License */' },
  define: { 'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production') },
  loader: { '.woff2': 'file' },
  logLevel: 'info',
  metafile: true,
  external: ['fonts/*'],
};

async function copyStatic() {
  await mkdir(join(OUT, 'vendor'), { recursive: true });
  await mkdir(join(OUT, 'fonts'), { recursive: true });
  await copyFile(join(WEB, 'public/index.html'), join(OUT, 'index.html'));
  // jsPDF and the Inter font are shared with the classic studio (single vendored copy in legacy/vendor)
  await copyFile(join(ROOT, 'legacy/vendor/jspdf.umd.min.js'), join(OUT, 'vendor/jspdf.umd.min.js'));
  await copyFile(join(ROOT, 'legacy/vendor/fonts/InterVariable.woff2'), join(OUT, 'fonts/InterVariable.woff2'));
  await copyFile(join(ROOT, 'legacy/vendor/fonts/Inter-LICENSE.txt'), join(OUT, 'fonts/Inter-LICENSE.txt'));
  await copyFile(join(ROOT, 'LICENSE'), join(OUT, 'LICENSE.txt'));
}

if (watch) {
  await rm(OUT, { recursive: true, force: true });
  await copyStatic();
  const ctx = await context({ ...options, metafile: false });
  await ctx.watch();
  console.log('watching apps/web/src …');
} else {
  await rm(OUT, { recursive: true, force: true });
  await copyStatic();
  const r = await build(options);
  // styles.css imports the font by URL (fonts/…), which is left as-is for the copied file
  const js = await readFile(join(OUT, 'app.js'));
  const css = await readFile(join(OUT, 'app.css')).catch(() => Buffer.alloc(0));
  await writeFile(join(ROOT, 'apps/web/dist/build-info.json'), JSON.stringify({ appJsBytes: js.length, appCssBytes: css.length, inputs: Object.keys(r.metafile.inputs).length }, null, 2) + '\n');
  console.log(`app.js ${(js.length / 1024).toFixed(0)} KiB, app.css ${(css.length / 1024).toFixed(0)} KiB`);
}
