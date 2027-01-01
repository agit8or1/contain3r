/** Rooms without a unit of their own: what was decided for them is entered under Spaces. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('a room without a unit is listed, and what was decided for it is kept', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#start-sample-garden-studio');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(/^Garden studio/);
  await page.click('#rtab-spaces');
  const row = page.locator('#room-air .site-row');
  await expect(row).toHaveCount(1);
  await expect(row).toHaveAttribute('data-air', 'unserved');
  await page.getByLabel('Heating and cooling of Bathroom').selectOption('exhaust');
  await expect(row).toHaveAttribute('data-air', 'exhaust');
  // another setting of the room leaves it alone
  await page.getByLabel('Floor of room 2').selectOption({ index: 1 });
  await expect(row).toHaveAttribute('data-air', 'exhaust');
  if (process.env.AIR_SHOT) await page.screenshot({ path: process.env.AIR_SHOT });
  await page.click('#btn-undo');
  await page.click('#btn-undo');
  await expect(row).toHaveAttribute('data-air', 'unserved');
});
