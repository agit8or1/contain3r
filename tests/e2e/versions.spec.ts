/** Two kept versions of a design over each other (directive 2026-12-27, phase 32). */
import { expect, test } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
test('two versions over each other: what was, what is, every change, and the findings only one has', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#start-sample-two-bedroom');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(/^Two-bedroom/);
  page.on('dialog', (d) => void d.accept('First idea'));
  await page.click('#rtab-qty');
  await page.click('#btn-alternative-copy');
  await expect(page.locator('#alternatives-list li')).toHaveCount(1);
  // the toilet goes, the bed stands in front of a door
  const moved = await page.evaluate(() => {
    const { store } = (window as any).__contain3r.editor;
    const es = Object.values(store.doc.entities) as any[];
    const toilet = es.find((e) => e.type === 'toilet');
    const bed = es.find((e) => e.type === 'bedQueen' || /^bed/.test(e.type ?? ''));
    store.execute({ label: 'test', recipe: (d: any) => { delete d.entities[toilet.id]; d.entities[bed.id].cx += 700; } });
    return { toilet: toilet.id, bed: bed.id };
  });
  expect(moved.bed).toBeTruthy();
  await page.click('#btn-versions');
  const pic = page.locator('#versions-overlay');
  // the toilet and the old place of the bed, and the new one
  await expect(pic.locator('.was .item')).toHaveCount(2);
  await expect(pic.locator('.item.mark')).toHaveCount(1);
  await expect(page.locator('#versions-changes')).toContainText('Toilet taken away');
  const before = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));
  await page.click('#versions-check');
  await expect(page.locator('#versions-findings')).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('#versions-new')).toContainText(/toilet/i);
  await expect(page.locator('#alternatives-table tr[data-role="rooms"] td').first()).toHaveText('2, 1 (1 without a toilet)');
  expect(Number(await page.locator('#versions-new').getAttribute('data-count'))).toBeGreaterThan(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/versions.png` });
  // the other way round the toilet is what comes
  await page.click('#versions-swap');
  await expect(pic.locator('.was .item')).toHaveCount(1);
  await expect(pic.locator('.item.mark')).toHaveCount(2);
  await expect(page.locator('#versions-gone')).toContainText(/toilet/i);
  // looking changes nothing
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc))).toBe(before);
  await page.keyboard.press('Escape');
  // a copy of the copy, the first stays
  await page.locator('#alternatives-list [data-role="duplicate"]').first().click();
  await expect(page.locator('#alternatives-list li')).toHaveCount(2);
  await expect(page.locator('#alternatives-list')).toContainText('First idea, copy');
});
