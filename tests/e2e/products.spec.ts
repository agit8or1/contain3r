/**
 * C2 product-to-design in the browser: enter a product from a data sheet for a door, see the
 * fit check (never resizes), the schedule and "No price". Offline.
 * The product typed here is SYNTHETIC test input.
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

const doc = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__contain3r.editor.store.doc)));

async function boxWithDoor(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    const L = ed.store.activeLevelId;
    ed.store.execute({
      label: 'add',
      recipe: (d: any) => {
        d.entities.C = { id: 'C', levelId: L, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
        d.entities.D = { id: 'D', levelId: L, kind: 'opening', type: 'slidingDoor', hostId: 'C', side: 'S', offsetMm: 6096, widthMm: 1828.8, heightMm: 2032, sillMm: 0 };
      },
    });
    (window as any).__contain3r.plan.fit();
    ed.store.setSelection(['D']);
  });
  await page.click('#rtab-props');
}

test('enter a product from its data sheet: fit is checked, nothing is resized, schedule shows it with "No price"', async ({ page }) => {
  await boxWithDoor(page);
  await expect(page.locator('#prod-none')).toBeVisible();
  await page.click('#prod-enter');
  // required fields are enforced
  await page.click('#prod-save');
  await expect(page.locator('#prod-error')).toContainText('required');
  await page.fill('#prod-manufacturer', 'Synthetic Doors Co');
  await page.fill('#prod-model', 'SD-7280');
  await page.fill('#prod-name', 'Test slider');
  await page.fill('#prod-source', 'Synthetic data sheet, p.2');
  await page.fill('#prod-w', '72.5');
  await page.click('#prod-save');
  await expect(page.locator('#prod-error')).toContainText('both');
  await page.fill('#prod-h', '80.5');
  await page.click('#prod-save');

  await expect(page.locator('#prod-selected')).toContainText('Synthetic Doors Co SD-7280');
  await expect(page.locator('#prod-price')).toHaveText('No price');
  await expect(page.locator('#prod-fit')).toHaveClass(/bad/); // 72.5" × 80.5" rough opening > 72" × 80" opening
  await expect(page.locator('#prod-fit')).toContainText('Nothing is resized');
  const d = await doc(page);
  expect(d.entities.D.widthMm).toBe(1828.8);
  const sel = Object.values(d.selections)[0] as any;
  expect(sel.product).toMatchObject({ level: 'user', source: 'Synthetic data sheet, p.2' });
  expect(sel.product.roughOpening.widthMm).toBeCloseTo(1841.5, 6);

  await page.click('#rtab-checks');
  await expect(page.locator('#checks-pane')).toContainText('Nothing has been resized');

  // the user resizes the opening: the fit is re-checked
  await page.click('#rtab-props');
  await page.fill('#prop-ow', '1841.5mm');
  await page.press('#prop-ow', 'Enter');
  await page.fill('#prop-oh', '2044.7mm');
  await page.press('#prop-oh', 'Enter');
  await expect(page.locator('#prod-fit')).toContainText('Fits the opening');

  await page.click('#rtab-qty');
  const row = page.locator('#schedule-table tr[data-entity="D"]');
  await expect(row).toContainText('D-01');
  await expect(row).toContainText('Synthetic Doors Co SD-7280');
  await expect(row).toContainText('No price');

  // undo the two resizes, then the selection (one step)
  await page.evaluate(() => {
    const s = (window as any).__contain3r.editor.store;
    s.undo();
    s.undo();
    s.undo();
  });
  expect((await doc(page)).selections).toBeUndefined();
});

test('clear sizes from a data sheet: refused when larger than the unit, saved with their source, gone once the unit changes', async ({ page }) => {
  await boxWithDoor(page);
  const box = page.locator('#clear-sizes');
  await box.locator('summary').click();
  await page.fill('#clear-width', '90');
  await page.fill('#clear-height', '76');
  await page.fill('#clear-source', 'Synthetic data sheet, p.3');
  await page.click('#clear-save');
  await expect(page.locator('#clear-error')).toContainText('larger than the unit');
  await page.fill('#clear-width', '33.5');
  await page.click('#clear-save');
  await expect(page.locator('#clear-now')).toContainText('Synthetic data sheet, p.3');
  const saved = (await doc(page)).entities.D.clear;
  expect(saved.widthMm).toBeCloseTo(33.5 * 25.4, 3);
  await box.scrollIntoViewIfNeeded();
  await page.locator('#inspector, aside').filter({ has: box }).last().screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/clear-sizes.png` });
  await page.evaluate(() => (window as any).__contain3r.editor.store.execute({ label: 'narrower', recipe: (d: any) => void (d.entities.D.widthMm = 1500) }));
  await expect(box).toContainText('were for another unit');
});
