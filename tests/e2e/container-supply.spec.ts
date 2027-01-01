/** Kinds of container compared by what was offered (directive of 2026-12-31, section 41). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('kinds of container: figures entered, compared only when complete, chosen for the estimate', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    (window as any).__contain3r.editor.store.execute({
      label: 'two boxes',
      recipe: (d: any) => {
        for (const [id, cy] of [['a', 0], ['b', 2438]]) d.entities[id as string] = { id, kind: 'container', levelId: d.levels[0].id, spec: '40hc', cx: 0, cy, rot: 0, label: id };
      },
    });
  });
  await page.click('#rtab-qty');
  const sec = page.locator('#container-supply');
  const kind = sec.locator('select[aria-label="Kind of container to enter"]');
  const fill = async (k: string, price: string, rest: string, skipLast = false) => {
    await kind.selectOption(k);
    const n = await sec.locator('input[type="number"]').count();
    for (let i = 0; i < (skipLast ? n - 1 : n); i++) {
      const f = sec.locator('input[type="number"]').nth(i);
      await f.fill(i ? rest : price);
      await f.blur();
    }
  };
  await fill('used', '2500', '100');
  await fill('one-trip', '5000', '0', true);
  const row = (k: string) => sec.locator(`[data-kind="${k}"]`);
  // two containers: 2 × (2,500 + 10 × 100)
  await expect(row('used').locator('td').last()).toHaveText('$7,000');
  await expect(row('one-trip')).toHaveAttribute('data-complete', 'false');
  await expect(row('one-trip').locator('td').last()).toHaveText('at least $10,000');
  await expect(sec.locator('[data-role="supply-advice"]')).toContainText('Two kinds with every figure are needed');
  await sec.locator('input[type="number"]').last().fill('0');
  await sec.locator('input[type="number"]').last().blur();
  await expect(sec.locator('[data-role="supply-advice"]')).toContainText('Used (condition not said) costs least, ready to build with: $3,000 less than one-trip');
  await sec.locator('select[aria-label="Kind of container in the estimate"]').selectOption('used');
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.doc.containerSupply.chosen)).toBe('used');
  await expect(sec.locator('[data-role="supply-room"]')).toContainText('may cost up to $2,400 before one-trip');
  if (process.env.SUPPLY_SHOT) await sec.screenshot({ path: process.env.SUPPLY_SHOT });
  await page.keyboard.press('Control+z');
  await expect(sec.locator('select[aria-label="Kind of container in the estimate"]')).toHaveValue('');
  // a published price is offered, and is only there once it is taken
  await kind.selectOption('cargo-worthy');
  await expect(row('cargo-worthy')).toHaveCount(0);
  await sec.getByRole('button', { name: 'Use $2,600' }).click();
  await expect(row('cargo-worthy').locator('td').last()).toHaveText('at least $5,200');
  await expect(sec.getByLabel('Offered by, and when')).toHaveValue(/^Published, read 2027-01-01/);
  expect(errors).toEqual([]);
});
