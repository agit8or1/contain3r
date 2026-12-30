import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('wizard: Jacksonville as an example fills in the climate and the place, and nothing else', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await expect(page.locator('#wizard-climate')).toHaveValue('');
  await page.click('#wizard-jacksonville');
  await expect(page.locator('#wizard-climate')).toHaveValue('hot-humid');
  await page.click('#btn-wizard-create');
  await expect(page.locator('#btn-wizard-create')).toHaveCount(0, { timeout: 90_000 });
  const d = await page.evaluate(() => (window as any).__contain3r.editor.store.doc);
  expect(d.insulation.climate).toBe('hot-humid');
  expect(Object.keys(d.conditions)).toEqual(['location']);
  expect(d.conditions.location.value).toContain('example');
});
