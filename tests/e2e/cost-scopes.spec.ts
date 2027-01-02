/** Every part of the project with its state; quotes, allowances and what is not needed (cost directive, sections 13, 14 and 16). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('a quote takes the place of the count, a part is not needed, land stays apart, and it is undone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'allowances' }));
  const box = page.locator('#cost-scopes');
  const row = (id: string) => box.locator(`[data-scope="${id}"]`);
  const built = async () => Number((await box.locator('[data-total="construction"] b').innerText()).replace(/[$,]/g, ''));
  const first = await built();
  await expect(box.locator('[data-total="construction"]')).toContainText('incomplete');
  const say = async (id: string, what: string, sum?: string) => {
    await row(id).getByRole('button', { name: /^Change/ }).click();
    await row(id).locator('select').selectOption(what);
    if (sum) await row(id).getByLabel('Amount in dollars').fill(sum);
    await row(id).getByRole('button', { name: 'Save' }).click();
  };
  await say('waste', 'quote', '1500');
  await expect(row('waste')).toHaveAttribute('data-state', 'included');
  await expect.poll(built).toBe(first + 1500);
  await say('land', 'sum', '40000');
  await expect.poll(built).toBe(first + 1500);
  await expect(box.locator('[data-total="all-in"]')).toContainText(`$${(first + 41500).toLocaleString('en-US')}`);
  await say('landscaping', 'none');
  await expect(row('landscaping')).toHaveAttribute('data-state', 'none');
  await row('waste').getByRole('button', { name: /again$/ }).click();
  await expect.poll(built).toBe(first);
  await box.locator('#cost-stages summary').click();
  await expect(box.locator('#cost-stages tbody tr')).toHaveCount(12);
  await box.getByLabel(/Only what is open/).check();
  await expect(row('landscaping')).toHaveCount(0);
  await box.screenshot({ path: 'test-results/cost-scopes.png' });
  expect(errors).toEqual([]);
});
