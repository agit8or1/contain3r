/** Order of the work and its time (cost directive, section 61). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('a waiting time on the longest chain moves the end, and can be undone', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.click('#btn-file-menu');
  await page.click('#menu-schedule');
  const all = page.locator('#schedule');
  await expect(all).toBeVisible({ timeout: 20_000 });
  const was = Number(await all.getAttribute('data-length'));
  const task = page.locator('[data-plan-task=permit-issued]');
  await task.locator('button').click();
  await task.getByLabel('days of waiting').fill('400');
  await task.getByLabel('days of waiting').blur();
  await expect.poll(async () => Number(await all.getAttribute('data-length'))).toBeGreaterThan(Math.max(was, 399));
  await expect(task).toHaveAttribute('data-critical', 'true');
  await page.fill('#schedule-start', '2027-03-01');
  await expect(all).toContainText('2027-03-01');
  await page.locator('#schedule-modal').screenshot({ path: 'test-results/schedule.png' });
  await page.evaluate(() => { const s = (window as any).__contain3r.editor.store; s.undo(); s.undo(); });
  await expect(all).toHaveAttribute('data-length', String(was));
});
