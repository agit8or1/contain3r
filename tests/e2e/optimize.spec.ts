/** Optimize Design: other plans beside the design, which changes only when one is applied (directive section 19). */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const R2 = JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8'));
/** the parts in the order of their ids: undo puts parts back at the end */
const sorted = (x: object) => JSON.stringify(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)));
const doc = async (page: Page) => sorted(await page.evaluate(() => (window as any).__contain3r.editor.store.doc.entities));

test('priorities, up to three plans side by side, kept or tried; the design stays until one is applied', async ({ page }) => {
  test.setTimeout(240_000);
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate((x) => (window as any).__contain3r.editor.openNewDesign(x, 'Opened'), R2);
  const before = await doc(page);
  await page.locator('#rtab-checks').click();
  await page.locator('#btn-optimize').click();
  await page.locator('#optimize-mode-best').check();
  await expect(page.locator('#optimize .optimize-weight')).toHaveCount(21);
  // nothing chosen: nothing to look for
  await page.locator('#optimize-on-balanced').uncheck();
  await expect(page.locator('#btn-optimize-go')).toBeDisabled();
  await page.locator('#optimize-on-cost').check();
  await page.locator('#optimize-on-structure').check();
  await page.locator('#optimize-cost').fill('5');
  // stopped on the way: nothing is changed
  await page.locator('#btn-optimize-go').click();
  await page.locator('#btn-optimize-stop').click();
  await expect(page.locator('#optimize-said')).toContainText('Stopped');
  await page.locator('#btn-optimize-go').click();
  await expect(page.locator('#optimize-table')).toBeVisible({ timeout: 180_000 });
  const plans = await page.locator('#optimize-table [data-try]').count();
  expect(plans).toBeGreaterThan(0);
  expect(plans).toBeLessThanOrEqual(3);
  for (const role of ['rooms', 'space', 'cost', 'structure', 'plumbing', 'circulation', 'hall', 'electrical', 'simple', 'steel-share', 'problems']) await expect(page.locator(`#optimize-table [data-role="${role}"] td`)).toHaveCount(plans + 1);
  await expect(page.locator('#optimize-table .wizard-sketch svg').first()).toBeVisible();
  await page.locator('#optimize-3d-inside').click();
  await expect(page.locator('#optimize-3d img')).toHaveCount(plans + 1, { timeout: 120_000 });
  if (process.env.SHOTS) await page.locator('#optimize-3d').scrollIntoViewIfNeeded();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/optimize.png` });
  expect(await doc(page)).toBe(before);
  await page.locator('[data-keep="0"]').click();
  await expect(page.locator('#optimize-said')).toContainText('is kept');
  expect(await doc(page)).toBe(before);
  // tried: on screen, and gone again when cancelled
  await page.locator('[data-try="0"]').click();
  await expect(page.locator('#optimize-modal')).toHaveCount(0);
  await expect.poll(() => doc(page)).not.toBe(before);
  await page.evaluate(() => (window as any).__contain3r.editor.store.cancelTrial());
  expect(await doc(page)).toBe(before);
  expect(await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.alternatives ?? {}).map((a: any) => a.name))).toHaveLength(1);
  // applied: the plan is the design now, and the design as it was is among the alternatives
  await page.locator('#btn-optimize').click();
  await page.locator('[data-try="0"]').click();
  await expect(page.locator('#optimize-modal')).toHaveCount(0);
  await page.evaluate(() => (window as any).__contain3r.editor.store.applyTrial());
  expect(await doc(page)).not.toBe(before);
  const kept = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.alternatives ?? {}).filter((a: any) => a.name.startsWith('Before Optimize')).map((a: any) => a.design.entities));
  expect(kept.map(sorted)).toEqual([before]);
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await doc(page)).toBe(before);
  // the result is still there when the dialog is opened again
  await page.locator('#btn-optimize').click();
  await expect(page.locator('#optimize-table')).toBeVisible();
  expect(bad).toEqual([]);
});

test('one plan for each goal: really different plans, each with what it is best at; the others are named', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('family-four-bedroom'));
  const before = await doc(page);
  await page.locator('#rtab-checks').click();
  await page.locator('#btn-optimize').click();
  await page.locator('#optimize-mode-each').check();
  await expect(page.locator('#optimize .optimize-weight')).toHaveCount(0);
  await page.locator('#btn-optimize-go').click();
  await expect(page.locator('#optimize-table')).toBeVisible({ timeout: 240_000 });
  const plans = await page.locator('#optimize-table [data-try]').count();
  expect(plans).toBeGreaterThan(1);
  // every goal is at one plan, or said to be served best by the design
  const goals = await page.locator('#optimize-table [data-goal]').evaluateAll((es) => es.map((e) => e.getAttribute('data-goal')));
  expect(new Set(goals).size).toBe(goals.length);
  const kept = (await page.locator('#optimize-goals-kept').count()) ? (await page.locator('#optimize-goals-kept').innerText()).split(':')[1]!.split(';').length : 0;
  expect(goals.length + kept).toBe(14);
  await expect(page.locator('#btn-optimize-more')).toBeEnabled();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/goals.png` });
  expect(await doc(page)).toBe(before);
});

test('one bedroom fewer: only new plans that have it, and what the project asks for follows when one is tried', async ({ page }) => {
  test.setTimeout(240_000);
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  const d = { ...R2, intent: { ...(R2.intent ?? {}), needs: { ...(R2.intent?.needs ?? {}), bedrooms: { want: 2, must: true } } } };
  await page.evaluate((x) => (window as any).__contain3r.editor.openNewDesign(x, 'Opened'), d);
  const before = await doc(page);
  const need = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.intent.needs.bedrooms.want);
  await page.locator('#rtab-checks').click();
  await page.locator('#btn-optimize').click();
  const rooms = () => page.locator('#optimize-table tr[data-role="rooms"] td').allTextContents();
  await page.locator('#optimize-mode-best').check();
  await page.locator('#optimize-rooms-bedrooms').selectOption('-1');
  await expect(page.locator('#optimize')).toContainText('nothing of your drawing is kept');
  await page.locator('#btn-optimize-go').click();
  await expect(page.locator('#optimize-table')).toBeVisible({ timeout: 180_000 });
  const [was, ...now] = (await rooms()).map((t) => parseInt(t, 10));
  expect(now.length).toBeGreaterThan(0);
  for (const n of now) expect(n).toBe(was! - 1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/optimize-rooms.png` });
  expect(await doc(page)).toBe(before);
  await page.locator('[data-try="0"]').click();
  await expect(page.locator('#optimize-modal')).toHaveCount(0);
  expect(await need()).toBe(was! - 1);
  await page.evaluate(() => (window as any).__contain3r.editor.store.cancelTrial());
  expect(await doc(page)).toBe(before);
  expect(await need()).toBe(2);
  expect(bad).toEqual([]);
});

test('up to five designs for chosen goals: different plans, why there are fewer, and every figure', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('family-four-bedroom'));
  const before = await doc(page);
  await page.locator('#rtab-checks').click();
  await page.locator('#btn-optimize').click();
  await expect(page.locator('#optimize-goals input:checked')).toHaveCount(5);
  await expect(page.locator('#optimize-goal-L')).toBeDisabled();
  await page.locator('#optimize-goal-K').uncheck();
  await page.locator('#optimize-goal-L').check();
  await page.locator('#btn-optimize-go').click();
  await expect(page.locator('#optimize-table')).toBeVisible({ timeout: 240_000 });
  const plans = await page.locator('#optimize-table [data-try]').count();
  expect(plans).toBeGreaterThan(1);
  expect(plans).toBeLessThanOrEqual(5);
  if (plans < 5) await expect(page.locator('#optimize-fewer')).toContainText(`${plans} of 5 plans`);
  await page.locator('#optimize-figures summary').click();
  await expect(page.locator('#optimize-figures')).toContainText('Gross floor, outside faces');
  await expect(page.locator('#optimize-figures')).toContainText('tasks have no time');
  await page.locator('#rank-again summary').click();
  await expect(page.locator('#rank-order li').first()).toBeVisible({ timeout: 60_000 });
  await page.locator('[data-weight=Cost]').selectOption('4');
  await expect(page.locator('#rank-order li').first()).toContainText('Cost: place 1, matters most');
  if (process.env.SHOTS) await page.locator('#optimize-modal').screenshot({ path: `${process.env.SHOTS}/five.png` });
  expect(await doc(page)).toBe(before);
});

test('how many containers: a plan for each number, and which one is recommended and why', async ({ page }) => {
  test.setTimeout(200_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('courtyard-six'));
  const before = await doc(page);
  await page.locator('#rtab-checks').click();
  await page.locator('#btn-optimize').click();
  await page.locator('#optimize-mode-counts').check();
  await expect(page.locator('#optimize .optimize-weight')).toHaveCount(0);
  await page.locator('#btn-optimize-go').click();
  await expect(page.locator('#optimize-advice')).toContainText(/ecommended/, { timeout: 150_000 });
  expect(await page.locator('#optimize-table [data-try]').count()).toBeGreaterThan(2);
  await expect(page.locator('#optimize-table [data-role="worse"]')).toContainText('No courtyard');
  if (process.env.SHOTS) await page.locator('#optimize-modal').screenshot({ path: `${process.env.SHOTS}/counts.png` });
  expect(await doc(page)).toBe(before);
});
