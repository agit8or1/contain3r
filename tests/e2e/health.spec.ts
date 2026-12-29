/** The design health in the Checks tab and the wizard, and the sheet size of the build plans (directive sections 12 and 15). */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { pdfText } from '../support/pdf';

/* eslint-disable @typescript-eslint/no-explicit-any */
const R2 = JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8'));
test.beforeEach(async ({ page }) => {
  const bad: string[] = [];
  (page as any)._bad = bad;
  page.on('pageerror', (e) => bad.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
});
test.afterEach(({ page }) => expect((page as any)._bad, 'no page errors').toEqual([]));
const open = (page: Page) => page.evaluate((x) => (window as any).__contain3r.editor.openNewDesign(x, 'Opened'), R2);

test('Checks tab: sixteen parts; one of them lists its own findings; corrections show before and after', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page);
  await page.locator('#rtab-checks').click();
  await page.locator('#btn-check').click();
  const tiles = page.locator('#design-health [data-health]');
  await expect(tiles).toHaveCount(16, { timeout: 30_000 });
  for (const id of ['structure', 'foundation', 'envelope', 'code', 'cost']) await expect(page.locator(`[data-health="${id}"]`)).not.toHaveAttribute('data-state', 'passed');
  const all = await page.locator('#design-check [data-finding]').count();
  await page.locator('[data-health="plumbing"] button').click();
  await expect(page.locator('#health-part')).toContainText('Plumbing');
  const some = await page.locator('#design-check [data-finding]').count();
  expect(some).toBeGreaterThan(0);
  expect(some).toBeLessThan(all);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/health.png` });
  await page.locator('#btn-correct-all').click();
  await expect(page.locator('#correct-difference tbody tr').first()).toBeVisible({ timeout: 60_000 });
  await page.locator('#btn-correct-cancel').click();
});

test('wizard: the health of a home before it is created, gone when an answer changes', async ({ page }) => {
  await page.click('#btn-wizard');
  await page.locator('#btn-wizard-health').click();
  await expect(page.locator('#wizard-health [data-health]')).toHaveCount(16, { timeout: 30_000 });
  await expect(page.locator('#wizard-health [data-state="failed"]')).toHaveCount(0);
  if (process.env.SHOTS) await page.locator('#wizard-health').screenshot({ path: `${process.env.SHOTS}/wizard-health.png` });
  await page.selectOption('#wizard-kitchen', 'large');
  await expect(page.locator('#wizard-health')).toHaveCount(0);
});

test('build plans on the chosen sheet, with the enlarged parts', async ({ page }) => {
  test.setTimeout(600_000);
  await open(page);
  await page.click('#btn-file-menu');
  await page.click('#menu-build-plans');
  await page.selectOption('#build-plans-paper', 'letter');
  const dl = page.waitForEvent('download');
  await page.click('#btn-build-plans');
  await page.click('#btn-precheck-export');
  const buf = readFileSync(await (await dl).path());
  const text = await pdfText(buf);
  expect(text).toContain('Enlarged floor plan, part 1 of');
  expect(text).toContain('Design health');
  expect(buf.toString('latin1')).not.toMatch(/\/MediaBox \[0 0 2448/);
});

test('wizard: what is known about the site goes into the home; the rest is listed as missing', async ({ page }) => {
  await page.click('#btn-wizard');
  await page.locator('#wizard-site summary').click();
  await page.fill('#wizard-site-soil', 'Fine sand');
  await page.fill('#wizard-site-windMph', '900');
  await expect(page.locator('#wizard-site .note')).toContainText('out of range');
  await page.fill('#wizard-site-windMph', '130');
  await page.selectOption('#wizard-site-sewer', 'Septic system');
  await page.click('#btn-wizard-create');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.conditions ?? null), { timeout: 30_000 }).toEqual({
    soil: { value: 'Fine sand', source: 'own' },
    windMph: { value: 130, source: 'own' },
    sewer: { value: 'Septic system', source: 'own' },
  });
});

test('alternatives: a version that keeps more steel is kept beside the design, which stays as it is', async ({ page }) => {
  test.setTimeout(100_000);
  await open(page);
  const before = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.entities));
  await page.locator('#rtab-qty').click();
  await page.locator('#btn-alternative-steel').click();
  await expect(page.locator('#alternative-steel')).toContainText('Kept as an alternative', { timeout: 80_000 });
  await expect(page.locator('#alternatives-table [data-role="steel"] td')).toHaveCount(2);
  await expect(page.locator('#alternatives-table [data-role="steel"]')).toContainText('%');
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.entities))).toBe(before);
});

test('checks: one correction of the history is taken back; the rest of the design stays', async ({ page }) => {
  test.setTimeout(100_000);
  await open(page);
  await page.locator('#rtab-checks').click();
  await page.locator('#btn-check').click();
  await page.locator('#btn-correct-all').click();
  await page.locator('#btn-correct-apply').click({ timeout: 60_000 });
  const count = () => page.evaluate(() => ((window as any).__contain3r.editor.store.doc.corrections ?? []).length as number);
  await expect.poll(count, { timeout: 30_000 }).toBeGreaterThan(1);
  const before = await count();
  await page.locator('#check-history summary').click();
  await page.locator('#check-history [data-take-back]').first().click();
  await expect(page.locator('#correct-said')).toContainText('Taken back', { timeout: 30_000 });
  expect(await count()).toBe(before - 1);
});

test('checks and corrections run beside the page: it goes on drawing, and Stop ends them with nothing changed', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page);
  await page.locator('#rtab-checks').click();
  const doc = () => page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));
  const before = await doc();
  // the longest time without a frame while the check runs
  await page.evaluate(() => {
    const w = window as any;
    w._gap = 0;
    let last = performance.now();
    const tick = (t: number) => {
      w._gap = Math.max(w._gap, t - last);
      last = t;
      w._raf = requestAnimationFrame(tick);
    };
    w._raf = requestAnimationFrame(tick);
  });
  await page.locator('#btn-check').click();
  await expect(page.locator('#design-health [data-health]')).toHaveCount(16, { timeout: 40_000 });
  expect(page.workers().length).toBe(1);
  await page.locator('#btn-correct-all').click();
  await expect(page.locator('#correct-busy')).toContainText('Correcting', { timeout: 40_000 });
  await page.locator('#correct-busy button').click();
  await expect(page.locator('#correct-said')).toContainText('Stopped. Nothing was changed.', { timeout: 5_000 });
  await expect.poll(() => page.workers().length).toBe(0);
  expect(await doc()).toBe(before);
  // 67 ms when it was measured; a check on the page itself takes a second or more
  expect(await page.evaluate(() => (window as any)._gap)).toBeLessThan(800);
  // and it can be started again
  await page.locator('#btn-check').click();
  await expect(page.locator('#correct-busy')).toHaveCount(0, { timeout: 40_000 });
  await expect(page.locator('#check-filters')).toBeVisible();
});

test('wizard: electric or gas is chosen there, and the home, its circuits and its checks follow', async ({ page }) => {
  test.setTimeout(60_000);
  await page.locator('#btn-wizard').click();
  await page.selectOption('#wizard-energy-water', 'gas');
  await page.selectOption('#wizard-energy-range', 'electric');
  await page.click('#btn-wizard-create');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.energy ?? null), { timeout: 30_000 }).toEqual({ water: 'gas', range: 'electric' });
  const types = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).map((e: any) => e.type));
  expect(types).toContain('outletRange');
});
