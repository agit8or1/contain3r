/** The original steel roofs kept: chosen in one click, surveyed roof by roof, nothing charged, undone and redone. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('the original roofs are kept, one is surveyed, and no new roof is charged', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() =>
    (window as any).__contain3r.editor.store.execute({
      label: 'pair',
      recipe: (d: any) => {
        for (const [id, cy] of [['a', 0], ['b', 2438]] as const) d.entities[id] = { id, kind: 'container', levelId: d.levels[0].id, spec: '40hc', cx: 0, cy, rot: 0, label: id === 'a' ? 'North' : 'South' };
      },
    }),
  );
  const roofing = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.roofing);
  await page.click('#rtab-qty');
  await page.click('#btn-roofing-keep');
  expect(await roofing()).toMatchObject({ system: 'factory', roofs: {} });
  await expect(page.locator('#rf-warnings')).toContainText('not known yet for all 2 roofs');
  await expect(page.locator('#rf-layers')).toBeHidden();
  const north = page.locator('[data-role=factory-roof][data-container=a]');
  await north.getByLabel('Rain').selectOption('minY');
  await expect(north).toContainText('Not saved yet');
  expect((await roofing()).surveys).toBeUndefined();
  await north.getByLabel('Seen by, on').fill('Owner, after rain');
  await north.getByLabel('Seen by, on').blur();
  expect((await roofing()).surveys).toEqual({ a: { water: 'minY', source: 'Owner, after rain' } });
  await expect(page.locator('#rf-warnings')).toContainText('not known yet for South');
  if (process.env.FACTORY_SHOT) await page.locator('#roofing').screenshot({ path: process.env.FACTORY_SHOT });
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  await expect(north.getByLabel('Rain')).toHaveValue('');
  await page.evaluate(() => (window as any).__contain3r.editor.store.redo());
  await expect(north.getByLabel('Rain')).toHaveValue('minY');
});
