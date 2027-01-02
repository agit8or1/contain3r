/** Where the project stands: four things, and the permit as a person records it (cost directive, section 71). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('design, price, review and permit are shown apart, and a permit is recorded and undone', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'readiness' }));
  await expect(page.locator('#standing details')).toHaveCount(4, { timeout: 60_000 });
  const permit = page.locator('[data-standing="permit"]');
  await expect(permit.locator('summary')).toContainText('No application recorded');
  await permit.locator('summary').click();
  await page.fill('#permit-date', '2027-01-02');
  await page.fill('#permit-by', 'Building department');
  await page.fill('#permit-number', 'B-17');
  await page.locator('#permit-form button').click();
  await expect(permit.locator('summary')).toContainText('Application handed in');
  await expect(permit.locator('[data-permit="submitted"]')).toContainText('number B-17');
  // it settles nothing else
  await expect(page.locator('[data-standing="review"] summary')).toContainText('No document recorded');
  if (process.env.SHOTS) { await page.locator('[data-standing="design"] summary').click(); await page.screenshot({ path: `${process.env.SHOTS}/standing.png` }); }
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  await expect(permit.locator('summary')).toContainText('No application recorded');
});
