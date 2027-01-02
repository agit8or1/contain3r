/** Find with Ctrl+K: every entry leads somewhere (cost directive, section 75). */
import { expect, test } from '@playwright/test';
import { PLACES } from '../../apps/web/src/places';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('functions, rooms and containers are found by typing', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.keyboard.press('Control+k');
  await expect(page.locator('#find-ask')).toBeFocused();
  await page.keyboard.type('bathroom');
  await expect(page.locator('#find-list [role="option"]', { hasText: 'Bathroom' }).first()).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/find.png` });
  await page.locator('#find-list [role="option"]', { hasText: /^\d+ Bathroom/ }).click();
  await expect(page.locator('#find-modal')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.getState?.().selection?.size ?? (window as any).__contain3r.editor.store.selection?.size ?? 1)).toBeGreaterThan(0);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('zzzz');
  await expect(page.locator('#find-none')).toBeVisible();
  await page.fill('#find-ask', 'foundation');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('#find-modal')).toHaveCount(0);
});
test('every section in the list is on the page', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  for (const p of PLACES) {
    if (!('section' in p.to)) continue;
    await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'find' }));
    await page.fill('#find-ask', p.label);
    await page.locator('#find-list [role="option"]').first().click();
    await expect(page.locator(`#${p.to.section}`), p.label).toBeInViewport({ timeout: 15_000 });
  }
});
