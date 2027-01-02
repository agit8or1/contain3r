/** The cost over the years in the rates (cost directive, section 53). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('totals over the years follow the rates entered and can be undone', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'allowances' }));
  const box = page.locator('#life');
  await box.locator('summary').click();
  await expect(page.locator('#life-totals tbody tr')).toHaveCount(4);
  const last = page.locator('#life-totals tbody tr').last();
  const was = await last.textContent();
  await page.getByLabel('Prices rise a year, percent').fill('3');
  await page.getByLabel('Prices rise a year, percent').blur();
  await expect(last).not.toHaveText(was!);
  await page.getByLabel('Discount rate, percent').fill('4');
  await page.getByLabel('Discount rate, percent').blur();
  await expect(page.locator('#life-totals thead')).toContainText('In today’s value');
  await box.screenshot({ path: 'test-results/life.png' });
  await page.evaluate(() => { const s = (window as any).__contain3r.editor.store; s.undo(); s.undo(); });
  await expect(last).toHaveText(was!);
});
