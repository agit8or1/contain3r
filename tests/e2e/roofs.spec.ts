/** The roofs side by side: nothing changes until one is chosen, and that is one step to undo. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('roofs compared, one chosen, and taken back', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#start-sample-garden-studio');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(/^Garden studio/);
  const system = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.roofing?.system);
  const was = await system();
  await page.click('#rtab-qty');
  await page.click('#btn-roofs-compare');
  await expect(page.locator('#roofs [data-roof]')).toHaveCount(7);
  await expect(page.locator('[data-roof=factory] [data-role=cost]')).toContainText('No new roof is charged');
  expect(await system()).toBe(was);
  if (process.env.ROOFS_SHOT) await page.screenshot({ path: process.env.ROOFS_SHOT });
  await page.locator('[data-roof=over-gable] [data-do=choose]').click();
  await expect(page.locator('[data-roof=over-gable] .chip')).toHaveText('Chosen');
  expect(await system()).toBe('over-roof');
  await page.keyboard.press('Escape');
  await page.click('#btn-undo');
  expect(await system()).toBe(was);
});
