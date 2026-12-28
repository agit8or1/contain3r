import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('wizard: keeping more of the steel leaves parts of the walls between containers', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await page.selectOption('#wizard-steel', 'keep');
  await expect(page.getByText('An engineer still has to design each opening.')).toBeVisible();
  await page.click('#btn-wizard-create');
  await expect(page.locator('#btn-wizard-create')).toHaveCount(0, { timeout: 90_000 });
  const joins = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).filter((e: any) => e.kind === 'join').map((e: any) => e.removal?.widthMm ?? null));
  expect(joins.length).toBeGreaterThan(0);
  expect(joins.filter((w) => w !== null && [1829, 2438, 3658].includes(w as number)).length).toBeGreaterThan(0);
});
