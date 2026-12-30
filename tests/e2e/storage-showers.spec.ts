/** Owner requests 2026-12-29 in the app: a main suite, larger showers, a storage container or a secure room. */
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const start = async (page: Page) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
};
const doc = (page: Page) =>
  page.evaluate(() => {
    const d = (window as any).__contain3r.editor.store.doc;
    const sorted = (o: object) => Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1));
    return JSON.stringify([sorted(d.entities), sorted(d.spaces), d.intent ?? null]);
  });
const types = (page: Page) => page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).map((e: any) => e.type ?? e.kind));

test('a secure room for the open home: places, one tried, kept, taken back', async ({ page }) => {
  test.setTimeout(240_000);
  await start(page);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('two-bedroom'));
  const before = await doc(page);
  await page.click('#btn-storage-unit');
  await expect(page.locator('#storage-unit .note').first()).toContainText('no storm shelter');
  await page.selectOption('#storage-use', 'safe');
  await page.selectOption('#storage-place', 'separate');
  await page.click('#btn-storage-find');
  const first = page.locator('#storage-unit section[data-place]').first();
  await expect(first).toBeVisible({ timeout: 90_000 });
  expect(await doc(page)).toBe(before);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/storage-unit.png` });
  await first.locator('[data-do="try-storage"]').click();
  await expect(page.locator('#storage-unit-modal')).toHaveCount(0);
  expect(await types(page)).toContain('gunSafe');
  await page.evaluate(() => (window as any).__contain3r.editor.store.cancelTrial());
  expect(await doc(page)).toBe(before);
  // a second time, and kept
  await page.click('#btn-storage-unit');
  await page.click('#btn-storage-find');
  await expect(page.locator('#storage-unit section[data-place], #storage-none').first()).toBeVisible({ timeout: 90_000 });
  await page.selectOption('#storage-place', 'separate');
  await page.click('#btn-storage-find');
  await first.locator('[data-do="try-storage"]').click({ timeout: 90_000 });
  await page.evaluate(() => (window as any).__contain3r.editor.store.applyTrial('Storage'));
  expect(await types(page)).toContain('storageShelves');
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await doc(page)).toBe(before);
});

test('bigger showers are listed from a selected one', async ({ page }) => {
  test.setTimeout(240_000);
  await start(page);
  await page.evaluate(async () => {
    const ed = (window as any).__contain3r.editor;
    await ed.openSample('guest-house');
    const s = Object.values(ed.store.doc.entities).find((e: any) => e.type === 'shower') as any;
    ed.store.setSelection([s.id]);
  });
  await page.click('#btn-bigger-shower');
  const own = page.locator('#showers section[data-shower]').first();
  await expect(own).toBeVisible({ timeout: 90_000 });
  // the selected one first, with every larger size, each to be tried or with a reason
  await expect(own.locator('li')).toHaveCount(4);
  await expect(own.locator('li').first()).toContainText(`4'-0" × 3'-0"`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/showers.png` });
  const go = own.locator('[data-do="try-shower"]').first();
  await go.click();
  await expect(page.locator('#showers-modal')).toHaveCount(0);
  // of its two showers the other one is left as it was
  expect((await types(page)).filter((t) => t === 'shower')).toHaveLength(1);
});

test('the wizard builds a main suite, larger showers and a secure room', async ({ page }) => {
  test.setTimeout(240_000);
  await start(page);
  await page.click('#btn-wizard');
  await page.check('#wizard-suite');
  await expect(page.locator('#wizard-bathrooms')).toHaveValue('2');
  // the suite has its own bedroom and bathroom: nothing to choose for them
  await expect(page.locator('#wizard-bedroom-1')).toHaveCount(0);
  await expect(page.locator('#wizard-bathroom-1')).toHaveCount(0);
  await page.check('#wizard-big-showers');
  await page.click('#btn-wizard-unit');
  await page.selectOption('#wizard-unit-1-use', 'safe');
  await page.selectOption('#wizard-unit-1-place', 'separate');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/wizard-suite.png` });
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0, { timeout: 150_000 });
  const got = await types(page);
  expect(got).toEqual(expect.arrayContaining(['bedKing', 'showerLarge', 'gunSafe']));
  expect(got).not.toContain('shower');
});
