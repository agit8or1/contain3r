/** Documents of professionals in the Checks tab (cost directive, section 58). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('a document is recorded for a discipline, goes out of date with the design, and can be undone', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.click('#rtab-checks');
  const all = page.locator('#design-reviews');
  if (!(await all.count())) await page.locator('#btn-check').click();
  await expect(all).toBeVisible({ timeout: 30_000 });
  await all.locator('> summary').click();
  const desk = page.locator('[data-desk=structural]');
  await desk.locator('summary').click();
  await desk.locator('[data-act=add]').click();
  await desk.getByLabel('Title or number').fill('S-101');
  await desk.getByLabel('Responsible person or company').fill('A. Engineer');
  await desk.getByLabel('Date of the document').fill('2027-01-02');
  await desk.getByRole('button', { name: 'Record', exact: true }).click();
  await expect(desk).toHaveAttribute('data-state', 'recorded');
  await page.evaluate(() => (window as any).__contain3r.editor.store.execute({ label: 'move', recipe: (d: any) => { (Object.values(d.entities) as any[]).find((e) => e.kind === 'container').cx += 3000; } }));
  await expect(page.locator('[data-review=review-1]')).toHaveAttribute('data-current', 'false');
  await page.evaluate(() => { const s = (window as any).__contain3r.editor.store; s.undo(); s.undo(); });
  await expect(page.locator('[data-review]')).toHaveCount(0);
});
