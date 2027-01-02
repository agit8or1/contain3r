/** Quotes, orders and payments in the estimate (cost directive, sections 14, 65 and 66). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('two quotes compared, one chosen, an order and a deposit against the kept estimate', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'allowances' }));
  const box = page.locator('#job-money');
  const costing = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.costing ?? null);
  await page.click('#btn-keep-estimate');
  await expect(page.locator('#kept-estimates')).toContainText('Original estimate');
  const add = async (from: string, sum: string, parts: string[]) => {
    await page.click('#btn-add-bid');
    const f = page.locator('#bid-form');
    await f.locator('[name="from"]').fill(from);
    await f.locator('[name="sum"]').fill(sum);
    for (const p of parts) await f.locator('select[aria-label^="Add a part"]').selectOption(p);
    for (const p of ['materials', 'labor', 'equipment', 'delivery', 'tax']) await f.locator(`[name="${p}"]`).selectOption('in');
    await f.locator('button[type="submit"]').click();
    await expect(f).toHaveCount(0);
  };
  await add('Low Electric', '9000', ['electrical']);
  await add('Full Service', '31000', ['electrical', 'plumbing']);
  const low = box.locator('[data-bid="Low Electric"]');
  await expect(low).toContainText('it has less in it');
  await expect(low).toContainText('Not in it: Plumbing');
  await box.getByLabel('Choose the quote of Full Service').click();
  await expect(page.locator('[data-scope="electrical"]')).toContainText('Full Service');
  await expect(page.locator('[data-scope="plumbing"]')).toHaveAttribute('data-state', 'within');
  const pay = async (kind: string, sum: string) => {
    await page.click('#btn-add-money');
    const f = page.locator('#money-form');
    await f.locator('select').first().selectOption(kind);
    await f.locator('[name="scope"]').selectOption('electrical');
    await f.locator('[name="sum"]').fill(sum);
    await f.locator('button[type="submit"]').click();
    await expect(f).toHaveCount(0);
  };
  await pay('order', '31000');
  await pay('deposit', '5000');
  await expect(page.locator('#job-totals')).toContainText('$5,000.00');
  await expect(page.locator('[data-part="electrical"]')).toContainText('$31,000.00');
  await expect(page.locator('[data-part="plumbing"]')).toContainText('in the quote of Full Service');
  await expect(page.locator('#job-open')).toContainText('will cost more than this');
  await page.locator('#cost-rooms summary').click();
  await expect(page.locator('#cost-rooms')).toContainText('The whole home, in no room');
  await box.screenshot({ path: 'test-results/job-money.png' });
  expect((await costing()).bids.filter((b: any) => b.chosen)).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('a change of prices makes the plans of Optimize Design out of date', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  const ui = (modal: string) => page.evaluate((m) => (window as any).__contain3r.editor.setUi({ modal: m }), modal);
  await ui('optimize');
  await page.click('#optimize-mode-best');
  await page.click('#btn-optimize-go');
  await expect(page.locator('#optimize [data-try]').first()).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('#optimize')).not.toContainText('its prices changed after this');
  await ui('allowances');
  await page.locator('#cost-choices select').first().selectOption({ index: 1 });
  await ui('optimize');
  await expect(page.locator('#optimize')).toContainText('its prices changed after this');
  await expect(page.locator('#optimize [data-try]').first()).toBeDisabled();
});
