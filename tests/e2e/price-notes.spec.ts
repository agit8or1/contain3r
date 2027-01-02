/** A list of prices read, looked over, used and taken back (cost directive, sections 8 and 9). Synthetic prices. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('prices read from a file: shown first, used after yes, removed again; nothing is sent', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'allowances' }));
  const box = page.locator('#price-notes');
  const total = () => page.locator('#cost-choices-total b').innerText();
  const first = await total();
  const list = page.waitForEvent('download');
  await box.locator('#price-template').click();
  expect((await list).suggestedFilename()).toMatch(/-prices\.csv$/);
  const csv = 'Key,Price,Unit,Supplier,Date,Includes\nplan.crane,9000,ea,Crane Co,2026-12-01,installed\nplan.crane,abc,ea,Crane Co,2026-12-01,installed\n';
  await box.locator('#price-notes-file').setInputFiles({ name: 'prices.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(box.locator('#price-found')).toContainText('1 price can be read, 1 row cannot');
  await expect(box.locator('#price-found li')).toContainText('Row 3');
  expect(await total()).toBe(first);
  await box.getByRole('button', { name: 'Add 1' }).click();
  await expect(box.locator('#price-notes-table')).toContainText('Crane Co, 2026-12-01');
  await expect.poll(total).not.toBe(first);
  await box.screenshot({ path: 'test-results/price-notes.png' });
  await box.getByRole('button', { name: /^Remove the price/ }).click();
  await expect.poll(total).toBe(first);
  expect(sent).toEqual([]);
});
