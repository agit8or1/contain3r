/**
 * Screenshots of the Phase 2 editor for review (docs/screenshots/phase2/).
 * Run: npm run screenshots
 */
import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { largeHome } from '../support/layouts';
import { clickTool } from '../support/toolbar';

/* eslint-disable @typescript-eslint/no-explicit-any */
const OUT = resolve(process.cwd(), 'docs/screenshots/phase2');
mkdirSync(OUT, { recursive: true });
const shot = (name: string) => resolve(OUT, `${name}.png`);
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

async function boot(page: any) {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.waitForTimeout(300);
}
async function load(page: any, design: unknown) {
  await page.evaluate(async (j: string) => {
    const { editor, plan } = (window as any).__contain3r;
    await editor.importFile(j, 'design.contain3r.json');
    editor.setUi({ toast: null, notice: null });
    plan.fit();
  }, JSON.stringify(design));
  await page.waitForTimeout(300);
}
const selectFirst = (page: any, kind: string, level = 0) =>
  page.evaluate(
    ([k, l]: [string, number]) => {
      const { editor } = (window as any).__contain3r;
      const L = editor.store.doc.levels[l].id;
      editor.store.setActiveLevel(L);
      const id = Object.keys(editor.store.doc.entities).find((i: string) => editor.store.doc.entities[i].kind === k && editor.store.doc.entities[i].levelId === L);
      editor.store.setSelection([id]);
      return id;
    },
    [kind, level],
  );

// The Phase 2 set is a historical record: regenerate it only with SCREENSHOTS_PHASE2=1.
test('editor screenshots', async ({ page, browser }) => {
  test.skip(!process.env.SCREENSHOTS_PHASE2, 'Phase 2 record (set SCREENSHOTS_PHASE2=1 to regenerate)');
  await boot(page);
  await page.screenshot({ path: shot('01-start-empty') });

  // 16-container home, a container selected (properties, dimensions, structure screen)
  await load(page, largeHome(16, { name: 'Riverside residence (16 containers)' }));
  await selectFirst(page, 'container');
  await page.waitForTimeout(200);
  await page.screenshot({ path: shot('02-16-containers-plan-selected') });

  // upper level with the level below as an underlay
  await page.evaluate(() => {
    const { editor } = (window as any).__contain3r;
    editor.store.setActiveLevel(editor.store.doc.levels[1].id);
  });
  await page.click('#rtab-levels');
  await page.waitForTimeout(200);
  await page.screenshot({ path: shot('03-16-containers-level-2-underlay-levels') });

  // drag in progress with snapping guides
  await page.evaluate(() => {
    const { editor } = (window as any).__contain3r;
    editor.store.setActiveLevel(editor.store.doc.levels[0].id);
  });
  await page.click('#tab-containers');
  const c = (await page.locator('#plan').boundingBox())!;
  const b = (await page.locator('#pal-20hc').boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + 10);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width * 0.5, c.y + c.height * 0.86, { steps: 10 });
  await page.waitForTimeout(150);
  await page.screenshot({ path: shot('04-placing-with-snap-guides') });
  await page.mouse.up();

  // quantities + placeholder allowances
  await page.click('#rtab-qty');
  await page.evaluate(() => (window as any).__contain3r.editor.store.setSelection([]));
  await page.waitForTimeout(200);
  await page.screenshot({ path: shot('05-quantities-and-placeholder-allowances') });

  // 3D of the 16 home
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot('06-16-containers-3d') });
  await page.click('#view-2d');

  // 48 and 100
  await load(page, largeHome(48, { name: 'Courtyard apartments (48 containers)' }));
  await page.click('#rtab-spaces');
  await page.screenshot({ path: shot('07-48-containers-plan-spaces') });
  await load(page, largeHome(100, { name: 'Hillside village (100 containers)' }));
  await page.click('#rtab-props');
  await page.screenshot({ path: shot('08-100-containers-plan') });
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 400);
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot('09-100-containers-3d') });
  await page.click('#view-2d');

  // design checks: overlap, cantilever and combined boxes
  const d = largeHome(16, { name: 'Checks demo' });
  const up = Object.values(d.entities).find((e: any) => e.kind === 'container' && e.levelId === 'L1') as any;
  up.cx += 4000;
  const g = Object.values(d.entities).find((e: any) => e.kind === 'container' && e.levelId === 'L0') as any;
  d.entities.extra = { ...g, id: 'extra', cx: g.cx + 1500, cy: g.cy + 1000, label: 'Overlapping box' };
  await load(page, d);
  await page.click('#rtab-checks');
  await page.evaluate(() => (window as any).__contain3r.editor.store.setSelection(['extra']));
  await page.waitForTimeout(200);
  await page.screenshot({ path: shot('10-design-checks') });

  // light theme
  await clickTool(page, '#btn-theme');
  await selectFirst(page, 'opening');
  await page.click('#rtab-props');
  await page.waitForTimeout(200);
  await page.screenshot({ path: shot('11-light-theme-opening-properties') });
  await clickTool(page, '#btn-theme');

  // projects and help
  await page.click('#btn-file-menu');
  await page.screenshot({ path: shot('12-file-menu') });
  await page.click('#menu-projects');
  await page.waitForTimeout(200);
  await page.screenshot({ path: shot('13-projects') });
  await page.keyboard.press('Escape');

  // classic import notice
  await page.locator('#file-open').setInputFiles(resolve(process.cwd(), 'tests/fixtures/legacy/demo-v2.json'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot('14-classic-file-import') });

  // phone
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const m = await ctx.newPage();
  await boot(m);
  await load(m, largeHome(16));
  await m.screenshot({ path: shot('15-phone-plan') });
  await m.click('#btn-toggle-left');
  await m.waitForTimeout(300);
  await m.screenshot({ path: shot('16-phone-library-drawer') });
  await ctx.close();
});

/** Phase 3 screenshots (docs/screenshots/phase3/); the Phase 2 set above is kept as a record. */
const OUT3 = resolve(process.cwd(), 'docs/screenshots/phase3');
mkdirSync(OUT3, { recursive: true });
const shot3 = (name: string) => resolve(OUT3, `${name}.png`);

test('phase 3 screenshots', async ({ page }) => {
  await boot(page);
  await load(page, largeHome(16, { name: 'Riverside residence (16 containers)' }));
  // split view with a selection shown in both views and the gizmo
  await selectFirst(page, 'container');
  await page.click('#view-split');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  await page.waitForTimeout(600);
  await page.screenshot({ path: shot3('01-split-view-selection-gizmo') });
  // structure overlay, upper levels only up to the active one
  await page.click('#view-3d');
  await clickTool(page, '#btn-structure');
  await page.waitForTimeout(600);
  await page.screenshot({ path: shot3('02-structure-overlay') });
  await clickTool(page, '#btn-structure');
  // section box
  await clickTool(page, '#btn-section');
  await page.locator('#section-top').fill('4');
  await page.waitForTimeout(600);
  await page.screenshot({ path: shot3('03-section-box') });
  await clickTool(page, '#btn-section');
  await page.click('#view-2d');
  // rooms split by interior walls, with net areas and sizes
  await page.evaluate(() => {
    const { editor, plan } = (window as any).__contain3r;
    editor.store.setActiveLevel(editor.store.doc.levels[0].id);
    editor.store.setSelection([]);
    plan.fit();
  });
  await page.click('#rtab-spaces');
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot3('04-rooms-net-areas') });
  // stair properties
  await page.evaluate(() => {
    const { editor } = (window as any).__contain3r;
    const L = editor.store.doc.levels[0].id;
    editor.store.execute({ label: 'stairs', select: ['S'], recipe: (d: any) => void (d.entities.S = { id: 'S', levelId: L, kind: 'outdoor', type: 'stairs', cx: -3000, cy: -5000, rot: 0, widthMm: 914.4, depthMm: 3657.6 }) });
  });
  await page.click('#rtab-props');
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot3('05-stair-risers') });
  // 1,000 containers in 3D
  await load(page, largeHome(1000, { name: 'Campus (1,000 containers)' }));
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 4000, null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: shot3('06-1000-containers-3d') });
});
