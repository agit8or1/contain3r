/**
 * Pictures for the README of v1.0.0 (docs/screenshots/v1/). Not part of the normal E2E run:
 *
 *   E2E_PORT=4199 SCREENSHOTS_V1=1 npx playwright test tests/e2e/release-screenshots.spec.ts --workers=1
 *
 * They show the built app (apps/web/dist): build it first. Only sample and wizard designs are shown.
 * Each picture is looked at before it is written, so an empty one fails the run instead of being saved.
 */
import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';
const OUT = resolve(process.cwd(), 'docs/screenshots/v1');
const VERSION = (JSON.parse(readFileSync('release.json', 'utf8')) as { version: string }).version;
const MAKER = `Contain3r v${VERSION}`;
const VIEW = { width: 1600, height: 1000 };
// software WebGL: one High frame takes seconds
const SLOW = 240_000;
const expect = baseExpect.configure({ timeout: 60_000 });

test.skip(!process.env.SCREENSHOTS_V1, 'README pictures of v1.0.0 (set SCREENSHOTS_V1=1 to make them)');
test.describe.configure({ mode: 'serial', timeout: 900_000 });
// reduced motion: cameras and doors go to their place at once
test.use({ viewport: VIEW, contextOptions: { reducedMotion: 'reduce' } });

/* ------------------------------------------------------------ the app */

async function start(page: Page) {
  // the first matching route is the one added last
  await page.route('**/*', (r) => (/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.request().url()) ? r.continue() : r.abort()));
  await page.route('**/api/**', (r) => r.abort());
  // the test server makes up a deployment (“Build 0, test+”): without one the app names its version alone
  await page.route('**/version.json*', (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(async () => void (await document.fonts.ready));
}

const settings = (page: Page, s: Record<string, unknown>) => page.evaluate((x) => (window as any).__contain3r.editor.setSettings(x), s);

const quiet = async (page: Page) => {
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ toast: null, notice: null }));
  await expect(page.locator('#toast')).toHaveCount(0);
  await expect(page.locator('#notice-modal')).toHaveCount(0);
};

/** A design is open: its name, and something in it. */
const opened = (page: Page, name: RegExp) =>
  expect
    .poll(() =>
      page.evaluate(() => {
        const d = (window as any).__contain3r.editor.store.doc;
        return Object.values(d.entities).some((e: any) => e.kind === 'container') ? (d.name as string) : '';
      }),
    )
    .toMatch(name);

async function openSample(page: Page, id: string, name: RegExp) {
  await page.click('#btn-file-menu');
  await page.click('#menu-samples');
  await expect(page.locator('#samples-sort')).toBeVisible(); // the list loads on demand
  await page.click(`#sample-${id}`);
  await expect(page.locator('#samples-modal')).toHaveCount(0);
  await opened(page, name);
}

/** Realistic at High (Auto would pick Low here); before the 3D view opens, so that it starts with it. */
const realistic = (page: Page, more: Record<string, unknown> = {}) =>
  page.evaluate((m) => {
    const ed = (window as any).__contain3r.editor;
    ed.setSettings({ render: { ...ed.ui.settings.render, mode: 'realistic', style: 'realistic', quality: 'high', ...m } });
  }, more);

/** The 3D view stands, with its materials, models and sky. */
async function loaded3d(page: Page) {
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0, null, { timeout: SLOW });
  await page.evaluate((ms) => (window as any).__contain3r3d.settled(ms), SLOW);
  const s = await page.evaluate(() => {
    const vp = (window as any).__contain3r3d;
    return { quality: vp.quality as string, textures: vp.modeCfg.textures as boolean, env: !!vp.scene.environment, t: { ...vp.textures.status }, m: { ...vp.models.status } };
  });
  expect([s.quality, s.textures, s.env]).toEqual(['high', true, true]);
  expect(s.t.requested, 'materials asked for').toBeGreaterThan(2);
  expect([s.t.loaded, s.t.failed], 'materials').toEqual([s.t.requested, 0]);
  expect(s.m.requested, 'furniture models asked for').toBeGreaterThan(3);
  expect([s.m.loaded, s.m.failed], 'furniture models').toEqual([s.m.requested, 0]);
}

/** Nothing is left to draw, and the last frame is finished and not blank. */
async function still3d(page: Page) {
  await page.waitForFunction(
    () => {
      const vp = (window as any).__contain3r3d;
      return vp && !vp.raf && !vp.cameraMoving && !vp.design.doorsMoving;
    },
    null,
    { timeout: SLOW, polling: 500 },
  );
  // frameIsWhite reads pixels back, which waits for the frame
  expect(await page.evaluate(() => ((window as any).__contain3r3d.renderNow(), (window as any).__contain3r3d.frameIsWhite())), 'the 3D view is blank').toBe(false);
}

/** Put the 3D camera at `position`, looking at `target` (metres: x east, y up, z south). */
const look = (page: Page, position: number[], target: number[]) =>
  page.evaluate(
    ([p, t]) => {
      const vp = (window as any).__contain3r3d;
      vp.lookFrom({ kind: 'camera', position: p, target: t });
      vp.requestRender();
    },
    [position, target],
  );

/* ------------------------------------------------------------ the pictures */

/** How much is to be seen in a part of a picture: different colours, and the share that is not background. */
const measure = (page: Page, png: Buffer, box: { x: number; y: number; width: number; height: number }) =>
  page.evaluate(
    async ({ b64, box, vw }) => {
      const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' }));
      const k = bmp.width / vw;
      const [w, h] = [240, 150];
      const cv = new OffscreenCanvas(w, h);
      const g = cv.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(bmp, box.x * k, box.y * k, box.width * k, box.height * k, 0, 0, w, h);
      const px = g.getImageData(0, 0, w, h).data;
      const n = new Map<number, number>();
      for (let i = 0; i < px.length; i += 4) {
        const c = ((px[i]! >> 4) << 8) | ((px[i + 1]! >> 4) << 4) | (px[i + 2]! >> 4);
        n.set(c, (n.get(c) ?? 0) + 1);
      }
      return { colours: n.size, busy: 1 - Math.max(...n.values()) / (w * h) };
    },
    { b64: png.toString('base64'), box, vw: VIEW.width },
  );

/** Take the picture, look at the parts that matter, and only then write it. `least`: different colours in each part. */
async function save(page: Page, name: string, parts: Record<string, number>) {
  const boxes: [string, number, { x: number; y: number; width: number; height: number }][] = [];
  for (const [sel, least] of Object.entries(parts)) {
    const l = page.locator(sel);
    await expect(l).toBeVisible();
    const b = (await l.boundingBox())!;
    expect(Math.min(b.width, b.height), `${name}: size of ${sel}`).toBeGreaterThan(100);
    // the part of it on the screen
    const [x, y] = [Math.max(0, b.x), Math.max(0, b.y)];
    boxes.push([sel, least, { x, y, width: Math.min(VIEW.width, b.x + b.width) - x, height: Math.min(VIEW.height, b.y + b.height) - y }]);
  }
  const png = await page.screenshot({ timeout: SLOW, animations: 'disabled', style: '#toast, .canvas-hint { visibility: hidden !important; }' });
  for (const [sel, least, box] of boxes) {
    const m = await measure(page, png, box);
    expect(m.colours, `${name}: different colours in ${sel}`).toBeGreaterThanOrEqual(least);
    expect(m.busy, `${name}: share of ${sel} that is not background`).toBeGreaterThan(0.02);
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(resolve(OUT, name), png);
}

/** The same for the app: no toast, no notice, nobody signed in. */
async function saveApp(page: Page, name: string, parts: Record<string, number>) {
  await quiet(page);
  await expect(page.locator('#btn-account')).toHaveCount(0);
  await expect(page.locator('#update-banner')).toHaveCount(0);
  await expect(page.locator('#app-version')).toContainText(MAKER);
  await save(page, name, parts);
}

test('01 split view', async ({ page }) => {
  await start(page);
  await openSample(page, 'three-bedroom', /^Three-bedroom family home/);
  await realistic(page);
  await settings(page, { leftOff: true });
  await page.click('#view-split');
  await loaded3d(page);
  // roof and ceilings off: the furnished rooms beside their plan
  for (const b of ['#btn-roof-off', '#btn-ceiling-off']) {
    await page.click(b);
    await expect(page.locator(b)).toHaveAttribute('aria-pressed', 'true');
  }
  await page.evaluate(() => {
    const { editor, plan } = (window as any).__contain3r;
    editor.store.setSelection([(Object.values(editor.store.doc.entities) as any[]).find((e) => e.kind === 'container').id]);
    plan.fit();
    (window as any).__contain3r3d.viewPreset('iso');
  });
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.selection.size)).toBe(1);
  await expect(page.locator('#rpanel-props')).toBeVisible();
  await expect(page.locator('#finishes')).toBeVisible(); // the container's properties
  await still3d(page);
  await saveApp(page, '01-split-view.png', { '#plan': 6, '#view3d-canvas': 40 });
});

test('02 realistic exterior', async ({ page }) => {
  await start(page);
  await openSample(page, 'demonstration-home', /^Demonstration home$/);
  await realistic(page);
  await settings(page, { leftOff: true, rightOff: true });
  await page.click('#view-3d');
  await loaded3d(page);
  // from the street, north-east of the front door: house, guest box and garden, lit by the afternoon sun
  await look(page, [9, 4, -20], [2.5, 2.2, 1]);
  await still3d(page);
  await saveApp(page, '02-realistic-exterior.png', { '#view3d-canvas': 40 });
});

test('03 realistic interior', async ({ page }) => {
  await start(page);
  await openSample(page, 'demonstration-home', /^Demonstration home$/);
  await realistic(page, { interiorLights: true });
  await settings(page, { leftOff: true, rightOff: true });
  await page.click('#view-3d');
  await loaded3d(page);
  // standing at the east end of the living room: past the table to the kitchen and the stair
  await look(page, [5.7, 1.75, 2.3], [-1, 1, 0.7]);
  await still3d(page);
  await saveApp(page, '03-realistic-interior.png', { '#view3d-canvas': 40 });
});

test('04 design wizard', async ({ page }) => {
  await start(page);
  await openSample(page, 'three-bedroom', /^Three-bedroom family home/); // behind the dialog
  await page.click('#btn-wizard');
  await expect(page.locator('#wizard-bedrooms')).toBeVisible(); // the wizard loads on demand
  await page.fill('#wizard-name', 'Pinwheel courtyard home');
  await page.check('#wizard-layouts input[value="pinwheel"]', { force: true });
  await page.selectOption('#wizard-bedrooms', '2');
  await page.selectOption('#wizard-bathrooms', '2');
  await page.selectOption('#wizard-bedroom-2', 'twoTwins');
  await page.selectOption('#wizard-bathroom-1', 'spa');
  await page.selectOption('#wizard-bathroom-2', 'half');
  // the choices make a home
  await expect(page.locator('#wizard-plan')).toContainText('Spa bathroom');
  await expect(page.locator('#wizard-sketch svg rect.box').first()).toBeVisible();
  await expect(page.locator('#btn-wizard-create')).toBeEnabled();
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    // from the top, or as far down as the choice of bathrooms needs
    document.getElementById('wizard-modal')!.scrollTop = 0;
    document.getElementById('wizard-bathroom-2')!.scrollIntoView({ block: 'nearest' });
  });
  await expect(page.locator('#wizard-layouts')).toBeInViewport();
  await expect(page.locator('#wizard-bathroom-2')).toBeInViewport();
  await saveApp(page, '04-wizard.png', { '#wizard-modal': 6 });
});

test('05 check and correct', async ({ page }) => {
  // the wizard home the checks are tested with (design-check.spec.ts): its first bathroom is too tight
  const home = JSON.parse(readFileSync('packages/reports/test/fixtures/reference-pinwheel.json', 'utf8')) as unknown;
  await start(page);
  await settings(page, { leftOff: true, rightW: 480 });
  await page.evaluate((x) => (window as any).__contain3r.editor.openNewDesign(x, 'Opened'), home);
  await opened(page, /^Three-bedroom pinwheel home \(wizard\)$/);
  await page.click('#rtab-checks');
  await page.click('#btn-check');
  const findings = page.locator('#design-check [data-finding]');
  await expect(findings.first()).toBeVisible();
  expect(await findings.count()).toBeGreaterThan(1);
  await page.locator('#design-check [data-rule="fixture.toilet-side"]').filter({ hasText: 'Bathroom 1' }).locator('[data-do="correct"]').click();
  // on trial: what it measures, and on the plan where things were (red) and would be (green)
  await expect(page.locator('#correct-trial [data-role="measure"]')).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('#btn-correct-apply')).toBeEnabled();
  const marks = await page.evaluate(() => ((window as any).__contain3r.editor.ui.overlay?.parts ?? []).map((p: any) => p.id as string));
  expect(marks.some((m: string) => m.startsWith('was-')), 'red: where it was').toBe(true);
  expect(marks.some((m: string) => m.startsWith('new-')), 'green: where it would be').toBe(true);
  await page.evaluate(() => (document.getElementById('right-panel')!.scrollTop = 0));
  await expect(page.locator('#correct-trial h3')).toBeInViewport();
  await expect(page.locator('#btn-correct-apply')).toBeInViewport();
  await page.waitForTimeout(500);
  await saveApp(page, '05-check-and-correct.png', { '#plan': 6, '#correct-trial': 4 });
});

/* ------------------------------------------------------------ the sheets */

/** A page to show a sheet on: the same viewport at twice the pixels, so that its lettering can be read. */
async function desk(browser: Browser, baseURL: string | undefined) {
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2, ...(baseURL ? { baseURL } : {}) });
  return { ctx, page: await ctx.newPage() };
}
const DESK_CSS = 'html,body{margin:0;height:100%;background:#cbd5e1}#sheet{position:absolute;inset:12px;display:grid;place-items:center}';

test('06 floor plan sheet A-101', async ({ page, browser, baseURL }) => {
  await start(page);
  await openSample(page, 'three-bedroom', /^Three-bedroom family home/);
  await page.click('#btn-file-menu');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#menu-export-svg')]);
  expect(dl.suggestedFilename()).toMatch(/-plan\.svg$/);
  const svg = readFileSync(await dl.path(), 'utf8');

  const d = await desk(browser, baseURL);
  await d.page.setContent(`<!doctype html><style>${DESK_CSS}#sheet svg{width:100%;height:100%}</style><div id="sheet">${svg.replace(/^<\?xml[^>]*\?>\s*/, '')}</div>`);
  const text = d.page.locator('#sheet svg text');
  // the title block, with the version that made it; dimensions in feet and inches
  await expect(text.filter({ hasText: /^A-101$/ })).toBeVisible();
  await expect(text.filter({ hasText: MAKER })).toBeVisible();
  await expect(text.filter({ hasText: /^Floor plan — / })).toBeVisible();
  expect(await text.filter({ hasText: /^\d+'-/ }).count(), 'dimensions').toBeGreaterThan(5);
  await save(d.page, '06-build-plan-sheet.png', { '#sheet': 6 });
  await d.ctx.close();
});

test('07 electrical sheet E-101', async ({ page, browser, baseURL }) => {
  await start(page);
  await openSample(page, 'three-bedroom', /^Three-bedroom family home/);
  await page.click('#btn-file-menu');
  await page.click('#menu-build-plans');
  await expect(page.locator('#build-plans-parts')).toBeVisible();
  // the electrical part alone
  const parts = await page.locator('#build-plans-parts input[type="checkbox"]').evaluateAll((xs) => xs.map((x) => x.id));
  expect(parts).toContain('build-plans-electrical');
  for (const id of parts) await page.locator(`#${id}`).setChecked(id === 'build-plans-electrical');
  await page.click('#btn-build-plans');
  await expect(page.locator('#export-precheck')).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: SLOW }), page.click('#btn-precheck-export')]);
  expect(dl.suggestedFilename()).toMatch(/build-plans-r\d+\.pdf$/);
  const pdf = readFileSync(await dl.path());

  const d = await desk(browser, baseURL);
  const lib = (f: string) => readFileSync(`node_modules/pdfjs-dist/build/${f}`);
  const files: Record<string, [string, string | Buffer]> = {
    // the worker script on the page itself: pdf.js then draws without a worker
    'index.html': ['text/html', `<!doctype html><meta charset="utf-8"><style>${DESK_CSS}</style><div id="sheet"><canvas id="sheet-canvas"></canvas></div><script type="module">import './pdf.worker.mjs'; import * as pdfjs from './pdf.mjs'; window.__pdfjs = pdfjs;</script>`],
    'pdf.mjs': ['text/javascript', lib('pdf.mjs')],
    'pdf.worker.mjs': ['text/javascript', lib('pdf.worker.mjs')],
    'plans.pdf': ['application/pdf', pdf],
  };
  await d.page.route('**/__sheet/*', (r) => {
    const f = files[r.request().url().split('/').pop()!];
    return f ? r.fulfill({ status: 200, contentType: f[0], body: f[1] }) : r.fulfill({ status: 404, body: '' });
  });
  await d.page.goto('/__sheet/index.html');
  await d.page.waitForFunction(() => (window as any).__pdfjs);
  const strings = await d.page.evaluate(async () => {
    const data = new Uint8Array(await (await fetch('plans.pdf')).arrayBuffer());
    const doc = await (window as any).__pdfjs.getDocument({ data }).promise;
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const texts = (await p.getTextContent()).items.map((t: any) => (t.str ?? '') as string) as string[];
      const v = p.getViewport({ scale: 1 });
      // the sheet itself, not a page that names it: plans are on large paper
      if (v.width < 1000 || !texts.some((t) => t.trim() === 'E-101')) continue;
      const box = document.getElementById('sheet')!.getBoundingClientRect();
      const k = Math.min(box.width / v.width, box.height / v.height);
      const cv = document.getElementById('sheet-canvas') as HTMLCanvasElement;
      const viewport = p.getViewport({ scale: k * devicePixelRatio });
      cv.width = Math.round(viewport.width);
      cv.height = Math.round(viewport.height);
      cv.style.width = `${v.width * k}px`;
      cv.style.height = `${v.height * k}px`;
      await p.render({ canvasContext: cv.getContext('2d')!, viewport }).promise;
      return texts;
    }
    return [];
  });
  // however the PDF splits its lettering
  const bare = (x: string) => x.replace(/\s+/g, '');
  const said = bare(strings.join(''));
  for (const t of ['E-101', 'Electrical plan', MAKER]) expect(said, `on the sheet: ${t}`).toContain(bare(t));
  await save(d.page, '07-electrical-sheet.png', { '#sheet-canvas': 6 });
  await d.ctx.close();
});

test('08 estimated cost', async ({ page }) => {
  await start(page);
  await openSample(page, 'three-bedroom', /^Three-bedroom family home/);
  await settings(page, { leftOff: true, rightW: 560 });
  await page.click('#rtab-qty');
  // the panels above load on demand and push the table down
  await expect(page.locator('#cost-dashboard')).toBeVisible();
  await expect(page.locator('#qty-pane').getByText('Loading…', { exact: true })).toHaveCount(0);
  // a sample has no supplier prices: its cost is counted at the published averages, and says so
  await expect(page.locator('#allowance-total')).toHaveText(/\$[1-9][\d,]{3,}/);
  await expect(async () => {
    await page.evaluate(() => {
      const panel = document.getElementById('right-panel')!;
      const top = document.getElementById('allowance-notice')!.closest('.section')!.getBoundingClientRect().top;
      panel.scrollTop += top - panel.querySelector('.tabs')!.getBoundingClientRect().bottom;
    });
    await expect(page.locator('#allowance-notice')).toBeInViewport({ ratio: 1, timeout: 1000 });
    await expect(page.locator('#allowance-total')).toBeInViewport({ ratio: 1, timeout: 1000 });
  }).toPass({ timeout: 60_000 });
  await page.evaluate(() => (window as any).__contain3r.plan.fit()); // to its place beside the wide panel
  await page.waitForTimeout(500);
  await saveApp(page, '08-cost.png', { '#plan': 6, '#allowance-table': 4 });
});
