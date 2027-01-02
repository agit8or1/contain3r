/** The homeowner summary as a PDF (cost directive, section 69). */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('the homeowner summary shows the home before what is open', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.click('#btn-build-plans-open');
  await page.selectOption('#build-plans-profile', 'owner');
  await expect(page.locator('#build-plans-profile')).toHaveValue('owner');
  const wait = page.waitForEvent('download', { timeout: 150_000 });
  await page.click('#btn-build-plans');
  await page.click('#btn-precheck-export');
  const f = await wait;
  const bytes = readFileSync((await f.path())!);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  await expect(page.locator('#pdf-look')).toHaveAttribute('data-wrong', '0', { timeout: 60_000 });
});
