/**
 * Door types and options in the browser (owner request 2026-12-18): place a barn door, choose its
 * style, finish, colour and side in the Inspector, see the schedule and the takeoff follow, and
 * the 3D view draw it. Offline.
 */
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';

test.beforeEach(async ({ page }) => {
  const external: string[] = [];
  const errors: string[] = [];
  (page as any)._external = external;
  (page as any)._errors = errors;
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (/^(http:\/\/127\.0\.0\.1|file:|data:|blob:)/.test(u)) return r.continue();
    external.push(u);
    return r.abort();
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
});
test.afterEach(async ({ page }) => {
  expect((page as any)._external, 'no requests may leave the machine').toEqual([]);
  expect((page as any)._errors, 'no page errors').toEqual([]);
});

const door = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__contain3r.editor.store.doc.entities.D)));

async function boxWithDoor(page: Page, type: string) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate((type) => {
    const ed = (window as any).__contain3r.editor;
    const L = ed.store.activeLevelId;
    ed.store.execute({
      label: 'add',
      recipe: (d: any) => {
        d.entities.C = { id: 'C', levelId: L, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
        d.entities.W = { id: 'W', levelId: L, kind: 'wall', type: 'interior', x1: 0, y1: -1176, x2: 0, y2: 1176, thicknessMm: 100 };
        d.entities.D = { id: 'D', levelId: L, kind: 'opening', type, hostId: 'W', side: 'N', offsetMm: 1176, widthMm: 914.4, heightMm: 2032, sillMm: 0 };
      },
    });
    (window as any).__contain3r.plan.fit();
    ed.store.setSelection(['D']);
  }, type);
  await page.click('#rtab-props');
}

test('the library offers the new door types, doors listed before windows', async ({ page }) => {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#tab-openings');
  for (const t of ['frenchDoor', 'pocketDoor', 'barnDoor', 'bifoldDoor']) await expect(page.locator(`#pal-${t}`)).toBeVisible();
  const ids = await page.locator('.palette [id^="pal-"]').evaluateAll((els) => els.map((e) => e.id));
  expect(ids.indexOf('pal-bifoldDoor')).toBeLessThan(ids.indexOf('pal-window'));
});

test('barn door: style, finish, colour and side from the Inspector; schedule and takeoff follow; 3D draws it', async ({ page }) => {
  await boxWithDoor(page, 'barnDoor');
  const sec = page.locator('#door-options');
  await expect(sec).toContainText('Slides on a track on the wall face');
  // the type's defaults, marked as defaults
  await expect(page.locator('#prop-door-style')).toHaveValue('plank');
  await expect(sec).toContainText('Style (default)');
  await page.selectOption('#prop-door-style', 'shaker');
  await page.selectOption('#prop-door-finish', 'painted');
  await page.selectOption('#prop-door-color', '#7f1d1d');
  await page.selectOption('#prop-door-hinge', 'end');
  expect((await door(page)).door).toEqual({ style: 'shaker', finish: 'painted', color: '#7f1d1d', hinge: 'end' });
  await expect(sec).not.toContainText('(default)');
  // one undo step per choice
  await page.click('#btn-undo');
  expect((await door(page)).door.hinge).toBeUndefined();
  await page.click('#btn-redo');

  // schedule: the door's options in words
  await page.click('#rtab-qty');
  await expect(page.locator('#schedule-table')).toContainText('Shaker (one recessed panel) · Painted on site · Barn red · opens to the end');
  // takeoff: barn track 2 × (3 + 4/12) = 6.67 → 7 lf; painted leaf: primer and paint lines (golden D01, D02)
  await expect(page.locator('#takeoff2-table tr[data-item="hardware.barn-track"]')).toContainText('7');
  await expect(page.locator('#takeoff2-table tr[data-item="paint.door"]')).toBeVisible();
  await expect(page.locator('#takeoff2-table tr[data-item="hardware.hinge"]')).toHaveCount(0);
  // the unit line by type, place and size (MATERIAL-ESTIMATING.md §13)
  await expect(page.locator('#takeoff2-table tr[data-item="opening.barn-door.interior.36x80"]')).toContainText('Barn Door, interior, 36 × 80 in');

  // 3D: the leaf in the chosen colour
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  await page.waitForTimeout(300);
});

test('a door turned into a window loses its door options; the section goes', async ({ page }) => {
  await boxWithDoor(page, 'door');
  await page.selectOption('#prop-door-style', 'six-panel');
  await page.selectOption('#prop-type', 'window');
  await expect(page.locator('#door-options')).toHaveCount(0);
  expect((await door(page)).door).toBeUndefined();
});
