/** Limits for the steel from an engineer or maker (directive of 2026-12-31, section 2): empty until entered, measured, undone. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('structure: limits for the steel need a source, start empty and name what goes beyond them', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    (window as any).__contain3r.editor.store.execute({
      label: 'joined boxes',
      recipe: (d: any) => {
        const levelId = d.levels[0].id;
        for (const [id, cy] of [['a', 0], ['b', 2438]]) d.entities[id as string] = { id, kind: 'container', levelId, spec: '40hc', cx: 0, cy, rot: 0, label: id };
        d.entities.j = { id: 'j', kind: 'join', levelId, a: 'a', b: 'b' };
      },
    });
  });
  await page.click('#rtab-qty');
  const sec = page.locator('#steel-limits');
  await expect(page.locator('#btn-steel-limits')).toBeDisabled();
  await sec.locator('input').first().fill('Engineer, S-101');
  await page.click('#btn-steel-limits');
  const post = sec.locator('input[aria-label="Steel to keep beside each corner post"]');
  await expect(post).toHaveValue('');
  await expect(sec.locator('[data-role="limit-count"]')).toContainText('Nothing drawn goes beyond');
  await post.fill('2');
  await post.blur();
  await expect(sec.locator('li')).toHaveCount(2);
  await expect(sec.locator('li').first()).toContainText('beside a corner post');
  await sec.locator('summary').click();
  await sec.locator('details input[type="checkbox"]').first().check();
  await expect(sec.locator('li')).toHaveCount(3);
  if (process.env.LIMITS_SHOT) await sec.screenshot({ path: process.env.LIMITS_SHOT });
  await page.click('#btn-steel-limits-clear');
  await expect(page.locator('#btn-steel-limits')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(sec.locator('li')).toHaveCount(3);
  expect(errors).toEqual([]);
});
