/**
 * Construction checklist and contractor documents in the browser (construction estimating
 * directive §17 and §18): tasks from the design, ticks kept with it, and the downloads.
 */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
/* eslint-disable @typescript-eslint/no-explicit-any */

const open = async (page: Page) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.editor);
  await page.click('#btn-wizard');
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0);
  await page.click('#rtab-qty');
};

test('checklist: tasks from the design, open points, a tick that is undone, a note, and what waits', async ({ page }) => {
  await open(page);
  const sec = page.locator('#construction-checklist');
  await expect(sec.locator('[data-role="summary"]')).toContainText('0 of ');
  const eng = sec.locator('[data-task="structural-engineering"]');
  await expect(eng).toHaveAttribute('data-status', 'blocked');
  await eng.locator('.linklike').click();
  await expect(eng.locator('[data-role="waiting"]')).toContainText('Inspect the containers');
  await expect(eng.locator('[data-role="issues"] li').first()).toBeVisible();
  // ticking it while points are open does not count as finished
  await eng.locator('input[type="checkbox"]').check();
  await expect(eng).toHaveAttribute('data-status', 'attention');
  await expect(sec.locator('[data-role="summary"]')).toContainText('0 of ');

  const insp = sec.locator('[data-task="container-inspection"]');
  await insp.locator('input[type="checkbox"]').check();
  await expect(insp).toHaveAttribute('data-status', 'done');
  await expect(sec.locator('[data-task="coating-assessment"]')).toHaveAttribute('data-status', 'ready');
  await page.click('#btn-undo');
  await expect(insp).toHaveAttribute('data-status', 'ready');
  await insp.locator('.linklike').click();
  await insp.locator('[data-role="note"]').fill('Yard visit on Friday');
  await insp.locator('[data-role="note"]').blur();
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.doc.checklist['container-inspection'])).toEqual({ note: 'Yard visit on Friday' });
});

test('contractor documents: schedules priced and unpriced in every format, and a quote request', async ({ page }) => {
  await open(page);
  const get = async (id: string) => {
    const [d] = await Promise.all([page.waitForEvent('download'), page.click(id)]);
    return { name: d.suggestedFilename(), bytes: readFileSync((await d.path())!) };
  };
  await page.selectOption('#report-kind', 'construction');
  const word = await get('#btn-report-docx');
  const xml = strFromU8(unzipSync(new Uint8Array(word.bytes))['word/document.xml']!);
  for (const h of ['Structural modifications', 'Ready for fabrication', 'Cost breakdown', 'Outstanding engineering', 'Construction checklist']) expect(xml).toContain(h);
  expect((await get('#btn-report-pdf')).bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(Object.keys(unzipSync(new Uint8Array((await get('#btn-report-xlsx')).bytes)))).toContain('xl/workbook.xml');

  await page.uncheck('#report-prices');
  await expect(page.locator('#report-cpart-costs')).toBeDisabled();
  const csv = await get('#btn-report-csv');
  expect(csv.name).toContain('unpriced');
  expect(csv.bytes.toString()).toContain('Construction checklist');
  expect(csv.bytes.toString()).not.toMatch(/\$|No price/);

  await page.selectOption('#report-kind', 'quote');
  await page.selectOption('#report-trade', 'steel');
  const quote = await get('#btn-report-csv');
  expect(quote.name).toContain('quote-request-steel');
  expect(quote.bytes.toString()).toContain('Your notes');
  expect(quote.bytes.toString()).not.toContain('$');
});

test('design comparison: nothing to compare until a version is kept, then both plans with their differences', async ({ page }) => {
  await open(page);
  await page.selectOption('#report-kind', 'comparison');
  await expect(page.locator('#btn-report-pdf')).toBeDisabled();
  await page.click('#btn-trial-start');
  await page.evaluate(() => {
    const s = (window as any).__contain3r.editor.store;
    const o = Object.values(s.doc.entities).find((e: any) => e.kind === 'opening' && s.doc.entities[e.hostId]?.kind === 'container') as any;
    s.execute({ label: 'less', recipe: (d: any) => void delete d.entities[o.id] });
  });
  page.once('dialog', (x) => void x.accept('One opening less'));
  await page.click('#btn-trial-keep');
  await expect(page.locator('#report-versions')).toContainText('One opening less');
  const get = async (id: string) => {
    const [d] = await Promise.all([page.waitForEvent('download'), page.click(id)]);
    return { name: d.suggestedFilename(), bytes: readFileSync((await d.path())!) };
  };
  const csv = await get('#btn-report-csv');
  expect(csv.name).toContain('design-comparison');
  expect(csv.bytes.toString()).toMatch(/Container walls cut away.*\(−/);
  expect(csv.bytes.toString()).toContain('Time to build,not known');
  expect((await get('#btn-report-pdf')).bytes.subarray(0, 5).toString()).toBe('%PDF-');
  await page.locator('#report-versions input').uncheck();
  await expect(page.locator('#btn-report-pdf')).toBeDisabled();
});

test('engineered foundation: out of date after a change, and current once it is confirmed', async ({ page }) => {
  await open(page);
  const state = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.foundation?.engineered ?? null);
  if (!(await page.evaluate(() => !!(window as any).__contain3r.editor.store.doc.foundation))) await page.click('#btn-foundation-start');
  await page.locator('#fd-engineered input[type="checkbox"]').check();
  expect((await state()).fingerprint).toBeTruthy();
  await expect(page.locator('#fd-record')).toHaveCount(0);
  await page.evaluate(() => {
    const s = (window as any).__contain3r.editor.store;
    const c = Object.values(s.doc.entities).find((e: any) => e.kind === 'container') as any;
    s.execute({ label: 'move', recipe: (d: any) => void (d.entities[c.id].cy += 3000) });
  });
  await expect(page.locator('#fd-record')).toContainText('has changed since');
  await page.click('#btn-fd-record');
  await expect(page.locator('#fd-record')).toHaveCount(0);
});

test('calculations of the trades: recorded, out of date after a change, confirmed again', async ({ page }) => {
  await open(page);
  const row = page.locator('#trade-records [data-record="hvac"]');
  await row.locator('input[type="checkbox"]').check();
  await row.locator('input:not([type="checkbox"])').fill('Manual J, no. 12');
  await row.locator('input:not([type="checkbox"])').blur();
  const own = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.tradeRecords.hvac);
  await expect.poll(async () => (await own()).reference).toBe('Manual J, no. 12');
  await expect(row.locator('[data-role="record-note"]')).toHaveCount(0);
  await page.evaluate(() => {
    const s = (window as any).__contain3r.editor.store;
    const c = Object.values(s.doc.entities).find((e: any) => e.kind === 'container') as any;
    s.execute({ label: 'move', recipe: (d: any) => void (d.entities[c.id].cy += 3000) });
  });
  await expect(row.locator('[data-role="record-note"]')).toContainText('has changed since');
  await row.locator('[data-role="record-note"] button').click();
  await expect(row.locator('[data-role="record-note"]')).toHaveCount(0);
});
