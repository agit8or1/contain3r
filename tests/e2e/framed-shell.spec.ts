/** Containers against a framed shell (cost directive, section 23). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('the comparison names its sources, what it leaves out and the containers that lost their walls', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('pinwheel-eight-c'));
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(/^Pinwheel/);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'allowances' }));
  const box = page.locator('#systems');
  await box.locator('summary').click();
  await expect(page.locator('#systems-result')).toContainText('less framed');
  await expect(page.locator('#systems-parts')).toContainText('West wing, yard side');
  await expect(box).toContainText('Insulated panels (SIP): no figure');
  await expect(box.locator('a[href*="nahb.org"]')).toHaveCount(1);
  await box.screenshot({ path: 'test-results/systems.png' });
});
