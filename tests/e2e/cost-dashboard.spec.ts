/**
 * Cost dashboard, live change preview and alternatives in the browser (construction estimating
 * milestone 9). Offline. Every rate is a SYNTHETIC test figure; the totals are worked by hand in
 * packages/engine/test/estimate.test.ts: the §19 passage, $11,262.24.
 */
import { expect, test, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

const URL = '/apps/web/dist/index.html';

async function open(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    const FT = 304.8;
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({
      label: 'test passage',
      recipe: (d: any) => {
        const L = d.levels[0].id;
        const R = (id: string, r: any) => ({ id, diy: false, include: true, priceClass: 'estimate', ...r });
        d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0, label: 'North' };
        d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0, label: 'South' };
        d.entities.j = { id: 'j', kind: 'join', levelId: L, a: 'a', b: 'b', status: 'preliminary-engineering', removal: { offsetMm: 6096 - 6 * FT, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT } };
        d.takeoff = { slots: { 'cut.method': 'cut.plasma' }, overrides: { 'cut.plasma': { cut_lfph: 10, tipLife_lf: 40, grind_lfph: 20, discLife_lf: 50, panelWeight_psf: 2, crewSize: 2, handling_hr: 0.5 } } };
        d.rates = {
          c: R('c', { category: 'container', unit: 'ea', items: ['container.40hc'], rateCents: 400_000, priceClass: 'quote' }),
          l: R('l', { category: 'labour', unit: 'hr', hourBasis: 'labour-hour', items: ['labor.steel-cutting', 'labor.edge-grinding', 'labor.panel-handling'], rateCents: 6_000 }),
          e: R('e', { category: 'equipment', unit: 'hr', items: ['equipment.plasma-cutter'], rateCents: 2_500 }),
          s: R('s', { category: 'disposal', unit: 'lb', items: ['disposal.steel-scrap'], rateCents: 10 }),
          m: R('m', { category: 'mobilization', unit: 'lump', rateCents: 50_000, priceClass: 'allowance' }),
          t: R('t', { category: 'contingency', unit: 'percent', percentBp: 1_000, percentOf: 'costs' }),
        };
      },
    });
  });
  await page.click('#rtab-qty');
  await expect(page.locator('#cost-dashboard [data-role="total"]').first()).toHaveText('$11,262.24');
}
/** a third container, through the same store the tools use: + $4,000 and 10 % contingency */
const addBox = (page: Page, id: string, cy: number) =>
  page.evaluate(
    ([id, cy]) => {
      (window as any).__contain3r.editor.store.execute({ label: 'Add', recipe: (d: any) => void (d.entities[id as string] = { id, kind: 'container', levelId: d.levels[0].id, spec: '40hc', cx: 0, cy, rot: 0 }) });
    },
    [id, cy] as const,
  );
const count = (page: Page) => page.evaluate(() => Object.keys((window as any).__contain3r.editor.store.doc.entities).length);

test('dashboard: categories, price certainty, breakdowns, missing information, last change, budget, revisions', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  const d = page.locator('#cost-dashboard');
  await expect(d.locator('.chip.partial').first()).toContainText('incomplete');
  await expect(d.locator('[data-role="known"]')).toHaveText('$8,000.00');
  await expect(d.locator('[data-role="allowances"]')).toHaveText('$3,262.24');
  await expect(d.locator('tr[data-category="insulation"] [data-role="cost"]')).toHaveText('not priced'); // never $0
  await expect(d.locator('tr[data-category="cutting"] [data-role="cost"]')).toHaveText('$1,738.40');
  await d.locator('tr[data-category="cutting"] button').click();
  const line = d.locator('[data-line="item:labor.steel-cutting"]');
  await line.locator('summary').click();
  await expect(line).toContainText('× $60.00/labour-hour');
  await expect(d.locator('#cost-breakdown tr[data-key="a"]')).toContainText('$4,869.20');
  await page.selectOption('#cost-by', 'byOpening');
  await expect(d.locator('#cost-breakdown tr[data-key="j"]')).toContainText('$1,738.40');
  await expect(d.locator('#cost-missing [data-code="unpriced"]')).toContainText('without a price');

  await addBox(page, 'x', 20_000);
  await expect(d.locator('[data-role="total"]').first()).toHaveText('$15,662.24');
  await expect(d.locator('#last-change > summary [data-role="delta"]')).toHaveText('+$4,400.00');

  await d.locator('#budget-total').fill('15,000');
  await d.locator('#budget-total').blur();
  await expect(d.locator('[data-role="budget"]')).toHaveText('$662.24 over so far');
  await d.locator('#revision-label').fill('Three boxes');
  await d.locator('#btn-revision-save').click();
  await page.click('#btn-undo'); // the revision
  await page.click('#btn-undo'); // the budget
  await expect(d.locator('#cost-revisions')).toContainText('None saved');
  await page.click('#btn-redo');
  await page.click('#btn-redo');
  await expect(d.locator('#cost-revisions li').first()).toContainText('Three boxes: $15,662.24');
  expect(errors).toEqual([]);
});

test('try changes: the cost follows, cancel leaves the design, apply is one undo step, nothing tried is saved before', async ({ page }) => {
  await open(page);
  await page.click('#btn-trial-start');
  const bar = page.locator('#cost-strip');
  await expect(bar).toContainText('Trying changes');
  await addBox(page, 'x', 20_000);
  await addBox(page, 'y', 30_000);
  await expect(bar.locator('[data-role="before"]')).toHaveText('$11,262.24');
  await expect(bar.locator('[data-role="after"]')).toHaveText('$20,062.24');
  await expect(bar.locator('[data-role="delta"]')).toHaveText('+$8,800.00');
  await expect(bar).toContainText('(+78.1 %)');
  await expect(page.locator('#save-state')).toContainText('not saved until applied');
  await page.click('#btn-trial-details');
  await expect(page.locator('#trial-details [data-role="area"]')).toContainText('→');
  await expect(page.locator('#trial-details [data-role="unpriced"]')).toContainText('no price');
  // another project cannot be opened over it
  await page.evaluate(() => (window as any).__contain3r.editor.newProject());
  await expect(page.getByText('You are trying changes')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ notice: null }));
  // what the browser stores is still the design without them
  const stored = await page.evaluate(async () => {
    const ed = (window as any).__contain3r.editor;
    ed.saver.markDirty();
    await ed.saver.flush();
    return Object.keys((await ed.repo.load(ed.store.doc.id)).design.entities).length;
  });
  expect(stored).toBe(3);
  await page.click('#btn-trial-cancel');
  await expect(bar).toHaveCount(0);
  expect(await count(page)).toBe(3);

  await page.click('#btn-trial-start');
  await addBox(page, 'x', 20_000);
  await addBox(page, 'y', 30_000);
  await page.click('#btn-trial-apply');
  await expect(bar).toHaveCount(0);
  expect(await count(page)).toBe(5);
  await page.click('#btn-undo');
  expect(await count(page)).toBe(3);
});

test('preview by itself: the setting tries every design change, live while it is dragged', async ({ page }) => {
  await open(page);
  await page.check('#trial-auto');
  await page.evaluate(() => {
    const st = (window as any).__contain3r.editor.store;
    st.begin('Resize');
    // the passage narrows from 12 to 8 ft: $340.80 of cutting and 10 % less
    st.preview((d: any) => void Object.assign(d.entities.j.removal, { widthMm: 8 * 304.8, offsetMm: 6096 - 4 * 304.8 }));
  });
  const bar = page.locator('#cost-strip');
  await expect(bar.locator('[data-role="delta"]')).toHaveText('−$374.88');
  await expect(page.locator('#btn-trial-apply')).toBeDisabled();
  await page.evaluate(() => (window as any).__contain3r.editor.store.commit());
  await expect(bar.locator('[data-role="after"]')).toHaveText('$10,887.36');
  await page.click('#btn-trial-apply');
  await expect(page.locator('#cost-dashboard [data-role="total"]').first()).toHaveText('$10,887.36');
});

test('alternatives: kept from a trial, compared side by side, opened, removed; the design does not change', async ({ page }) => {
  await open(page);
  await page.click('#btn-trial-start');
  await addBox(page, 'x', 20_000);
  page.once('dialog', (x) => void x.accept('Three boxes'));
  await page.click('#btn-trial-keep');
  expect(await count(page)).toBe(3);
  const t = page.locator('#alternatives-table');
  await expect(t.locator('tr[data-role="total"] td')).toHaveText(['$11,262.24', '$15,662.24']);
  await expect(t.locator('tr[data-role="delta"]')).toContainText('+$4,400.00');
  await expect(t.locator('tr[data-role="delta"]')).toContainText('incomplete comparison');
  const row = page.locator('#alternatives-list li');
  await row.locator('[data-role="details"]').click();
  await expect(page.locator('#alternative-details [data-group="materials"]')).toContainText('+$4,000.00');
  // a new container price here: the alternative keeps its own until asked to share
  await page.evaluate(() => (window as any).__contain3r.editor.store.execute({ label: 'price', recipe: (d: any) => void (d.rates.c.rateCents = 500_000) }));
  await expect(row).toContainText('has its own rates');
  await page.check('#alternatives-shared');
  await expect(t.locator('tr[data-role="total"] td')).toHaveText(['$13,462.24', '$18,962.24']);
  await row.locator('[data-role="edit"]').click();
  await expect(page.locator('#cost-strip')).toContainText('Trying changes');
  expect(await count(page)).toBe(4);
  await page.click('#btn-trial-cancel');
  expect(await count(page)).toBe(3);
  // kept in the saved project
  await page.evaluate(() => (window as any).__contain3r.editor.saver.flush());
  await page.reload();
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#rtab-qty');
  await expect(page.locator('#alternatives-list li')).toHaveCount(1);
  await page.locator('#alternatives-list [data-role="remove"]').click();
  await expect(page.locator('#alternatives')).toContainText('No alternatives yet');
});

test('alternatives: a ready-made home beside the design, with what each layout gives up; the design stays', async ({ page }) => {
  await open(page);
  const entities = () => page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.entities));
  const before = await entities();
  await page.selectOption('#alternative-ready', 'courtyard-six-three');
  await expect(page.locator('#alternatives-list li')).toHaveCount(1);
  const t = page.locator('#alternatives-table');
  await expect(t.locator('tr[data-role="rooms"] td').nth(1)).toHaveText('3, 2', { timeout: 30_000 });
  // the owner's prices come along, and what they do not cover is estimated: never shown as free
  await expect(t.locator('tr[data-role="total"] td').nth(1)).not.toHaveText('$0.00');
  await expect(t.locator('tr[data-role="averages"] td').nth(1)).toContainText(/^\$\d{2,3},\d{3}\.\d{2} \(/);
  await expect(t.locator('tr[data-role="baths-in"] td').nth(1)).toHaveText('Main suite; Bedrooms and bath');
  await expect(t.locator('tr[data-role="outdoors"] td').nth(1)).toHaveText('nothing');
  await expect(t.locator('tr[data-role="steel"] td').nth(1)).toContainText('sf');
  if (process.env.SHOT) await t.screenshot({ path: `${process.env.SHOT}-table.png` });
  expect(await entities()).toBe(before);
  await page.locator('#alternatives-list [data-role="edit"]').click();
  await expect(page.locator('#cost-strip')).toContainText('Trying changes');
  if (process.env.SHOT) {
    await page.keyboard.press('f');
    await page.screenshot({ path: `${process.env.SHOT}-plan.png` });
  }
  await page.click('#btn-trial-cancel');
  expect(await entities()).toBe(before);
});
