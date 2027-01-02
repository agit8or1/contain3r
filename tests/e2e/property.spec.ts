/** The lot: drawn by clicks or read from a survey, its limits, and where the home fits (cost directive, section 37). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('a lot is drawn, then read from a survey; setbacks, a tree, a place that fits, undo', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.click('#rtab-qty');
  await page.click('#btn-property');
  const lot = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.property);
  const plan = page.locator('#property-plan');
  // clicks, in a field of 200 ft
  await page.click('#property-draw');
  const box = (await plan.boundingBox())!;
  for (const [x, y] of [[0.2, 0.8], [0.8, 0.8], [0.8, 0.2], [0.2, 0.2]] as const) await plan.click({ position: { x: box.width * x, y: box.height * y } });
  await page.click('#property-close');
  expect((await lot()).corners).toHaveLength(4);
  await expect(page.locator('#property-result')).toContainText('a setback is missing');
  // the survey takes its place
  await page.locator('#property summary', { hasText: 'Paste corners' }).click();
  await page.fill('#property-text', '0,0\n200,0\nnot a corner 5');
  await page.click('#property-read');
  await expect(page.locator('#property [role=alert]')).toContainText('Line 3 could not be read');
  await page.fill('#property-text', `N 90°00'00" E 200\nN 0°00'00" E 120\nN 90°00'00" W 200\nS 0°00'00" W 120`);
  await page.click('#property-read');
  await expect(page.locator('#property-sides')).toContainText('200 ft');
  await page.getByLabel('Setback side').fill('10');
  await page.getByLabel('Setback side').blur();
  await expect(page.locator('#property-result')).toContainText('No limit that was entered is broken');
  // the home set down over the line, then put back where it fits
  await page.selectOption('#property-tool', 'home');
  const b2 = (await plan.boundingBox())!;
  await plan.click({ position: { x: b2.width * 0.1, y: b2.height * 0.5 } });
  await expect(page.locator('#property-result')).toContainText('outside the lot');
  await page.click('#property-places');
  await page.locator('#property-fits button', { hasText: 'Move it there' }).click();
  await expect(page.locator('#property-result')).toContainText('No limit that was entered is broken');
  await page.selectOption('#property-tool', 'tree');
  await plan.click({ position: { x: b2.width * 0.85, y: b2.height * 0.35 } });
  await page.getByLabel('Tree to keep: keep free').fill('12');
  await page.getByLabel('Tree to keep: keep free').blur();
  expect((await lot()).things[0]).toMatchObject({ kind: 'tree', source: 'own' });
  expect((await lot()).things[0].awayMm).toBeCloseTo(12 * 304.8, 3);
  if (process.env.LOT_SHOT) await page.locator('#property-modal').screenshot({ path: process.env.LOT_SHOT });
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect((await lot()).things[0].awayMm).toBeUndefined();
});

test('two visits of the crane as offered take the place of the assumed one', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'allowances' }));
  await page.getByLabel('Visits of the crane').fill('2');
  await page.getByLabel('Visits of the crane').blur();
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.costing?.placing)).toEqual({ visits: 2 });
  await page.getByLabel('Setting the containers').selectOption('tilt');
  await expect(page.getByRole('row', { name: /^Crane No price slid off a tilt-bed truck/ })).toBeVisible();
});
