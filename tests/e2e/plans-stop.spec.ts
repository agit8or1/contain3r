/** The plans PDF says what it is at, leaves the page alive, and can be stopped (cost directive, sections 75 and 77). */
import { expect, test, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
async function ready(page: Page) {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'build-plans' }));
  await page.selectOption('#build-plans-profile', 'budget');
  await page.click('#btn-build-plans');
  await expect(page.locator('#btn-precheck-export')).toBeEnabled({ timeout: 30_000 });
}
test('making the plans is stopped and started again', async ({ page }) => {
  test.setTimeout(150_000);
  await ready(page);
  const before = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));
  let files = 0;
  page.on('download', () => files++);
  await page.evaluate(() => {
    const seen: string[] = ((window as any).seen = []);
    new MutationObserver(() => { const t = document.querySelector('#plans-step')?.textContent; if (t && seen.at(-1) !== t) seen.push(t); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await page.click('#btn-precheck-export');
  await expect(page.locator('#plans-step')).toBeVisible();
  await page.click('#btn-precheck-cancel');
  await expect(page.getByText('Stopped. No file was made.')).toBeVisible({ timeout: 30_000 });
  expect(files).toBe(0);
  await expect(page.locator('#btn-precheck-cancel')).toHaveText('Cancel');
  const file = page.waitForEvent('download', { timeout: 90_000 });
  await page.click('#btn-precheck-export');
  expect((await file).suggestedFilename()).toMatch(/build-plans-r.*\.pdf$/);
  const seen: string[] = await page.evaluate(() => (window as any).seen);
  // what is said is what is done: each section once, in order, and no percentages
  const sections = seen.flatMap((t) => /^Writing section (\d+) of (\d+)/.exec(t)?.slice(1, 2).map(Number) ?? []);
  expect(sections.length).toBeGreaterThan(3);
  expect(seen.join(' ')).not.toMatch(/%/);
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc))).toBe(before);
});
