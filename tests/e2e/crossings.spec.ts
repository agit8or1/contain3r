/** Entries for the places where services pass the steel (cost directive, section 60). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('a passage is settled, and words can be entered for all at once', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.click('#rtab-qty');
  const all = page.locator('#crossings');
  await expect(all).toBeVisible({ timeout: 20_000 });
  const row = all.locator('[data-crossing^="drain:"]').first();
  await row.locator('button').first().click();
  await row.getByLabel('Hole, diameter in inches').fill('1');
  await row.getByLabel('Hole, diameter in inches').blur();
  await expect(row).toHaveAttribute('data-problems', '1');
  await row.getByLabel('Hole, diameter in inches').fill('6');
  await row.getByLabel('Hole, diameter in inches').blur();
  await expect(row).toHaveAttribute('data-problems', '0');
  await all.locator('#crossings-all summary').click();
  await all.getByLabel('Words for all').fill('steel sleeve, welded');
  await all.getByRole('button', { name: /^Enter for/ }).click();
  await expect(row.getByLabel('Sleeve or frame')).toHaveValue('steel sleeve, welded');
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  await expect(row.getByLabel('Sleeve or frame')).toHaveValue('');
});
