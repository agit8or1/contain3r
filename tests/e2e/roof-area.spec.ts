/** What the covering of the roof is made of (cost directive, section 34). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('the roofs screen shows the steps from the containers to the covering that is priced', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('pinwheel-eight-c'));
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(/^Pinwheel/);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'roofs' }));
  await page.locator('#roof-area summary').click();
  await expect(page.locator('#roof-area')).toContainText('Overhang past the walls');
  await expect(page.locator('#roof-area')).toContainText('3,050');
});
