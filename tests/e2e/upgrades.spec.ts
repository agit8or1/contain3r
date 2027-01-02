/** Optional upgrades in the rates (cost directive, sections 41 to 43 and 52). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('upgrades are chosen, priced apart and undone', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'allowances' }));
  const box = page.locator('#upgrades');
  await expect(box.locator('summary')).toContainText('none counted');
  await box.locator('summary').click();
  await page.getByLabel('Outdoor faucet, how many').fill('2');
  await page.getByLabel('Outdoor faucet, how many').blur();
  await expect(box.locator('[data-upgrade="hoseBib"] td').last()).toHaveText('$560');
  await page.getByLabel('Pump that brings hot water sooner, how many').fill('1');
  await page.getByLabel('Pump that brings hot water sooner, how many').blur();
  await expect(page.locator('#upgrades-total')).toContainText('Without a price: Pump that brings hot water sooner');
  await page.getByLabel('Pump that brings hot water sooner, your price for one, dollars').fill('900');
  await page.getByLabel('Pump that brings hot water sooner, your price for one, dollars').blur();
  await expect(box.locator('summary')).toContainText('$1,460');
  await box.screenshot({ path: 'test-results/upgrades.png' });
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  await expect(box.locator('summary')).toContainText('$560');
});
