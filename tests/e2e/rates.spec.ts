/**
 * Labour and equipment rate library in the browser (construction estimating milestone 4): the
 * §19 passage cut by plasma, priced with the project's own rates. Offline; every rate is a
 * SYNTHETIC test figure, worked by hand in the comments.
 */
import { expect, test, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

const URL = '/apps/web/dist/index.html';
const FT = 304.8;

async function openPassage(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate((FT) => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({
      label: 'test passage',
      recipe: (d: any) => {
        const L = d.levels[0].id;
        d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0 };
        d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0 };
        d.entities.j = { id: 'j', kind: 'join', levelId: L, a: 'a', b: 'b', status: 'preliminary-engineering', removal: { offsetMm: 6096 - 6 * FT, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT } };
        d.takeoff = { slots: { 'cut.method': 'cut.plasma' }, overrides: { 'cut.plasma': { cut_lfph: 10, tipLife_lf: 40, grind_lfph: 20, discLife_lf: 50, panelWeight_psf: 2, crewSize: 2, handling_hr: 0.5 } } };
      },
    });
  }, FT);
  await page.click('#rtab-qty');
}

test('rates: labour per labour-hour, equipment per day with a minimum, a fixed fee; crew and labour hours apart; undo; CSV template', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openPassage(page);
  const sec = page.locator('#rates');
  await expect(sec).toContainText('No rates are filled in for you');
  // 8 cutting + 4 grinding crew-hours; 16 + 8 + 1 labour-hours; nothing priced yet
  await expect(sec.locator('[data-role="crew-hours"]')).toHaveText('12');
  await expect(sec.locator('[data-role="labour-hours"]')).toHaveText('25');
  await expect(sec.locator('[data-role="unpriced-hours"]')).toContainText('Steel cutting (16 labour-hours)');

  // labour: 25 labour-hours × $60 = $1,500
  await page.selectOption('#rate-category', 'labour');
  await page.click('#btn-rate-add');
  const lab = sec.locator('tr[data-category="labour"]');
  await expect(lab.locator('[data-role="status"]')).toContainText('no quantity');
  await lab.locator('[data-role="items"] summary').click();
  for (const k of ['labor.steel-cutting', 'labor.edge-grinding', 'labor.panel-handling']) await lab.locator(`[data-item="${k}"]`).check();
  await expect(lab.locator('[data-role="status"]')).toContainText('not priced');
  await lab.locator('[data-role="rate"]').fill('60');
  await lab.locator('[data-role="rate"]').blur();
  await expect(lab.locator('[data-role="cost"]')).toHaveText('$1,500.00');
  // the plasma cutter's crew-hours are not offered to a labour-hour rate as labour
  await expect(sec.locator('[data-role="unpriced-hours"]')).toHaveText(/Plasma cutter/);

  // equipment by the day: 8 hr ÷ 8 = 1 day × $120, raised to a $150 minimum
  await page.selectOption('#rate-category', 'equipment');
  await page.click('#btn-rate-add');
  const eq = sec.locator('tr[data-category="equipment"]');
  await eq.locator('[data-role="unit"]').selectOption('day');
  await eq.locator('[data-role="items"] summary').click();
  await eq.locator('[data-item="equipment.plasma-cutter"]').check();
  await eq.locator('[data-role="rate"]').fill('120');
  await eq.locator('[data-role="rate"]').blur();
  await expect(eq.locator('[data-role="status"]')).toContainText('hours in a hire day');
  await eq.locator('[data-role="hours-per-day"]').fill('8');
  await eq.locator('[data-role="hours-per-day"]').blur();
  await eq.locator('[data-role="minimum"]').fill('150');
  await eq.locator('[data-role="minimum"]').blur();
  await expect(eq.locator('[data-role="cost"]')).toHaveText('$150.00');
  await eq.locator('summary', { hasText: 'how' }).click();
  await expect(eq.locator('[data-role="formula"]')).toContainText('raised to the minimum charge $150.00');
  await expect(sec.locator('[data-role="unpriced-hours"]')).toHaveCount(0);

  // a fixed mobilization fee $500
  await page.selectOption('#rate-category', 'mobilization');
  await page.click('#btn-rate-add');
  const mob = sec.locator('tr[data-category="mobilization"]');
  await mob.locator('[data-role="rate"]').fill('500');
  await mob.locator('[data-role="rate"]').blur();
  await expect(page.locator('#rates-total')).toContainText('Labour $1,500.00 · Equipment $150.00');
  await expect(page.locator('#rates-total')).toContainText('$500.00');

  // installed by trade: fabrication $1,500 + $150 (mobilization is not tied to a trade)
  await expect(page.locator('#installed-by-trade tr[data-trade="fabrication"] [data-role="installed"]')).toHaveText('$1,650.00');

  // DIY: the labour costs nothing in cash; undo brings it back
  await lab.locator('[data-role="diy"]').check();
  await expect(lab.locator('[data-role="cost"]')).toHaveText('$0.00');
  await expect(page.locator('#rates-total')).toContainText('your own work is worth $1,500.00 (not cash)');
  await page.click('#btn-undo');
  await expect(lab.locator('[data-role="cost"]')).toHaveText('$1,500.00');

  // no products check yet: the total says it is incomplete
  await expect(page.locator('#installed-total')).toContainText('incomplete');

  // the template lists the hours with empty rates
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-rate-template')]);
  const csv = await (await import('node:fs/promises')).readFile((await dl.path())!, 'utf8');
  expect(csv.split('\r\n')[0]).toContain('category,label,unit,rate_dollars');
  expect(csv).toMatch(/labour,Steel cutting,hr,,/);

  const saved = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.rates) as any[]);
  expect(saved.map((r) => [r.category, r.unit, r.rateCents]).sort()).toEqual([
    ['equipment', 'day', 12_000],
    ['labour', 'hr', 6_000],
    ['mobilization', 'lump', 50_000],
  ]);
  expect(errors).toEqual([]);
});
