/** One container keeps its original steel roof under a new one for the rest. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('a container left out of the new roof, and back', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#start-sample-two-bedroom');
  const roofs = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.roofing?.roofs);
  await page.getByRole('tab', { name: 'Quantities' }).click();
  await page.locator('#btn-roofing-start').click();
  const box = page.locator('#rf-roofs input[data-keep]').first();
  await box.scrollIntoViewIfNeeded();
  const id = (await box.getAttribute('data-keep'))!;
  await box.check();
  expect((await roofs())[id]).toEqual({ keep: true });
  await expect(page.locator(`#rf-roofs [data-kept="${id}"]`)).toContainText('Keep the original steel roof here');
  await expect(page.locator('#rf-warnings')).toContainText('1 of 2 roofs stay as they are');
  if (process.env.ROOF_SHOT) await page.screenshot({ path: process.env.ROOF_SHOT });
  // no field runs past the edge of the panel
  const wide = await page.locator('#roofing').evaluate((p) => [...p.querySelectorAll('select, input')].filter((e) => e.getBoundingClientRect().width && e.getBoundingClientRect().right > p.getBoundingClientRect().right + 1).map((e) => e.id || e.outerHTML.slice(0, 80)));
  expect(wide).toEqual([]);
  await page.locator(`#rf-roofs input[data-keep="${id}"]`).uncheck();
  expect((await roofs())[id]).toBeUndefined();
});
