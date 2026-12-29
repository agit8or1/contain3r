/** The courtyard of an open home in other widths: compared, one entered, one tried and taken back (space-planning directive, section 12). */
import { expect, test } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
test('widths of the courtyard side by side; an own one; trying one is one step to undo', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  const open = (id: string) => page.evaluate((x) => (window as any).__contain3r.editor.openSample(x), id);
  await open('two-bedroom');
  await page.click('#rtab-checks');
  await page.locator('#space-use > summary').click();
  await expect(page.locator('#btn-space-improve')).toBeVisible();
  await expect(page.locator('#btn-courtyard')).toHaveCount(0);
  await open('courtyard-six');
  const doc = () => page.evaluate(() => JSON.stringify(Object.entries((window as any).__contain3r.editor.store.doc.entities).sort(([a], [b]) => (a < b ? -1 : 1))));
  const before = await doc();
  if (!(await page.locator('#btn-courtyard').isVisible())) await page.locator('#space-use > summary').click();
  await page.click('#btn-courtyard');
  const rows = page.locator('#courtyard-table tbody tr');
  await expect(rows).toHaveCount(3, { timeout: 90_000 });
  await expect(page.locator('tr[data-size="compact"] [data-role="floor"]')).toHaveText('no change');
  await page.fill('#courtyard-width', '4');
  await expect(page.locator('#btn-courtyard-width')).toBeDisabled();
  await page.fill('#courtyard-width', '20');
  await page.click('#btn-courtyard-width');
  await expect(rows).toHaveCount(4, { timeout: 90_000 });
  await expect(page.locator('tr[data-size="own"] [data-role="width"]')).toHaveText(`20'-0"`);
  const wide = await page.evaluate(() => { const b = document.querySelector('#courtyard')!; return b.scrollWidth - b.clientWidth; });
  expect(wide).toBeLessThanOrEqual(1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/courtyard-sizes.png` });
  expect(await doc()).toBe(before);
  await page.locator('section[data-size="compact"] [data-do="try-size"]').click();
  await expect(page.locator('#courtyard-modal')).toHaveCount(0);
  expect(await doc()).not.toBe(before);
  await page.evaluate(() => (window as any).__contain3r.editor.store.applyTrial('Another courtyard'));
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await doc()).toBe(before);
});
