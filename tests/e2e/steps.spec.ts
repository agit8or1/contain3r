/** The steps from idea to build plans, a budget as a limit, and copies kept before big changes (directive R2, phases 30, 32, 35). */
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const start = async (page: Page, sample?: string) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  if (sample) await page.evaluate((id) => (window as any).__contain3r.editor.openSample(id), sample);
};
const open = async (page: Page) => {
  await page.locator('#btn-file-menu').click();
  await page.locator('#menu-steps').click();
  await expect(page.locator('#steps')).toBeVisible();
};
const state = (page: Page, id: string) => page.locator(`#steps [data-step="${id}"]`);

test('the steps say where the design stands and lead to each part', async ({ page }) => {
  test.setTimeout(180_000);
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(e.message));
  await start(page, 'one-bedroom');
  await open(page);
  await expect(page.locator('#steps li')).toHaveCount(12);
  await expect(state(page, 'create')).toHaveAttribute('data-state', 'done');
  await expect(state(page, 'check')).toHaveAttribute('data-state', 'next');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/steps.png` });
  // explained for another reader, and remembered
  const why = state(page, 'check').locator('[data-role="why"]');
  const owner = await why.innerText();
  await page.locator('#steps-reader').selectOption('contractor');
  await expect(why).not.toHaveText(owner);
  // the check, from here, and back
  await state(page, 'check').getByRole('button').click();
  await expect(page.locator('#rtab-checks')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#check-place')).toBeVisible({ timeout: 90_000 });
  await open(page);
  await expect(page.locator('#steps-reader')).toHaveValue('contractor');
  await expect(state(page, 'check')).toHaveAttribute('data-state', 'done');
  await expect(state(page, 'review')).not.toHaveAttribute('data-state', 'wait');
  // to a section of another tab
  await state(page, 'selections').getByRole('button').click();
  await expect(page.locator('#rtab-qty')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#insulation')).toBeInViewport();
  // a change asks for the check again
  await page.evaluate(() => {
    const { store } = (window as any).__contain3r.editor;
    const f: any = Object.values(store.doc.entities).find((e: any) => e.kind === 'furniture');
    store.execute({ label: 'Move', recipe: (d: any) => void (d.entities[f.id].cx += 10) });
  });
  await open(page);
  await expect(state(page, 'check')).toHaveAttribute('data-state', 'again');
  expect(bad).toEqual([]);
});

test('on a phone the steps fit the width', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await start(page, 'one-bedroom');
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'steps' }));
  await expect(page.locator('#steps li')).toHaveCount(12);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/steps-phone.png` });
  expect(await page.evaluate(() => [...document.querySelectorAll('#steps, #steps li, #steps button')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length)).toBe(0);
});

test('moving a container keeps the design as it was among the alternatives, in the same undo step', async ({ page }) => {
  await start(page, 'courtyard-six');
  const names = () => page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.alternatives ?? {}).map((a: any) => a.name.split(',')[0]));
  await page.evaluate(() => {
    const { store } = (window as any).__contain3r.editor;
    store.setSelection([Object.values(store.doc.entities).find((e: any) => e.kind === 'container' && e.levelId === store.activeLevelId)!].map((e: any) => e.id));
  });
  expect(await names()).toEqual([]);
  await page.locator('#btn-help').focus();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press('ArrowRight');
  await expect.poll(names).toEqual(['Before the containers were moved']);
  await page.keyboard.press('ArrowRight');
  expect(await names()).toHaveLength(1);
  await page.locator('#rtab-qty').click();
  await expect(page.locator('#alternatives-list')).toContainText('Before the containers were moved');
});

test('a classic design is converted, and the file as it was stays with the project', async ({ page }) => {
  await start(page);
  await page.locator('#file-open').setInputFiles(resolve(process.cwd(), 'tests/fixtures/legacy/demo-v2.json'));
  await expect(page.locator('#notice-modal')).toBeVisible();
  const kept = await page.evaluate(async () => {
    const { editor } = (window as any).__contain3r;
    return editor.repo.getSetting(`before-repairs:${editor.store.doc.id}`);
  });
  expect(JSON.parse(kept)).toHaveProperty('floors');
});

test('Optimize Design takes the budget as a limit', async ({ page }) => {
  test.setTimeout(240_000);
  await start(page, 'one-bedroom');
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'optimize' }));
  await expect(page.locator('#optimize-within')).toBeDisabled();
  await page.locator('#optimize-mode-best').check();
  await page.locator('#optimize-budget').fill('60,000');
  await page.locator('#optimize-budget').blur();
  await expect(page.locator('#optimize-within')).toBeChecked();
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.doc.budget)).toEqual({ totalCents: 6_000_000 });
  await page.locator('#btn-optimize-go').click();
  await expect(page.locator('#optimize-table, #optimize-none').first()).toBeVisible({ timeout: 200_000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/optimize-budget.png` });
  const row = page.locator('#optimize-table [data-role="budget"] td');
  if (await row.count()) for (const t of await row.allInnerTexts()) expect(t).toMatch(/^\$[\d,]+ (over|under)$/);
  else await expect(page.locator('#optimize-left-out')).toContainText('your budget');
});
