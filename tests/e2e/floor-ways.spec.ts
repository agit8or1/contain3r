/** An upper floor in parts: the ways to join it compared, one tried, applied and taken back (space-planning directive, section 11). */
import { expect, test } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
test('ways to join an upper floor side by side; trying one is one step to undo', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('courtyard-ten'));
  const doc = () => page.evaluate(() => JSON.stringify(Object.entries((window as any).__contain3r.editor.store.doc.entities).sort(([a], [b]) => (a < b ? -1 : 1))));
  const boxes = () => page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).filter((e: any) => e.kind === 'container').length);
  const before = await doc();
  await page.click('#rtab-checks');
  await page.click('#btn-check');
  await expect(page.locator('#design-check [data-finding]').first()).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  await page.locator('[data-do="floor-ways"]').first().click({ timeout: 90_000 });
  const box = page.locator('#floor-ways');
  await expect(box.locator('tbody tr')).toHaveCount(6, { timeout: 90_000 });
  await expect(box.locator('tr[data-way="container"] [data-role="cost"]')).toContainText(/about \$[\d,]+ more/);
  await expect(box.locator('tr[data-way="bridge"] [data-role="cost"]')).toHaveText('not worked out');
  await expect(box.locator('details[data-way="one-stair"] [data-do="try-way"]')).toHaveCount(0);
  const wide = await page.evaluate(() => { const b = document.querySelector('#floor-ways')!; return b.scrollWidth - b.clientWidth; });
  expect(wide).toBeLessThanOrEqual(1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/floor-ways.png` });
  expect(await doc()).toBe(before);
  await box.locator('details[data-way="container"] [data-do="try-way"]').click();
  await expect(page.locator('#floors-modal')).toHaveCount(0);
  expect(await boxes()).toBe(11);
  await page.evaluate(() => (window as any).__contain3r.editor.store.applyTrial('Join the upper floor'));
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await doc()).toBe(before);
});
