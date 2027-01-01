/** A finding is given to a professional, put off, and opened again; what is only comfort can be set apart. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('notes on findings', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#start-sample-two-bedroom');
  await page.getByRole('tab', { name: 'Checks' }).click();
  await page.locator('#btn-check').click();
  await expect(page.locator('#check-count')).toContainText('to settle', { timeout: 30_000 });
  const all = await page.locator('[data-filter=all]').textContent();
  const row = page.locator('#design-check [data-finding][data-severity=professional]').first();
  const id = await row.getAttribute('data-finding');
  await page.evaluate((k) => document.querySelectorAll('details.find-group, details.find-same').forEach((e) => { if (e.querySelector(`[data-finding="${k}"]`)) (e as HTMLDetailsElement).open = true; }), id);
  const mine = page.locator(`[data-finding="${id}"]`);
  await mine.locator('[data-do=details]').click();
  await mine.locator('[data-do=decide]').click();
  await mine.locator('[data-do=save-note]').click();
  await expect(mine.locator('[role=alert]')).toContainText('Enter who looks at it');
  await mine.locator('[data-field=who]').fill('The engineer');
  await mine.locator('[data-field=note]').fill('Beam over the opening');
  await mine.locator('[data-do=save-note]').click();
  await expect(mine.locator('.issue-note')).toContainText('Given to a professional');
  await expect(mine.locator('.issue-note')).toContainText('approves nothing');
  // it is still counted, and has a list of its own
  expect(await page.locator('[data-filter=all]').textContent()).toBe(all);
  await page.locator('[data-filter=noted]').click();
  await expect(page.locator('#design-check [data-finding]')).toHaveCount(1);
  if (process.env.NOTE_SHOT) await page.screenshot({ path: process.env.NOTE_SHOT });
  await mine.locator('[data-do=reopen]').click();
  await expect(mine.locator('.issue-note')).toContainText('Opened again');
  expect(await page.evaluate((k) => (window as any).__contain3r.editor.store.doc.issues[k!].log.length, id)).toBe(2);
});
