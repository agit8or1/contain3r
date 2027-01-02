/** Drawings made only when ticked, and a new layout for the whole home, as a person asks for them. */
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { readPdf } from '../../packages/reports/src/pdf-read';

/* eslint-disable @typescript-eslint/no-explicit-any */
async function sample(page: Page, id: string) {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate((x) => (window as any).__contain3r.editor.openSample(x), id);
  await expect.poll(() => page.evaluate(() => Object.keys((window as any).__contain3r.editor.store.doc.entities).length), { timeout: 60_000 }).toBeGreaterThan(5);
}

test('ceiling plans and dimensioned plans are in the PDF when ticked, and the look at the PDF finds nothing wrong', async ({ page }) => {
  test.setTimeout(400_000);
  await sample(page, 'garden-studio');
  await page.click('#btn-file-menu');
  await page.click('#menu-build-plans');
  for (const id of ['ceilings', 'dimensions']) await expect(page.locator(`#build-plans-${id}`)).not.toBeChecked();
  await expect(page.locator('#build-plans-profile')).toHaveValue('full');
  // the plans, and what is asked for besides them
  await page.selectOption('#build-plans-profile', 'owner');
  for (const id of ['ceilings', 'dimensions', 'wetrooms']) await page.check(`#build-plans-${id}`);
  await expect(page.locator('#build-plans-profile')).toHaveValue('custom');
  await page.locator('#build-plans-parts').scrollIntoViewIfNeeded();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/extra-plans.png` });
  await page.click('#btn-build-plans');
  const got = page.waitForEvent('download', { timeout: 300_000 });
  await page.click('#btn-precheck-export');
  const bytes = readFileSync((await (await got).path())!);
  if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/extra-plans.pdf`, bytes);
  const words = (await readPdf(new Uint8Array(bytes))).pages.flatMap((p) => p.words.map((w) => w.text));
  for (const no of ['A-101', 'AD-101', 'RC-101', 'A-701']) expect(words, no).toContain(no);
  await expect(page.locator('#pdf-look')).toHaveAttribute('data-wrong', '0', { timeout: 60_000 });
});

test('all rooms of a home on two floors are arranged again at once, and undone', async ({ page }) => {
  test.setTimeout(400_000);
  await sample(page, 'townhouse');
  const at = () => page.evaluate(() => JSON.stringify((Object.values((window as any).__contain3r.editor.store.doc.entities) as any[]).filter((e) => e.kind === 'furniture').map((e) => [e.id, e.cx, e.cy, e.rot])));
  const before = await at();
  await page.click('#rtab-checks');
  await page.selectOption('#redesign-which', 'home');
  await page.click('#btn-redesign');
  await expect(page.locator('#correct-trial')).toBeVisible({ timeout: 300_000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/redesign-home.png` });
  await page.locator('#btn-correct-apply').click();
  await expect(page.locator('#correct-said')).toContainText('Applied and checked again', { timeout: 90_000 });
  expect(await at()).not.toBe(before);
  await page.locator('#btn-correct-undo').click();
  await expect.poll(at).toBe(before);
});

test('a room is made larger with a container, seen first and undone', async ({ page }) => {
  test.setTimeout(300_000);
  await sample(page, 'townhouse');
  const boxes = () => page.evaluate(() => (Object.values((window as any).__contain3r.editor.store.doc.entities) as any[]).filter((e) => e.kind === 'container').length);
  await page.click('#rtab-checks');
  await page.selectOption('#redesign-which', { label: 'Great room' });
  await page.click('#btn-redesign-grow');
  await expect(page.locator('#correct-trial')).toContainText('Another container', { timeout: 200_000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/redesign-grow.png` });
  await page.locator('#btn-correct-apply').click();
  await expect.poll(boxes, { timeout: 60_000 }).toBe(3);
  await expect(page.locator('#correct-said')).toContainText('Applied and checked again', { timeout: 90_000 });
  await page.locator('#btn-correct-undo').click();
  await expect.poll(boxes).toBe(2);
});
