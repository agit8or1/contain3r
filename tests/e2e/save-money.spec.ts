/** The budget and the proposals to save money (cost directive, sections 17 and 18). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('a budget that is short, proposals with what they give up, two together, tried, cancelled and kept', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  const open = () => page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'allowances' }));
  await open();
  const box = page.locator('#save-money');
  const costing = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.costing ?? null);
  await page.fill('#budget-wizard-total', '100000');
  await page.locator('#budget-wizard-total').blur();
  await expect(page.locator('#budget-state')).toHaveAttribute('data-state', 'short');
  await expect(page.locator('#budget-state')).toContainText('never made for you');
  await page.fill('#budget-wizard-total', '900000');
  await page.locator('#budget-wizard-total').blur();
  await expect(page.locator('#budget-state')).toHaveAttribute('data-state', 'open');
  await page.click('#btn-save-money');
  await expect(box.locator('[data-idea="own"]')).toContainText('Gives up', { timeout: 30_000 });
  await box.locator('[data-idea="own"] input').check();
  await box.locator('[data-idea="level"] input').check();
  await page.click('#btn-save-together');
  await expect(page.locator('#save-plan')).toContainText('Each alone would add up to', { timeout: 30_000 });
  await box.screenshot({ path: 'test-results/save-money.png' });
  await page.click('#btn-save-try');
  expect(await costing()).toMatchObject({ way: 'partial', level: 'economy' });
  await page.evaluate(() => (window as any).__contain3r.editor.store.cancelTrial());
  expect(await costing()).toBeNull();
  expect(errors).toEqual([]);
});
