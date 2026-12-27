/**
 * Contractor pricing in the browser (owner request 2026-12-18): add trade contractors with a
 * quote or your own estimate, choose what counts in the total, undo. Offline; amounts SYNTHETIC.
 */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

const URL = '/apps/web/dist/index.html';

test('contractors: add electrical and plumbing, price them, leave one out; one undo step per edit; saved in the design', async ({ page }) => {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.editor);
  await page.click('#rtab-qty');
  const sec = page.locator('#contractors');
  await expect(sec).toContainText('No rates are filled in for you');

  await page.selectOption('#contractor-trade', 'electrical');
  await page.click('#btn-contractor-add');
  await page.selectOption('#contractor-trade', 'plumbing');
  await page.click('#btn-contractor-add');
  const rows = page.locator('#contractors-table tbody tr');
  await expect(rows).toHaveCount(2);
  // no amount yet: not priced, never $0
  await expect(page.locator('#contractors-total')).toContainText('2 not priced');

  const el = page.locator('#contractors-table tr[data-trade="electrical"]');
  await el.locator('[data-role="contractor"]').fill('Synthetic Electric');
  await el.locator('[data-role="amount"]').fill('18,500');
  await el.locator('[data-role="amount"]').blur();
  const pl = page.locator('#contractors-table tr[data-trade="plumbing"]');
  await pl.locator('[data-role="amount"]').fill('12000');
  await pl.locator('[data-role="amount"]').blur();
  await pl.locator('[data-role="basis"]').selectOption('estimate');
  // $18,500 + $12,000 = $30,500; quotes $18,500, your estimates $12,000
  await expect(page.locator('#contractors-total')).toContainText('Contractors in the total: $30,500.00');
  await expect(page.locator('#contractors-total')).toContainText('quotes $18,500.00');
  await expect(page.locator('#contractors-total')).toContainText('your estimates $12,000.00');

  // leave plumbing out of the total
  await pl.locator('[data-role="include"]').uncheck();
  await expect(page.locator('#contractors-total')).toContainText('Contractors in the total: $18,500.00');
  await expect(page.locator('#contractors-total')).toContainText('1 left out');
  await page.click('#btn-undo');
  await expect(page.locator('#contractors-total')).toContainText('Contractors in the total: $30,500.00');

  // a bad amount is refused with a message, nothing changes
  await el.locator('[data-role="amount"]').fill('lots');
  await el.locator('[data-role="amount"]').blur();
  await expect(sec.locator('[role="alert"]')).toContainText('Enter the price in dollars');

  const saved = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.contractors) as any[]);
  expect(saved.map((c) => [c.trade, c.amountCents, c.basis, c.include]).sort()).toEqual([
    ['electrical', 1_850_000, 'quote', true],
    ['plumbing', 1_200_000, 'estimate', true],
  ]);
  expect(saved.find((c) => c.trade === 'electrical').contractor).toBe('Synthetic Electric');

  await el.locator('[data-role="remove"]').click();
  await expect(rows).toHaveCount(1);
});
