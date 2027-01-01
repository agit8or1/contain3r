/** Rooms wanted near, joined or apart (directive of 2026-12-31, section 5): entered, required, measured, undone. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('rooms beside each other: what many homes want, required, measured on the plan, undone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    (window as any).__contain3r.editor.store.execute({
      label: 'two rooms',
      recipe: (d: any) => {
        const levelId = d.levels[0].id;
        d.entities.a = { id: 'a', kind: 'container', levelId, spec: '40hc', cx: 0, cy: 0, rot: 0, label: 'A' };
        d.entities.w = { id: 'w', kind: 'wall', type: 'interior', levelId, x1: 0, y1: -1219, x2: 0, y2: 1219, thicknessMm: 114 };
        d.entities.bed = { id: 'bed', kind: 'furniture', type: 'bedQueen', levelId, cx: -4000, cy: 0, rot: 0 };
        d.entities.st = { id: 'st', kind: 'furniture', type: 'stove', levelId, cx: 4000, cy: 0, rot: 0 };
      },
    });
  });
  await page.click('#rtab-checks');
  const outer = page.locator('details:has(> #room-relations)');
  if (!(await page.locator('#room-relations > summary').isVisible())) await outer.locator('> summary').click();
  const sec = page.locator('#room-relations');
  await sec.locator('> summary').click();
  await sec.locator('select[aria-label="First room"]').selectOption('primary');
  await sec.locator('select[aria-label="Second room"]').selectOption('kitchen');
  await page.click('#btn-relation-add');
  const row = sec.locator('[data-relation="kitchen|primary"]');
  await expect(row).toContainText('The primary bedroom not wall to wall with the kitchen');
  await row.locator('input[type="checkbox"]').check();
  await page.click('#btn-relations-measure');
  await expect(row).toHaveAttribute('data-state', 'not-met');
  await expect(row).toContainText('wall to wall');

  // the same two rooms a second time are refused in words
  await sec.locator('select[aria-label="How they should be"]').selectOption('near');
  await page.click('#btn-relation-add');
  await expect(sec.locator('[role="alert"]')).toContainText('in the list already');
  if (process.env.RELATIONS_SHOT) await sec.screenshot({ path: process.env.RELATIONS_SHOT });

  await page.click('#btn-relations-usual');
  await expect(sec.locator('li')).toHaveCount(9);
  await page.keyboard.press('Control+z');
  await expect(sec.locator('li')).toHaveCount(1);
  expect(errors).toEqual([]);
});
