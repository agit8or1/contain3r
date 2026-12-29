/** Change wizard: tick a few things, see what would change, make the change, and take it back with one button. */
import { expect, test } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
// undo may put items back in another order
const entities = () => JSON.stringify(Object.entries((window as any).__contain3r.editor.store.doc.entities).sort(([a], [b]) => (a < b ? -1 : 1)));

test('several changes at once are one step, and the undo button takes them back', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('three-bedroom'));
  const before = await page.evaluate(entities);

  await page.click('#btn-change');
  await expect(page.locator('#btn-change-look')).toBeDisabled();
  await page.check('#change-units');
  await page.selectOption('#change-unit-place', 'separate');
  await page.check('#change-finishes');
  await page.selectOption('#change-finish-interiorWalls', { label: 'Paint, cream' });
  await page.click('#btn-change-look');
  await expect(page.locator('#change-result')).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('[data-result="finishes"]')).toContainText('cream');
  expect(await page.evaluate(entities)).toBe(before);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/change-wizard.png` });

  await page.click('#btn-change-make');
  await expect(page.locator('#change-said')).toContainText('Done');
  expect(await page.evaluate(entities)).not.toBe(before);
  await page.click('#btn-change-undo');
  await expect(page.locator('#change-said')).toContainText('Taken back');
  expect(await page.evaluate(entities)).toBe(before);
});
