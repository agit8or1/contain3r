import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('wishes: rooms for the people, a lot that is too narrow, a budget, and all of it kept with the project', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await page.locator('#wizard-wishes > summary').click();
  await page.fill('#wizard-people-adults', '2');
  await page.fill('#wizard-people-children', '1');
  await page.click('#btn-wizard-rooms');
  await expect(page.locator('#wizard-bedrooms')).toHaveValue('2');
  // 45 ft of street are too narrow for a home in one line; what is offered keeps both bedrooms
  await page.locator('input[name="wizard-layout"][value="line"]').check();
  await page.fill('#wizard-wish-width', '45');
  await expect(page.locator('#wizard-wishes-met')).toContainText('wide, and you have 45');
  if (process.env.SHOTS) await page.locator('#wizard-wishes').screenshot({ path: `${process.env.SHOTS}/wishes.png` });
  if (process.env.SHOTS) await page.locator('#wizard-wishes-met').screenshot({ path: `${process.env.SHOTS}/wishes-met.png` });
  await page.locator('[data-wish-option="0"]').click();
  await expect(page.locator('#wizard-wishes-met')).not.toContainText('you have 45');
  await expect(page.locator('#wizard-bedrooms')).toHaveValue('2');
  await page.fill('#wizard-wish-budget', '1000');
  await page.selectOption('#wizard-first', 'storage');
  await expect(page.locator('#wizard-storage')).toBeChecked();
  await page.fill('#wizard-wish-primary', '60');
  await page.fill('#wizard-wish-bedroom', '300');
  await expect(page.locator('#wizard-bedroom-sizes')).toContainText('measures the finished bedrooms');
  await page.click('#btn-wizard-health');
  await expect(page.locator('#wizard-budget')).toContainText('over your budget of $1,000', { timeout: 120_000 });
  await expect(page.locator('#wizard-bedroom-sizes')).toContainText(/Smaller than you want: Bedroom 2, .* of 300/);
  await expect(page.locator('#wizard-bedroom-sizes')).not.toContainText('Primary bedroom,');
  if (process.env.SHOTS) await page.locator('#wizard-wishes-met').screenshot({ path: `${process.env.SHOTS}/wishes-met.png` });
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-wishes')).toHaveCount(0, { timeout: 120_000 });
  const d = await page.evaluate(() => { const x = (window as any).__contain3r.editor.store.doc; return { space: x.space, budget: x.budget }; });
  expect(d.budget).toEqual({ totalCents: 100_000 });
  expect(d.space.people).toEqual({ adults: 2, children: 1 });
  expect(d.space.shares.storage).toBe(25);
  expect(d.space.sizes.bedroom[0]).toBeCloseTo(27.87, 1);
});
