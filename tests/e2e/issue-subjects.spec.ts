/** One list of all that is open, by subject (cost directive, section 72). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('findings, prices, code and documents are listed by subject', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.click('#rtab-checks');
  await page.click('#btn-check');
  await expect(page.locator('#check-subject')).toBeVisible({ timeout: 60_000 });
  await page.selectOption('#check-subject', 'waterproofing');
  await expect(page.locator('#check-papers')).toHaveCount(0);
  await expect(page.locator('#design-check .find-group[data-group="envelope"]')).toContainText('No roof is chosen');
  await expect(page.locator('#design-check .find-group[data-group="electrical"]')).toHaveCount(0);
  await page.selectOption('#check-subject', 'cost');
  const row = page.locator('#check-papers [data-paper]').first();
  await expect(row).toContainText('Cost.');
  // the reason they share is said once
  await expect(page.locator('#check-papers li', { hasText: 'an amount nobody has named yet' })).toHaveCount(1);
  if (process.env.SHOTS) { await page.locator('#check-subject').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.SHOTS}/subjects.png` }); }
  await row.getByRole('button', { name: 'Enter prices' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.ui.modal)).toBe('allowances');
});
