/** How the estimate is made, chosen in the app (cost directive, sections 4, 5 and 11). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('the interior one way or the other, the level, own work, and a price that may be counted twice', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'allowances' }));
  const box = page.locator('#cost-choices');
  await expect(box).toBeVisible();
  const total = async () => Number((await page.locator('#cost-choices-total b').innerText()).replace(/[$,]/g, ''));
  const costing = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.costing);
  const first = await total();
  expect(first).toBeGreaterThan(50_000);
  await page.selectOption('#cost-level', 'economy');
  await expect.poll(total).toBeLessThan(first);
  await page.selectOption('#cost-level', 'standard');
  await expect.poll(total).toBe(first);
  await page.selectOption('#cost-way', 'custom');
  await page.locator('#cost-trades').getByLabel('Painting inside').check();
  await expect(page.locator('#cost-spared')).toContainText('less to pay');
  await expect.poll(total).toBeLessThan(first);
  await page.locator('#cost-labor summary').click();
  await expect(page.locator('#cost-labor summary')).toContainText('of them yours');
  const paid = await total();
  await page.getByLabel('Value of an hour of your own work').fill('25');
  await page.getByLabel('Value of an hour of your own work').blur();
  await expect(page.locator('#cost-economic')).toContainText('not in the total');
  await page.getByLabel('Painter, dollars an hour').fill('50');
  await page.getByLabel('Painter, dollars an hour').blur();
  await expect(page.locator('[data-trade="painter"] input').first()).toHaveValue('50');
  expect(await total()).toBe(paid);
  await page.selectOption('#cost-way', 'contracted');
  await expect.poll(total).toBe(first);
  await page.selectOption('#cost-interior', 'blanket');
  const walls = box.locator('[data-overlap="interior.walls"]');
  await expect(walls).toContainText('Both have it');
  const both = await total();
  await walls.getByLabel(/Leave out the interior walls/).check();
  await expect.poll(total).toBeLessThan(both);
  expect((await costing()).settled).toEqual({ 'interior.walls': 'leave.walls' });
  await walls.getByRole('button', { name: 'Open again' }).click();
  await expect.poll(total).toBe(both);
  await page.selectOption('#cost-steel', 'work');
  const shop = page.locator('#cost-shop');
  await expect(page.locator('#cost-shop-state')).toContainText('Not used yet');
  await expect.poll(total).toBe(both);
  for (const k of ['laborCents', 'steelCents', 'cutFeetPerHour']) await shop.locator('tr', { has: page.locator(`[data-shop="${k}"]`) }).getByRole('button').click();
  for (const [k, v] of [['fitHours', '4'], ['framePounds', '5'], ['beamPounds', '20'], ['postPounds', '12']] as const) {
    await shop.locator(`[data-shop="${k}"]`).fill(v);
    await shop.locator(`[data-shop="${k}"]`).blur();
  }
  await expect(page.locator('#cost-shop-state')).toContainText('In use');
  expect(await total()).not.toBe(both);
  await box.screenshot({ path: 'test-results/cost-choices.png' });
  expect(errors).toEqual([]);
});
