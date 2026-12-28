/** Redesign this area, from the Checks tab (directive 2026-12-27, phase 25). */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const R2 = JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8'));
test('the bathroom of what is selected gets other layouts; one is applied, and undone', async ({ page }) => {
  test.setTimeout(150_000);
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate((x) => (window as any).__contain3r.editor.openNewDesign(x, 'Opened'), R2);
  const at = () => page.evaluate(() => JSON.stringify((Object.values((window as any).__contain3r.editor.store.doc.entities) as any[]).filter((e) => e.kind === 'furniture').map((e) => [e.id, e.cx, e.cy, e.rot])));
  const before = await at();
  await page.evaluate(() => {
    const s = (window as any).__contain3r.editor.store;
    s.setSelection([(Object.values(s.doc.entities) as any[]).find((e) => e.type === 'toilet').id]);
  });
  await page.locator('#act-redesign').click();
  await expect(page.locator('#redesign-which option:checked')).toHaveText('Selected: Bathroom');
  await page.locator('#btn-redesign').click();
  await expect(page.locator('#correct-trial')).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('#correct-trial h3')).toContainText('Bathroom');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/redesign.png` });
  await expect(page.locator('#correct-trial [data-role=floor]')).toContainText('no change');
  const first = await at();
  expect(first).not.toBe(before);
  await page.locator('#btn-correct-next').click();
  await expect.poll(at, { timeout: 30_000 }).not.toBe(first);
  await page.locator('#btn-correct-apply').click();
  await expect(page.locator('#correct-said')).toContainText('Applied and checked again', { timeout: 60_000 });
  expect(await at()).not.toBe(before);
  await page.locator('#btn-correct-undo').click();
  await expect.poll(at).toBe(before);
  expect(bad).toEqual([]);
});

test('build plans that no longer show the design are called out of date', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#start-sample-garden-studio');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(/^Garden studio/);
  const open = async () => {
    await page.click('#btn-file-menu');
    await page.click('#menu-build-plans');
    await expect(page.locator('#btn-build-plans')).toBeVisible();
  };
  await open();
  await expect(page.locator('#last-plans')).toHaveCount(0);
  await page.click('#btn-build-plans');
  const got = page.waitForEvent('download', { timeout: 240_000 });
  await page.click('#btn-precheck-export');
  await got;
  await expect(page.locator('#last-plans')).toHaveAttribute('data-current', 'true', { timeout: 30_000 });
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.setUi({ modal: null });
    const e = (Object.values(ed.store.doc.entities) as any[]).find((q) => q.kind === 'furniture');
    ed.store.setSelection([e.id]);
  });
  await page.locator('#act-delete').click();
  await page.locator('#rtab-checks').click();
  await expect(page.locator('#plans-outdated')).toContainText('out of date');
  await expect(page.locator('#save-state')).toHaveText('All changes saved');
  await page.reload();
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await open();
  await expect(page.locator('#last-plans')).toHaveAttribute('data-current', 'false');
});
