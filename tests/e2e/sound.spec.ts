/** Sound in the browser: a way of noise into a bedroom, what is chosen against it, and a mat that never joins the quantities. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

const SHOTS = process.env.SHOTS;

test('sound: choose against noise, a bridge defeats it, and compare a mat', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({
      label: 'test pair',
      recipe: (d: any) => {
        const L = d.levels[0].id;
        d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0, label: 'North' };
        d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0, label: 'South' };
        d.entities.bed = { id: 'bed', kind: 'furniture', levelId: L, type: 'bedQueen', cx: 0, cy: 0, rot: 0 };
        d.entities.screen = { id: 'screen', kind: 'furniture', levelId: L, type: 'theaterScreen', cx: 3000, cy: 3400, rot: 0 };
        d.entities.seats = { id: 'seats', kind: 'furniture', levelId: L, type: 'theaterSeats', cx: 0, cy: 2438, rot: 0 };
      },
    });
  });
  await page.click('#rtab-qty');
  await page.click('#btn-insulation-a');
  const sound = page.locator('#sound');
  await expect(sound).toHaveAttribute('data-state', 'unverified');
  const way = sound.locator('details[data-path]').first();
  await way.locator('summary').click();
  await expect(way).toContainText('fastened into the container steel');
  await way.locator('[data-measure="decoupled-framing"]').check();
  await expect(way).toHaveAttribute('data-state', 'failed');
  await expect(sound).toHaveAttribute('data-state', 'failed');
  // what a quieter wall costs is an idea with a price, never a rating
  const costs = page.locator('#sound-costs');
  await costs.locator('summary').click();
  await expect(costs).toContainText('not tested assemblies');
  await expect(costs.locator('tbody tr').first()).toContainText('$');
  // free of the steel it is no longer defeated, and still nothing passes
  await page.click('#btn-shell-preview');
  await page.click('#btn-shell-apply');
  await expect(sound).toHaveAttribute('data-state', 'unverified');

  // what hangs on the wall needs something solid behind it
  const backing = page.locator('#backing');
  await backing.locator('summary').click();
  await expect(backing).toHaveAttribute('data-open', '1');
  await backing.locator('[data-item="screen"] input').fill('Drawing S-12');
  await backing.locator('[data-item="screen"] input').blur();
  await expect(backing).toHaveAttribute('data-open', '0');

  await page.click('#btn-mat');
  await page.selectOption('#mat-add', JSON.stringify(['a', 'S']));
  await expect(page.locator('#mat-sum')).toContainText('3 packs, $209.85');
  await expect(page.locator('#mat-refused')).toContainText('Not to be used here as it stands');
  await expect(page.locator('#mat')).toContainText('It is not in the quantities, the estimate or the plans');
  if (SHOTS) {
    await way.scrollIntoViewIfNeeded();
    await sound.screenshot({ path: `${SHOTS}/sound.png` });
  }
  await page.click('#btn-mat-remove');
  await expect(page.locator('#mat')).toHaveCount(0);
  expect(errors).toEqual([]);
});
