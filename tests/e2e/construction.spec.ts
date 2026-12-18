/**
 * Construction estimating directive (owner, 2026-12-18) in the browser: a partial wall removal
 * between two combined containers, edited in the inspector, follows into the takeoff and undoes.
 * Offline; the design is SYNTHETIC test input.
 */
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  (page as any)._errors = errors;
  await page.route('**/*', (r) => (/^(http:\/\/127\.0\.0\.1|file:|data:|blob:)/.test(r.request().url()) ? r.continue() : r.abort()));
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(async ({ page }) => expect((page as any)._errors, 'no page errors').toEqual([]));

async function openPair(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({
      label: 'test pair',
      recipe: (d: any) => {
        const L = d.levels[0].id;
        d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0 };
        d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0 };
        d.entities.j = { id: 'j', kind: 'join', levelId: L, a: 'a', b: 'b', status: 'preliminary-engineering' };
      },
    });
  });
  await page.evaluate(() => (window as any).__contain3r.editor.store.setSelection(['a']));
}

const removal = (page: Page) => page.evaluate(() => (window as any).__contain3r.editor.store.doc.entities.j.removal ?? null);

test('a 12 × 8 ft opening through both walls: edited in the inspector, 192 sf and 80 lf in the takeoff, undo restores the whole wall', async ({ page }) => {
  await openPair(page);
  await page.click('#rtab-props');
  const box = page.locator('[data-join="j"]');
  await expect(box).toContainText('shared wall removed');
  await box.locator('[data-role=removal-partial]').check();
  await expect(box.locator('[data-role=removal-fields]')).toBeVisible();
  for (const [id, v] of [
    ['#rm-offset-j', `10'`],
    ['#rm-width-j', `12'`],
    ['#rm-head-j', `8'`],
  ] as const) {
    await page.fill(id, v);
    await page.press(id, 'Enter');
  }
  const r = await removal(page);
  for (const [k, v] of Object.entries({ offsetMm: 3048, widthMm: 3657.6, sillMm: 0, headMm: 2438.4 })) expect(r[k], k).toBeCloseTo(v, 6);
  await expect(box).toContainText('part of the shared wall removed');
  await page.click('#rtab-qty');
  await expect(page.locator('#takeoff2-table tr[data-item="container.panel-removed"]')).toContainText('192');
  await expect(page.locator('#takeoff2-table tr[data-item="steel.cut-perimeter"]')).toContainText('80');
  // a head below the sill is refused and nothing changes
  await page.click('#rtab-props');
  await page.fill('#rm-sill-j', `9'`);
  await page.press('#rm-sill-j', 'Enter');
  await expect(page.locator('#rm-sill-j')).toHaveAttribute('aria-invalid', 'true');
  expect((await removal(page)).sillMm).toBe(0);
  // undo, step by step, back to the whole wall (the pair itself is the first step)
  for (let i = 0; i < 4; i++) await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await removal(page)).toBeNull();
  await expect(box).toContainText('shared wall removed');
});
