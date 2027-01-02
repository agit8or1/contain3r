/**
 * Pictures of the PDF pages and of the plan in the editor, against stored ones (directive section 17). Each is
 * kept as a grid of how dark it is, so that another machine's edges of letters do not matter and a missing wall,
 * a clipped sheet or a table on the wrong page does. After a change that is meant:
 *   UPDATE_PICTURES=1 npx playwright test tests/e2e/pictures.spec.ts
 * and look at the pages themselves in test-results/pictures before committing tests/fixtures/pictures.json.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const STORE = 'tests/fixtures/pictures.json';
const OUT = 'test-results/pictures';
const [COLS, ROWS] = [96, 64];
/** a cell counts as changed from here, of 255 */
const CELL = 14;
/** share of the cells that may differ: the date and the version in the title block, edges of letters */
const MAY = 0.012;
type Grid = string;
const stored = (): Record<string, Grid> => (existsSync(STORE) ? JSON.parse(readFileSync(STORE, 'utf8')) : {});
const cells = (g: Grid) => [...Buffer.from(g, 'base64')];
const apart = (a: Grid, b: Grid) => {
  const [x, y] = [cells(a), cells(b)];
  return x.length !== y.length ? 1 : x.filter((v, i) => Math.abs(v - y[i]!) > CELL).length / x.length;
};

test.beforeEach(async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-file-menu');
  await page.click('#menu-samples');
  await page.click('#sample-townhouse');
  await expect(page.locator('#samples-modal')).toHaveCount(0);
});

async function pdf(page: Page, parts = /-(plans|electrical|plumbing|schedules|elevations)$/): Promise<Buffer> {
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'build-plans' }));
  await expect(page.locator('#btn-build-plans')).toBeVisible();
  for (const x of await page.locator('input[id^="build-plans-"][type="checkbox"]').all()) await x.setChecked(parts.test((await x.getAttribute('id'))!));
  await page.click('#btn-build-plans');
  await expect(page.locator('#export-precheck')).toBeVisible({ timeout: 40_000 });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 240_000 }), page.click('#btn-precheck-export')]);
  return readFileSync(await dl.path());
}
/** each page as a grid, with its picture */
async function grids(page: Page, file: Buffer): Promise<{ grid: Grid; png: string }[]> {
  const lib = (f: string) => readFileSync(`node_modules/pdfjs-dist/build/${f}`);
  const files: Record<string, [string, string | Buffer]> = {
    'index.html': ['text/html', `<!doctype html><meta charset="utf-8"><script type="module">import './pdf.worker.mjs'; import * as pdfjs from './pdf.mjs'; window.__pdfjs = pdfjs;</script>`],
    'pdf.mjs': ['text/javascript', lib('pdf.mjs')],
    'pdf.worker.mjs': ['text/javascript', lib('pdf.worker.mjs')],
    'plans.pdf': ['application/pdf', file],
  };
  const p = await page.context().newPage();
  await p.route('**/__pages/*', (r) => {
    const f = files[r.request().url().split('/').pop()!];
    return f ? r.fulfill({ status: 200, contentType: f[0], body: f[1] }) : r.fulfill({ status: 404, body: '' });
  });
  await p.goto('/__pages/index.html');
  await p.waitForFunction(() => (window as any).__pdfjs);
  const out = await p.evaluate(
    async ([cols, rows]) => {
      const doc = await (window as any).__pdfjs.getDocument({ data: new Uint8Array(await (await fetch('plans.pdf')).arrayBuffer()) }).promise;
      const list: { grid: string; png: string }[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const pg = await doc.getPage(i);
        const v1 = pg.getViewport({ scale: 1 });
        const viewport = pg.getViewport({ scale: 1200 / v1.width });
        const cv = document.createElement('canvas');
        [cv.width, cv.height] = [1200, Math.round(viewport.height)];
        const ctx = cv.getContext('2d', { willReadFrequently: true })!;
        await pg.render({ canvasContext: ctx, viewport }).promise;
        const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
        const sum = new Float64Array(cols! * rows!);
        const n = new Float64Array(cols! * rows!);
        for (let y = 0; y < cv.height; y++)
          for (let x = 0; x < cv.width; x++) {
            const c = Math.floor((y * rows!) / cv.height) * cols! + Math.floor((x * cols!) / cv.width);
            const k = (y * cv.width + x) * 4;
            sum[c]! += 255 - (px[k]! + px[k + 1]! + px[k + 2]!) / 3;
            n[c]!++;
          }
        list.push({ grid: btoa(String.fromCharCode(...sum.map((s, j) => Math.round(s / n[j]!)))), png: cv.toDataURL('image/png').split(',')[1]! });
      }
      return list;
    },
    [COLS, ROWS] as const,
  );
  await p.close();
  return out;
}

/** the pages against the stored ones of that home; with UPDATE_PICTURES they are stored */
function compare(home: string, pages: readonly { grid: Grid; png: string }[]) {
  mkdirSync(OUT, { recursive: true });
  const file = (i: number) => `${OUT}/${home}-${String(i + 1).padStart(2, '0')}.png`;
  pages.forEach((x, i) => writeFileSync(file(i), Buffer.from(x.png, 'base64')));
  const all = stored();
  const was = Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(`${home} `)));
  if (process.env.UPDATE_PICTURES) {
    const others = Object.entries(all).filter(([k]) => !k.startsWith(`${home} `));
    writeFileSync(STORE, JSON.stringify(Object.fromEntries([...others, ...pages.map((x, i) => [`${home} ${i + 1}`, x.grid])].sort(([a], [b]) => String(a).localeCompare(String(b), 'en', { numeric: true }))), null, 1) + '\n');
    return;
  }
  expect(pages.length, 'number of pages').toBe(Object.keys(was).length);
  for (const [i, x] of pages.entries()) expect.soft(apart(x.grid, was[`${home} ${i + 1}`]!), `page ${i + 1} (${file(i)})`).toBeLessThan(MAY);
}

test('every page of the plans looks as it did', async ({ page }) => {
  test.setTimeout(45_000);
  compare('townhouse', await grids(page, await pdf(page)));
});

test('every page of the whole set of the courtyard home looks as it did', async ({ page }) => {
  test.setTimeout(500_000);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('courtyard-six'));
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(/^Courtyard/);
  // the 3D views have a test of their own: another machine draws them a little otherwise
  compare('courtyard', await grids(page, await pdf(page, /^(?!.*-(views|dimensions|ceilings|brief|wetrooms)$)/)));
});

test('furniture that is gone is seen', async ({ page }) => {
  test.setTimeout(45_000);
  test.skip(!!process.env.UPDATE_PICTURES, 'pictures are being renewed');
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    const c = Object.values(ed.store.doc.entities).filter((e: any) => e.kind === 'furniture').map((e: any) => e.id);
    const d = structuredClone(ed.store.doc);
    for (const id of c) delete d.entities[id as string];
    return ed.openNewDesign(d, 'Opened');
  });
  const pages = await grids(page, await pdf(page));
  const was = Object.entries(stored()).flatMap(([k, v]) => (k.startsWith('townhouse ') ? [v] : []));
  expect(Math.max(...pages.map((x, i) => (was[i] ? apart(x.grid, was[i]!) : 1)))).toBeGreaterThan(MAY * 2);
});

test('the plan in the editor looks as it did', async ({ page }) => {
  // the canvas alone: the panels around it are other tests' business
  const grid = await page.evaluate(
    async ([cols, rows]) => {
      await new Promise((r) => setTimeout(r, 400));
      const all = [...document.querySelectorAll('canvas')].filter((c) => c.width > 400 && c.offsetParent);
      const cv = document.createElement('canvas');
      [cv.width, cv.height] = [cols! * 8, rows! * 8];
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, cv.width, cv.height);
      for (const c of all) ctx.drawImage(c, 0, 0, cv.width, cv.height);
      const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const out: number[] = [];
      for (let j = 0; j < rows!; j++)
        for (let i = 0; i < cols!; i++) {
          let s = 0;
          for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) for (let k = 0; k < 3; k++) s += px[((j * 8 + y) * cv.width + i * 8 + x) * 4 + k]!;
          out.push(Math.round(s / 192));
        }
      return btoa(String.fromCharCode(...out));
    },
    [COLS, ROWS] as const,
  );
  expect(new Set(cells(grid)).size, 'something is drawn').toBeGreaterThan(20);
  const file = STORE.replace('pictures', 'picture-editor');
  if (process.env.UPDATE_PICTURES) return writeFileSync(file, JSON.stringify({ townhouse: grid }) + '\n');
  expect(apart(grid, JSON.parse(readFileSync(file, 'utf8')).townhouse)).toBeLessThan(MAY);
});
