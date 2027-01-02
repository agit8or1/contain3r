/** The project at a glance: figures, and the way to where each is worked out (cost directive, section 62). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('every figure of the dashboard leads somewhere', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  const open = async () => {
    await page.click('#btn-file-menu');
    await page.click('#menu-dashboard');
    await expect(page.locator('#dashboard')).toBeVisible({ timeout: 20_000 });
  };
  await open();
  await expect(page.locator('[data-dash=priced] b')).toContainText('$');
  await page.locator('#dashboard-modal').screenshot({ path: 'test-results/dashboard.png' });
  const ends: Record<string, string> = { priced: '#explorer', unpriced: '#allowances-modal', reserve: '#life', time: '#schedule', location: '#site-conditions', cuts: '#structure', rooms: '#rpanel-spaces', faults: '#rpanel-checks', reviews: '#design-reviews' };
  for (const [id, end] of Object.entries(ends)) {
    await page.locator(`[data-dash=${id}]`).click();
    await expect(page.locator(end).first(), id).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'dashboard' }));
    await expect(page.locator('#dashboard')).toBeVisible({ timeout: 20_000 });
  }
  expect(errors).toEqual([]);
});
