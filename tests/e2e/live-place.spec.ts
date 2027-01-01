/** Guidance while placing and dragging (directive 2026-12-27, phase 22). */
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const start = async (page: Page) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#start-sample-garden-studio');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(/^Garden studio/);
  await page.evaluate(() => (window as any).__contain3r.plan.fit());
};
const furniture = (page: Page) => page.evaluate(() => (Object.values((window as any).__contain3r.editor.store.doc.entities) as any[]).filter((e) => e.kind === 'furniture').map((e) => ({ id: e.id, type: e.type, cx: e.cx, cy: e.cy })));
const screen = (page: Page, id: string) => page.evaluate((q) => (window as any).__contain3r.plan.screenOf(q), id);
const idOf = async (page: Page, type: string | RegExp) => (await furniture(page)).find((f) => (typeof type === 'string' ? f.type === type : type.test(f.type)))!.id;
const arm = (page: Page, type: string) =>
  page.evaluate((t) => {
    const ed = (window as any).__contain3r.editor;
    ed.setTool({ kind: 'place', viaDrag: false, template: { id: `new-${Math.random()}`, kind: 'furniture', type: t, levelId: ed.store.activeLevelId, cx: 0, cy: 0, rot: 0 } });
  }, type);
const set = (page: Page, s: Record<string, boolean>) => page.evaluate((q) => (window as any).__contain3r.editor.setSettings(q), s);

test('says in colour and words whether an item fits, and where it would', async ({ page }) => {
  await start(page);
  const state = page.locator('#place-state');
  await arm(page, 'toilet');
  const bed = await screen(page, await idOf(page, /^bed/));
  // a hand moves more than once: on a busy machine the first move can come before the tool is in the hand
  await expect(async () => {
    await page.mouse.move(bed.x + 3, bed.y);
    await page.mouse.move(bed.x, bed.y);
    await expect(state).toHaveAttribute('data-state', 'conflict', { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(state).toContainText('✕ Does not fit: ');
  if (process.env.SHOTS) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${process.env.SHOTS}/live-place.png` });
  }
  await page.mouse.move(bed.x, 200);
  await expect(state).toHaveAttribute('data-state', 'concern');
  await expect(state).toContainText('Outside the home');
  await page.keyboard.press('Escape');
  await expect(state).toHaveText('');
  // switched off: nothing is said
  await set(page, { liveCheck: false });
  await arm(page, 'toilet');
  await page.mouse.move(bed.x + 3, bed.y);
  await expect(state).toHaveText('');
});

test('keeps an item from a place where it does not fit; Alt puts it there anyway and the finding stays', async ({ page }) => {
  await start(page);
  await set(page, { keepValid: true, snapObjects: false });
  const bed = await screen(page, await idOf(page, /^bed/));
  const n = (await furniture(page)).length;
  await arm(page, 'toilet');
  await page.mouse.move(bed.x, bed.y);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByText(/Not put here: .*Hold Alt/)).toBeVisible();
  expect((await furniture(page)).length).toBe(n);
  await page.keyboard.down('Alt');
  await page.mouse.down();
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect.poll(async () => (await furniture(page)).length).toBe(n + 1);
  await page.locator('#rtab-checks').click();
  await page.locator('#btn-check').click();
  await expect(page.locator('#design-check [data-rule="items.through"]').first()).toBeVisible({ timeout: 60_000 });
});

test('a drag into another item is taken back, or ends at the nearest place that fits', async ({ page }) => {
  await start(page);
  await set(page, { keepValid: true });
  const toilet = await idOf(page, 'toilet');
  const at = async () => (await furniture(page)).find((f) => f.id === toilet)!;
  const before = await at();
  const drag = async () => {
    const [from, to] = [await screen(page, toilet), await screen(page, await idOf(page, /^(vanity|shower)/))];
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await expect(page.locator('#place-state')).toHaveAttribute('data-state', 'conflict');
    await page.mouse.up();
  };
  await drag();
  expect(await at()).toEqual(before);
  await set(page, { keepValid: false });
  await drag();
  expect(await at()).not.toEqual(before);
  await page.keyboard.press('Control+z');
  await expect.poll(at).toEqual(before);
});

test('shows the nearest place that fits in blue, and puts it there when asked to', async ({ page }) => {
  await start(page);
  const state = page.locator('#place-state');
  // a home so small that there is none
  await arm(page, 'trashBins');
  const bed = await screen(page, await idOf(page, /^bed/));
  await page.mouse.move(bed.x, bed.y);
  await expect(state).toContainText('No place nearby where it fits');
  await page.keyboard.press('Escape');
  await page.click('#btn-samples');
  await page.click('#sample-two-bedroom');
  await expect(page.locator('#samples-modal')).toHaveCount(0);
  await expect.poll(async () => (await furniture(page)).length).toBeGreaterThan(10);
  await page.evaluate(() => (window as any).__contain3r.plan.fit());
  await arm(page, 'desk');
  const table = await screen(page, await idOf(page, /^diningTable/));
  await page.mouse.move(table.x, table.y);
  await expect(state).toContainText('Blue: the nearest place where it fits');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/live-place-blue.png` });
  await set(page, { snapValid: true });
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByText('Put at the nearest place where it fits')).toBeVisible();
  const desk = await idOf(page, 'desk');
  const at = await screen(page, desk);
  expect(Math.hypot(at.x - table.x, at.y - table.y)).toBeGreaterThan(5);
});
