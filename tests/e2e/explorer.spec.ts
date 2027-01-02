/** Where the money goes (cost directive, section 64). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('a thing is clicked and priced, the cost is cut another way, and a choice is tried and taken back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.click('#btn-file-menu');
  await page.click('#menu-explorer');
  await expect(page.locator('#explorer')).toBeVisible({ timeout: 20_000 });
  await page.locator('#explorer-pick').selectOption({ label: 'Toilet' });
  await expect(page.locator('#explorer-picked')).toContainText('$');
  await page.locator('#explorer-plan [data-room]').first().dispatchEvent('click');
  await expect(page.locator('#explorer-picked')).toContainText('for each square foot');
  for (const by of ['containers', 'work', 'groups', 'stages', 'rooms']) {
    await page.locator('#explorer-by').selectOption(by);
    await expect(page.locator('#explorer-rows tbody tr').first()).toContainText('$');
  }
  await page.locator('[data-try=level]').selectOption('premium');
  await expect(page.locator('#explorer-result')).toContainText('more');
  await page.locator('#explorer-modal').screenshot({ path: 'test-results/explorer.png' });
  await page.click('#explorer-keep');
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.doc.costing?.level)).toBe('premium');
  await page.evaluate(() => (window as any).__contain3r.editor.store.cancelTrial());
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.doc.costing?.level)).toBeUndefined();
  expect(errors).toEqual([]);
});
