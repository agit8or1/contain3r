/** Foundations compared for this home and site, one chosen, and taken back (directive R1 2026-12-27, phase 13). */
import { expect, test } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
test('foundations side by side, by the site entries; choosing one is one step to undo', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(async () => {
    const { editor } = (window as any).__contain3r;
    await editor.openSample('two-bedroom');
    editor.store.execute({ label: 'test', recipe: (d: any) => { delete d.foundation; d.conditions = { slopePct: { value: 8, source: 'own' } }; } });
  });
  await page.click('#rtab-qty');
  await page.click('#btn-foundation-compare');
  const box = page.locator('#foundations');
  await expect(box.locator('section')).toHaveCount(5);
  await expect(page.locator('#foundations-missing')).toContainText('frost depth');
  await expect(page.locator('#foundations-supports')).toContainText('That many is not shown to be enough');
  await page.locator('#foundations-heights summary').click();
  await expect(page.locator('#foundations-heights')).toContainText('Underside of the steel frame');
  await expect(box.locator('[data-system="slab"]')).toContainText('The ground falls about');
  await box.locator('[data-system="piles"] [data-do="choose"]').click();
  await expect(box.locator('[data-system="piles"] .chip.met', { hasText: 'Chosen' })).toBeVisible();
  const system = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.foundation?.system ?? null);
  expect(await system()).toBe('piles');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/foundations.png` });
  await page.locator('#foundations-site').click();
  await expect(page.locator('#site-conditions')).toBeVisible();
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await system()).toBeNull();
});
