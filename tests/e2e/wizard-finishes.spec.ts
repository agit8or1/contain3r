import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('wizard: a floor and a ceiling of the owner’s own take the place of the style', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await page.selectOption('#wizard-floorFinish', 'tile-porcelain');
  await page.selectOption('#wizard-ceilingFinish', 'timber-interior');
  await page.locator('#wizard-finishes').scrollIntoViewIfNeeded();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/wizard-finishes.png` });
  await page.click('#btn-wizard-create');
  await expect(page.locator('#btn-wizard-create')).toHaveCount(0, { timeout: 150_000 });
  const got = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).filter((e: any) => e.kind === 'container').map((e: any) => [e.finishes.floor.id, e.finishes.ceiling.id, e.finishes.interiorWalls.id]));
  expect(got.length).toBeGreaterThan(0);
  for (const x of got) expect(x).toEqual(['tile-porcelain', 'timber-interior', 'drywall-painted']);
});
