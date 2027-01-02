/** Ways to heat and cool, and damp air, in the rates (cost directive, sections 44 and 45). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('the ways side by side, with what has no price and what is not settled', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('pinwheel-eight-c'));
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(/^Pinwheel/);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'allowances' }));
  const box = page.locator('#climate');
  await box.locator('summary').click();
  await expect(box.locator('[data-way="central"]')).toContainText('$');
  await expect(box.locator('[data-way="ducted"]')).toContainText('no price');
  await expect(page.locator('#climate-fresh')).toContainText('ASHRAE 62.2');
  await expect(box).toContainText('the winter design temperature outside');
  await expect(page.locator('#climate-sun tbody tr')).toHaveCount(4);
  await box.screenshot({ path: 'test-results/climate.png' });
});
