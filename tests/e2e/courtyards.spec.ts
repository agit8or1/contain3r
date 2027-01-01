/** Two closed courtyards: each keeps its own drainage, and the panel says how deep rain stands in it. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('each courtyard has its own fields, and how deep a storm stands', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() =>
    (window as any).__contain3r.editor.store.execute({
      label: 'two courtyards',
      recipe: (d: any) => {
        const [long, w, short] = [12192, 2438, 6058];
        const put = (id: string, cx: number, cy: number, rot: number, spec: string) => (d.entities[id] = { id, kind: 'container', levelId: d.levels[0].id, spec, cx, cy, rot });
        ['top', 'mid', 'low'].forEach((id, n) => put(id, 0, n * (short + w), 0, '40hc'));
        ['a', 'b'].forEach((id, n) => [['l', -1], ['r', 1]].forEach(([s, k]: any) => put(id + s, (k * (long - w)) / 2, n * (short + w) + (short + w) / 2, 90, '20hc')));
      },
    }),
  );
  const drainage = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.weatherproofing?.drainage);
  await page.click('#rtab-qty');
  await page.click('#btn-weatherproofing-start');
  await page.locator('#wp-drain-yard input').check();
  await expect(page.locator('[data-role=yard]')).toHaveCount(2);
  const second = page.locator('[data-role=yard]').nth(1);
  await second.getByLabel('Drains').fill('2');
  await second.getByLabel('Drains').blur();
  await second.getByLabel('Below the door sills').fill('4');
  await second.getByLabel('Below the door sills').blur();
  const d = await drainage();
  expect(d.yard).toBeUndefined();
  expect(d.yards).toHaveLength(1);
  expect(d.yards[0].plan).toMatchObject({ drains: 2 });
  await expect(page.locator('[data-role=yard]').first().getByLabel('Drains')).toHaveValue('');
  await expect(page.locator('#wp-storms')).toContainText('Courtyard 2: 1 in of rain');
  await expect(page.locator('#wp-storms')).toContainText('over the door sills');
  await expect(page.locator('#wp-storms')).toContainText('comes on top');
  // rainfall counts only with its source; a part with its own surface; an outlet too high needs a pump
  const rain = second.locator('[data-role=yard-rain]');
  await rain.getByLabel('Rain, inches').fill('2');
  await rain.getByLabel('Rain, minutes').fill('30');
  await expect(rain.getByRole('button', { name: 'Use' })).toBeDisabled();
  await rain.getByLabel('Source of the rainfall').fill('Synthetic record');
  await rain.getByRole('button', { name: 'Use' }).click();
  await expect(page.locator('#wp-storms')).toContainText('gallons arrive each minute');
  await second.getByLabel('Area of the part, sq ft').fill('60');
  await second.locator('[data-role=yard-mixed]').getByRole('button', { name: 'Add' }).click();
  await expect(second.locator('[data-role=yard-mixed]')).toContainText('Planting 60 sq ft');
  await second.getByLabel('Outlet below the drain').fill('-4');
  await second.getByLabel('Outlet below the drain').blur();
  await second.getByLabel('Pump').selectOption('mains');
  await expect(page.locator('#wp-storms')).toContainText('a storm that cuts the power stops it');
  const kept = (await drainage()).yards[0].plan;
  expect(kept).toMatchObject({ dropMm: -101.6, pump: 'mains', mixed: [{ surface: 'planting', sf: 60 }], rain: { inches: 2, minutes: 30, source: 'Synthetic record' } });
  if (process.env.YARDS_SHOT) await page.locator('#wp-storms').scrollIntoViewIfNeeded().then(() => page.screenshot({ path: process.env.YARDS_SHOT! }));
});
