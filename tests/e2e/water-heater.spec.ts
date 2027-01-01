/** The kind of water heater is one choice, and electric or gas follows it. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('a heat pump water heater: what it needs is said, and gas takes it back', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#start-sample-garden-studio');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(/^Garden studio/);
  const choice = () => page.evaluate(() => { const d = (window as any).__contain3r.editor.store.doc; return [d.waterHeater, d.energy?.water]; });
  const kind = page.locator('#water-heater-kind');
  await page.click('#btn-file-menu');
  await page.click('#menu-readiness');
  await page.click('[data-area=site] .ready-row');
  await page.locator('[data-area=site] button', { hasText: 'Open' }).first().click();
  await kind.scrollIntoViewIfNeeded();
  await kind.selectOption('heat-pump');
  expect(await choice()).toEqual(['heat-pump', 'electric']);
  await expect(page.locator('#water-heater-open')).toContainText('condensate');
  await page.locator('[data-energy=water] select').first().selectOption('gas');
  expect(await choice()).toEqual([undefined, 'gas']);
  await expect(kind).toHaveValue('');
  if (process.env.HEATER_SHOT) await page.screenshot({ path: process.env.HEATER_SHOT });
  await page.click('#btn-undo');
  expect(await choice()).toEqual(['heat-pump', 'electric']);
});
