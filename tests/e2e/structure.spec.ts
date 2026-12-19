/**
 * Structure in the browser (construction estimating milestone 6): a 12 × 8 ft passage between two
 * 40′ high cubes, a section entered by the user (synthetic test values), header and jambs, a
 * welded connection from its detail, the steel schedule and cut list without splicing, an
 * engineering document approved and invalidated by a change, undo, hot-work safety. Also: the
 * server dialog loads on demand.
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
        d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0, label: 'North' };
        d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0, label: 'South' };
        d.entities.j = { id: 'j', kind: 'join', levelId: L, a: 'a', b: 'b', status: 'preliminary-engineering', removal: { offsetMm: 6096 - 6 * FT, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT } };
      },
    });
  }, FT);
  await page.click('#rtab-qty');
}

const blurFill = async (page: Page, sel: ReturnType<Page['locator']>, v: string) => {
  await sel.fill(v);
  await sel.blur();
};

test('structure: members from the engineer’s design, weld from the detail, schedule without splices, approval invalidated by a change', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openPassage(page);
  const sec = page.locator('#structure');
  const el = sec.locator('[data-element="j"]');
  await expect(el).toContainText('12 × 8 ft, 2 walls');
  await expect(el.locator('[data-role="status"]')).toHaveText('preliminary');
  await expect(sec.locator('#structure-flags li[data-code="missing-reinforcement"]')).toHaveCount(1);
  await expect(sec.locator('#structure-flags li[data-code="large-opening"]')).toHaveCount(1);

  // a section as the drawing names it (synthetic weight and stock for the test)
  page.once('dialog', (d) => void d.accept('HSS 6x6x1/4'));
  await sec.locator('#btn-structure-add-section').click();
  const sx = sec.locator('#structure-sections [data-section]').first();
  await blurFill(page, sx.getByLabel('Weight, lb/ft'), '18');
  await blurFill(page, sx.getByLabel('Stock lengths, ft'), '20, 24');

  // header: span + 6 in bearing each end, one in each wall; it starts without a section (a gap)
  await el.locator('[data-role="add-role"]').selectOption('header');
  await el.locator('[data-action="add-member"]').click();
  const header = el.locator('[data-member]').first();
  await expect(sec.locator('#structure-flags li[data-code="missing-section"]')).toHaveCount(1);
  await header.locator('[data-role="section"]').selectOption({ label: 'HSS 6x6x1/4' });
  await blurFill(page, header.getByLabel('Bearing each end, in'), '6');
  await header.getByLabel('in each wall').check();
  // jambs: height of the passage, two in each wall
  await el.locator('[data-role="add-role"]').selectOption('jamb');
  await el.locator('[data-action="add-member"]').click();
  const jamb = el.locator('[data-member]').nth(1);
  await jamb.locator('[data-role="section"]').selectOption({ label: 'HSS 6x6x1/4' });
  await blurFill(page, jamb.getByLabel('Count'), '2');
  await jamb.getByLabel('in each wall').check();

  // takeoff: 2 × 13 + 4 × 8 = 58 lf; schedule 1,044 lb; 24 ft stock: 3 bars, least steel
  await expect(page.locator('#takeoff2-table tr[data-item="steel.member.hss-6x6x1-4"]')).toContainText('58');
  const row = sec.locator('#structure-schedule [data-section]').first();
  await expect(row.locator('[data-role="lf"]')).toHaveText('58 lf');
  await expect(row.locator('[data-role="weight"]')).toHaveText('1,044 lb');
  await expect(row.locator('[data-stock="24ft"]')).toContainText('3 bar(s)');
  await expect(row.locator('[data-stock="24ft"]')).toContainText('least steel bought');

  // connection: 8 joints × 2 segments × 6 in = 8 lf of weld, never the 80 lf cut
  await el.locator('[data-role="add-method"]').selectOption('gmaw');
  await el.locator('[data-action="add-connection"]').click();
  const conn = el.locator('[data-connection]').first();
  await blurFill(page, conn.getByLabel('Joints'), '8');
  await blurFill(page, conn.getByLabel('Segments/joint'), '2');
  await blurFill(page, conn.getByLabel('Segment, in'), '6');
  await expect(sec.locator('#structure-welds [data-weld="weld.opening-reinforcement.site"]')).toContainText('8 lf');
  await expect(sec.locator('#structure-flags li[data-code="missing-connection"]')).toHaveCount(0);

  // an engineering document: approval needs the engineer and a reference
  await sec.locator('#btn-structure-add-document').click();
  const doc = sec.locator('#structure-documents [data-document]').first();
  await doc.locator('[data-covers="j"]').check();
  await doc.locator('[data-action="approve"]').click();
  await expect(sec.locator('.note.bad[role="alert"]')).toContainText('drawing reference or attach');
  await blurFill(page, doc.getByLabel('Engineer'), 'Test Engineer, PE');
  await blurFill(page, doc.getByLabel('Drawing / reference'), 'S-1 rev A');
  await doc.locator('[data-action="approve"]').click();
  await expect(doc.locator('[data-role="status"]')).toHaveText('approved');
  await expect(el.locator('[data-role="status"]')).toHaveText('engineered');

  // a change to the passage invalidates the approval; undo makes it current again
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({ label: 'narrower', recipe: (d: any) => (d.entities.j.removal.widthMm -= 304.8) });
  });
  await expect(el.locator('[data-role="status"]')).toHaveText('approval invalidated');
  await expect(sec.locator('#structure-flags li[data-code="approval-invalidated"]')).toHaveCount(1);
  await page.click('#btn-undo');
  await expect(el.locator('[data-role="status"]')).toHaveText('engineered');

  // hot-work safety items
  await expect(sec.locator('#structure-flags li[data-code="safety-open"]')).toHaveCount(1);
  for (const k of ['coatings', 'ventilation', 'fire-prevention', 'inspection', 'hot-work-before-foam']) await sec.locator(`#structure-safety input[data-item="${k}"]`).check();
  await expect(sec.locator('#structure-flags li[data-code="safety-open"]')).toHaveCount(0);

  // the scheme comparison: geometry only
  await el.locator('[data-action="compare"]').click();
  await expect(el.locator('[data-scheme="partial-removal"]')).toContainText('Steel removed 192 sf, cut 80 lf');
  await expect(el.locator('[data-scheme="clear-span"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the server dialog loads on demand and shares the editor (one React, one session)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const scripts: string[] = [];
  page.on('request', (r) => r.url().includes('server-panels.') && scripts.push(r.url()));
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  expect(scripts).toEqual([]);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'server' }));
  await expect(page.locator('#server-modal')).toBeVisible();
  await expect(page.locator('#server-modal')).not.toContainText('Loading…');
  expect(scripts.length).toBe(1);
  await expect(page.locator('#server-modal .note.bad[role="alert"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
