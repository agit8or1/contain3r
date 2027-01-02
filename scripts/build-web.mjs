// Build the Phase 2 editor (apps/web) into apps/web/dist as a classic IIFE script, so it runs
// from file:// as well as any static host (ADR 0006). Usage: node scripts/build-web.mjs [--watch] [--dev]
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { build, context } from 'esbuild';
import { copyFile, mkdir, rename, rm, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { projectInfo } from './project-info.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WEB = join(ROOT, 'apps/web');
const OUT = join(WEB, 'dist');
const watch = process.argv.includes('--watch');

// Development status and changelog (≈ 90 KiB, only the About dialog shows them) are written to a
// separate script loaded on demand; the bundle carries the release and that script's name.
// A classic script (not fetch) so it also loads from file://.
function projectDetails() {
  const info = projectInfo(ROOT);
  const text = `window.__contain3rProjectInfo=${JSON.stringify({ status: info.status, changelog: info.changelog })};\n`;
  const hash = createHash('sha256').update(text).digest('hex').slice(0, 8).toUpperCase();
  return { release: info.release, file: `project-info.${hash}.js`, text };
}
let details = projectDetails();

const dev = process.argv.includes('--dev') || watch;

const zodEnglishOnly = {
  // zod (used by packages/catalog) re-exports ~60 translated error-message locales as
  // `z.locales`, which the bundler cannot drop (~250 KiB). Contain3r never uses them; zod's
  // English default is imported directly from locales/en.js and is unaffected.
  name: 'zod-english-only',
  setup(b) {
    // a stable id (not an absolute path): esbuild's content hash includes module paths, and
    // the build must not depend on where the repository is checked out
    b.onResolve({ filter: /^\.\.\/locales\/index\.js$/ }, (args) =>
      /[\\/]node_modules[\\/]zod[\\/]/.test(args.importer) ? { path: 'zod-locales-en-only', namespace: 'zod-locales', pluginData: { dir: join(dirname(args.importer), '../locales') } } : undefined,
    );
    b.onLoad({ filter: /.*/, namespace: 'zod-locales' }, (args) => ({ contents: `export { default as en } from './en.js';`, loader: 'js', resolveDir: args.pluginData.dir }));
  },
};

// Sample designs (≈ 50 KiB of builder code) are built here and written to a separate script loaded
// when a sample is opened; the bundle carries only their names, descriptions and storeys. Each
// design gets a fixed id and dates so the build stays deterministic (opening one gives it a new id).
async function sampleData() {
  const r = await build({
    stdin: { contents: `export { SAMPLE_DESIGNS, containerDims, sampleDesign } from './packages/model/src/v4/index.ts'; export { finishHome } from './packages/reports/src/checks/generate.ts';`, resolveDir: ROOT, loader: 'ts' },
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    plugins: [zodEnglishOnly],
    write: false,
    logLevel: 'silent',
  });
  const code = `data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString('base64')}`;
  const mod = await import(code);
  // every template is finished and given the better use of its floor here, which takes a while: shared among threads.
  // The work is limited by a count, never by the clock, so the result does not depend on the machine
  const ids = mod.SAMPLE_DESIGNS.map((x) => x.id);
  // kept for the exact code that made them, all of it; --fresh (deploys) makes them again
  const kept = join(ROOT, 'node_modules/.cache/contain3r-samples', `${createHash('sha256').update(process.version).update(code).digest('hex')}.json`);
  const before = process.argv.includes('--fresh') ? null : await readFile(kept, 'utf8').then(JSON.parse, () => null);
  if (before) ids.length = 0;
  const finishedHomes = before ?? {};
  const finisher = `import { parentPort, workerData } from 'node:worker_threads';
    const mod = await import(workerData);
    parentPort.on('message', (id) => parentPort.postMessage({ id, design: mod.finishHome(mod.sampleDesign(id)).design }));
    parentPort.postMessage({});`;
  await Promise.all(
    Array.from({ length: before ? 0 : Math.max(1, Math.min(4, availableParallelism() - 1)) }, () =>
      new Promise((resolve, reject) => {
        const w = new Worker(new URL(`data:text/javascript,${encodeURIComponent(finisher)}`), { workerData: code });
        w.on('error', reject);
        w.on('message', (m) => {
          if (m.id) finishedHomes[m.id] = m.design;
          const next = ids.shift();
          if (next) w.postMessage(next);
          else resolve(w.terminate());
        });
      }),
    ),
  );
  if (!before) {
    await mkdir(dirname(kept), { recursive: true });
    await writeFile(kept, JSON.stringify(finishedHomes));
  }
  const designs = {};
  const index = [];
  for (const x of mod.SAMPLE_DESIGNS) {
    const d = finishedHomes[x.id];
    d.id = `sample-${x.id}`;
    d.createdAt = d.updatedAt = '2026-01-01T00:00:00.000Z';
    designs[x.id] = d;
    const levels = new Set();
    let [boxes, beds, baths, area] = [0, 0, 0, 0];
    for (const e of Object.values(d.entities))
      if (e.kind === 'container') {
        boxes++;
        levels.add(e.levelId);
        const s = mod.containerDims(e);
        area += s.lengthMm * s.widthMm;
      } else if (e.kind === 'furniture') {
        if (/^bed/.test(e.type)) beds++;
        if (e.type === 'toilet') baths++;
      }
    index.push({ id: x.id, name: x.name, description: x.description, storeys: levels.size, boxes, beds, baths, areaSf: Math.round((area / 1e6) * 10.7639) });
  }
  const text = `window.__contain3rSamples=${JSON.stringify(designs)};\n`;
  const hash = createHash('sha256').update(text).digest('hex').slice(0, 8).toUpperCase();
  return { index, file: `samples.${hash}.js`, text };
}
let samples = await sampleData();


// Report builders and writers (bill of materials, shopping lists, project report, DOCX, XLSX and
// fflate, ≈ 45 KiB) run only when a report is made: built into a separate script loaded with the
// first report (apps/web/src/reportsLoader.ts), which keeps the editor under its size budget.
async function reportsData() {
  const r = await build({
    stdin: { contents: `export { isHvac, withElectrical, withHvac } from './packages/engine/src/index.ts'; export { racewaySides, serviceFits, serviceNotes, CONTAINER_PACK, applyCorrection, correcting, corrections, designCheck, designHealth, JOBS, bringHome, toSend, undoCorrection, withoutCorrection, findingOverlay, routesOf, fireScreen, wiringSketch, changeOverlay, costDifference, finishHome, homeTraits, answerEffect, exportState, readPdf, inspectPdf, bomReport, buildPlans, codeCheck, comparisonReport, constructionReport, editionFor, planCheck, readiness, structureCheck, projectReport, quoteRequest, shoppingReport, toDocx, toXlsx, delivering } from './packages/reports/src/index.ts'; import { serve } from './packages/reports/src/background.ts'; if (typeof window === 'undefined' && typeof importScripts === 'function') serve(self);`, resolveDir: ROOT, loader: 'ts' },
    bundle: true,
    format: 'iife',
    globalName: '__contain3rReports',
    target: ['es2022', 'chrome110', 'firefox115', 'safari16'],
    minify: !dev,
    legalComments: 'eof',
    banner: { js: '/*! Contain3r report writers | MIT License | bundles fflate (MIT, Arjun Barrett). See docs/THIRD-PARTY.md. */' },
    plugins: [zodEnglishOnly],
    write: false,
    logLevel: 'silent',
  });
  const text = r.outputFiles[0].text;
  const hash = createHash('sha256').update(text).digest('hex').slice(0, 8).toUpperCase();
  return { file: `reports.${hash}.js`, text };
}

let reports = await reportsData();

// The server, supplier, catalog and data-source dialogs (≈ 120 KiB) open only on request: built
// into a separate script loaded with the first one (apps/web/src/serverPanelsLoader.tsx), which
// keeps the editor under its size budget. React, the editor hooks and the server client are the
// editor's own (globalThis.__contain3rShared), so both use one React, one context, one session.
const SHARED = { react: 'react', 'react/jsx-runtime': 'react/jsx-runtime', [join(WEB, 'src/ui/hooks')]: 'hooks', [join(WEB, 'src/ui/api')]: 'api', [join(WEB, 'src/matchingStore')]: 'matching', [join(WEB, 'src/samples')]: 'samples', [join(WEB, 'src/reportsLoader')]: 'reports', [join(WEB, 'src/background')]: 'background', [join(WEB, 'src/version')]: 'version', [join(WEB, 'src/problems')]: 'problems', [join(WEB, 'src/view3dLoader')]: 'view3d' };
const fromEditor = {
  name: 'from-editor',
  setup(b) {
    b.onResolve({ filter: /^react(\/jsx-runtime)?$/ }, (args) => ({ path: SHARED[args.path], namespace: 'c3shared' }));
    b.onResolve({ filter: /^\.\.?\/(ui\/)?(hooks|api|matchingStore|samples|reportsLoader|background|version|problems|view3dLoader)$/ }, (args) => {
      const key = SHARED[join(args.resolveDir, args.path)];
      return key ? { path: key, namespace: 'c3shared' } : undefined;
    });
    b.onLoad({ filter: /.*/, namespace: 'c3shared' }, (args) => ({ contents: `module.exports = globalThis.__contain3rShared[${JSON.stringify(args.path)}];`, loader: 'js' }));
  },
};
/** an on-demand script of panels that take React, hooks and the server client from the editor */
async function sideScript(entry, globalName, prefix, title) {
  const r = await build({
    entryPoints: [join(WEB, entry)],
    bundle: true,
    format: 'iife',
    globalName,
    target: ['es2022', 'chrome110', 'firefox115', 'safari16'],
    jsx: 'automatic',
    minify: !dev,
    legalComments: 'eof',
    banner: { js: `/*! Contain3r ${title} | MIT License | See docs/THIRD-PARTY.md. */` },
    define: { 'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production') },
    plugins: [fromEditor, zodEnglishOnly],
    write: false,
    logLevel: 'silent',
  });
  const text = r.outputFiles[0].text;
  const hash = createHash('sha256').update(text).digest('hex').slice(0, 8).toUpperCase();
  return { file: `${prefix}.${hash}.js`, text };
}
const serverPanelsData = () => sideScript('src/serverPanels.ts', '__contain3rServerPanels', 'server-panels', 'server dialogs');
// The construction panels of the Quantities tab (insulation, structure, weatherproofing) load with
// the tab (apps/web/src/constructionPanelsLoader.tsx): the editor keeps the engine, they bring the UI.
const constructionPanelsData = () => sideScript('src/constructionPanels.ts', '__contain3rConstructionPanels', 'construction-panels', 'construction panels');
// The design wizard (form and layout builder) loads when it is first opened (apps/web/src/wizardLoader.tsx).
const wizardData = () => sideScript('src/wizard.ts', '__contain3rWizard', 'wizard', 'design wizard');

// Samples, build plans, allowances and help load with the first of these dialogs (apps/web/src/dialogsLoader.tsx).
const dialogsData = () => sideScript('src/dialogs.ts', '__contain3rDialogs', 'dialogs', 'dialogs');

// The 3D engine (three.js, the viewport and its pane) loads with the first 3D view (apps/web/src/view3dLoader.tsx).
const view3dData = () => sideScript('src/view3d.ts', '__contain3rView3D', 'view3d', '3D view | bundles three.js (MIT, three.js authors)');

let view3d = await view3dData();
let serverPanels = await serverPanelsData();
let constructionPanels = await constructionPanelsData();
let wizard = await wizardData();
let dialogs = await dialogsData();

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
  outdir: OUT,
  // content-hashed names: a deployment can never be mixed with cached files of an older one
  // (named after the build, from the content alone: esbuild's own [hash] also depends on the folder of the checkout)
  entryNames: 'app',
  plugins: [
    {
      // release, development status and changelog, generated from committed files (scripts/project-info.mjs)
      name: 'project-info',
      setup(b) {
        b.onResolve({ filter: /^contain3r:project-info$/ }, () => ({ path: 'project-info', namespace: 'contain3r' }));
        b.onResolve({ filter: /^contain3r:samples$/ }, () => ({ path: 'samples', namespace: 'contain3r' }));
        b.onResolve({ filter: /^contain3r:reports$/ }, () => ({ path: 'reports', namespace: 'contain3r' }));
        b.onResolve({ filter: /^contain3r:server-panels$/ }, () => ({ path: 'server-panels', namespace: 'contain3r' }));
        b.onResolve({ filter: /^contain3r:construction-panels$/ }, () => ({ path: 'construction-panels', namespace: 'contain3r' }));
        b.onResolve({ filter: /^contain3r:wizard$/ }, () => ({ path: 'wizard', namespace: 'contain3r' }));
        b.onResolve({ filter: /^contain3r:dialogs$/ }, () => ({ path: 'dialogs', namespace: 'contain3r' }));
        b.onResolve({ filter: /^contain3r:view3d$/ }, () => ({ path: 'view3d', namespace: 'contain3r' }));
        b.onLoad({ filter: /^view3d$/, namespace: 'contain3r' }, async () => {
          if (watch) view3d = await view3dData();
          return { contents: JSON.stringify({ file: view3d.file }), loader: 'json' };
        });
        b.onLoad({ filter: /^dialogs$/, namespace: 'contain3r' }, async () => {
          if (watch) dialogs = await dialogsData();
          return { contents: JSON.stringify({ file: dialogs.file }), loader: 'json' };
        });
        b.onLoad({ filter: /^wizard$/, namespace: 'contain3r' }, async () => {
          if (watch) wizard = await wizardData();
          return { contents: JSON.stringify({ file: wizard.file }), loader: 'json' };
        });
        b.onLoad({ filter: /^construction-panels$/, namespace: 'contain3r' }, async () => {
          if (watch) constructionPanels = await constructionPanelsData();
          return { contents: JSON.stringify({ file: constructionPanels.file }), loader: 'json' };
        });
        b.onLoad({ filter: /^server-panels$/, namespace: 'contain3r' }, async () => {
          if (watch) serverPanels = await serverPanelsData();
          return { contents: JSON.stringify({ file: serverPanels.file }), loader: 'json' };
        });
        b.onLoad({ filter: /^reports$/, namespace: 'contain3r' }, async () => {
          if (watch) reports = await reportsData();
          return { contents: JSON.stringify({ file: reports.file }), loader: 'json', watchFiles: [join(ROOT, 'packages/reports/src/index.ts')] };
        });
        b.onLoad({ filter: /^project-info$/, namespace: 'contain3r' }, () => ({
          contents: JSON.stringify({ release: (details = projectDetails()).release, detailsFile: details.file }),
          loader: 'json',
          watchFiles: [join(ROOT, 'release.json'), join(ROOT, 'docs/status/acceptance.json'), join(ROOT, 'CHANGELOG.md')],
        }));
        b.onLoad({ filter: /^samples$/, namespace: 'contain3r' }, async () => {
          if (watch) samples = await sampleData();
          return { contents: JSON.stringify({ index: samples.index, file: samples.file }), loader: 'json', watchFiles: [join(ROOT, 'packages/model/src/v4/samples.ts')] };
        });
      },
    },
    zodEnglishOnly,
  ],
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

async function writeIndex(js, css) {
  const html = (await readFile(join(WEB, 'public/index.html'), 'utf8')).replace('href="app.css"', `href="${css}"`).replace('src="app.js"', `src="${js}"`);
  if (!html.includes(js) || !html.includes(css)) throw new Error('index.html template must reference app.js and app.css');
  await writeFile(join(OUT, 'index.html'), html);
}

async function writeDetails() {
  await writeFile(join(OUT, details.file), details.text);
  await writeFile(join(OUT, samples.file), samples.text);
  await writeFile(join(OUT, reports.file), reports.text);
  await writeFile(join(OUT, serverPanels.file), serverPanels.text);
  await writeFile(join(OUT, constructionPanels.file), constructionPanels.text);
  await writeFile(join(OUT, wizard.file), wizard.text);
  await writeFile(join(OUT, dialogs.file), dialogs.text);
  await writeFile(join(OUT, view3d.file), view3d.text);
}

async function copyStatic() {
  await mkdir(join(OUT, 'vendor'), { recursive: true });
  await mkdir(join(OUT, 'fonts'), { recursive: true });
  // jsPDF and the Inter font are shared with the classic studio (single vendored copy in legacy/vendor)
  await copyFile(join(ROOT, 'legacy/vendor/jspdf.umd.min.js'), join(OUT, 'vendor/jspdf.umd.min.js'));
  // the PDFs' own font as a classic script (not fetched: that fails from file://)
  const face = async (n) => (await readFile(join(ROOT, `apps/web/assets/fonts/Arimo-${n}.ttf`))).toString('base64');
  await writeFile(join(OUT, 'vendor/pdf-fonts.js'), `globalThis.__contain3rPdfFonts=${JSON.stringify({ normal: await face('Regular'), bold: await face('Bold'), italic: await face('Italic') })};\n`);
  await copyFile(join(ROOT, 'apps/web/assets/fonts/Arimo-OFL.txt'), join(OUT, 'fonts/Arimo-OFL.txt'));
  // loaded with the first PDF report (apps/web/src/reportPdf.ts), not bundled: keeps the editor under its size budget
  await copyFile(join(ROOT, 'node_modules/qrcode-generator/dist/qrcode.js'), join(OUT, 'vendor/qrcode.js'));
  await copyFile(join(ROOT, 'legacy/vendor/fonts/InterVariable.woff2'), join(OUT, 'fonts/InterVariable.woff2'));
  await copyFile(join(ROOT, 'legacy/vendor/fonts/Inter-LICENSE.txt'), join(OUT, 'fonts/Inter-LICENSE.txt'));
  await copyFile(join(ROOT, 'LICENSE'), join(OUT, 'LICENSE.txt'));
  await copyFile(join(ROOT, 'THIRD_PARTY_NOTICES.md'), join(OUT, 'THIRD_PARTY_NOTICES.txt'));
}

if (watch) {
  await rm(OUT, { recursive: true, force: true });
  await copyStatic();
  await writeIndex('app.js', 'app.css');
  await writeDetails();
  const ctx = await context({ ...options, metafile: false });
  await ctx.watch();
  console.log('watching apps/web/src …');
} else {
  await rm(OUT, { recursive: true, force: true });
  await copyStatic();
  const r = await build(options);
  await writeDetails();
  const named = async (ext) => {
    if (dev) return `app.${ext}`;
    const hash = createHash('sha256').update(await readFile(join(OUT, `app.${ext}`))).digest('hex').slice(0, 8).toUpperCase();
    await rename(join(OUT, `app.${ext}`), join(OUT, `app.${hash}.${ext}`));
    return `app.${hash}.${ext}`;
  };
  const jsName = await named('js');
  const cssName = await named('css');
  await writeIndex(jsName, cssName);
  // BUNDLE_META=<file>: write esbuild's metafile there (what takes the space in the editor bundle)
  if (process.env.BUNDLE_META) await writeFile(process.env.BUNDLE_META, JSON.stringify(r.metafile));
  // styles.css imports the font by URL (fonts/…), which is left as-is for the copied file
  const js = await readFile(join(OUT, jsName));
  const css = await readFile(join(OUT, cssName));
  await writeFile(join(OUT, 'build-info.json'), JSON.stringify({ app: jsName, styles: cssName, appJsBytes: js.length, appCssBytes: css.length, projectInfo: details.file, projectInfoBytes: Buffer.byteLength(details.text), inputs: Object.keys(r.metafile.inputs).length }, null, 2) + '\n');
  console.log(`${jsName} ${(js.length / 1024).toFixed(0)} KiB, ${cssName} ${(css.length / 1024).toFixed(0)} KiB`);
}
