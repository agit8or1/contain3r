/**
 * Construction estimating directive (owner, 2026-12-18) in the browser: a partial wall removal
 * between two combined containers, edited in the inspector, follows into the takeoff and undoes.
 * Offline; the design is SYNTHETIC test input.
 */
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  (page as any)._errors = errors;
  await page.route('**/*', (r) => (/^(http:\/\/127\.0\.0\.1|file:|data:|blob:)/.test(r.request().url()) ? r.continue() : r.abort()));
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(async ({ page }) => expect((page as any)._errors, 'no page errors').toEqual([]));

async function openPair(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({
      label: 'test pair',
      recipe: (d: any) => {
        const L = d.levels[0].id;
        d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0 };
        d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0 };
        d.entities.j = { id: 'j', kind: 'join', levelId: L, a: 'a', b: 'b', status: 'preliminary-engineering' };
      },
    });
  });
  await page.evaluate(() => (window as any).__contain3r.editor.store.setSelection(['a']));
}

const removal = (page: Page) => page.evaluate(() => (window as any).__contain3r.editor.store.doc.entities.j.removal ?? null);

test('a 12 × 8 ft opening through both walls: edited in the inspector, 192 sf and 80 lf in the takeoff, undo restores the whole wall', async ({ page }) => {
  await openPair(page);
  await page.click('#rtab-props');
  const box = page.locator('[data-join="j"]');
  await expect(box).toContainText('shared wall removed');
  await box.locator('[data-role=removal-partial]').check();
  await expect(box.locator('[data-role=removal-fields]')).toBeVisible();
  for (const [id, v] of [
    ['#rm-offset-j', `10'`],
    ['#rm-width-j', `12'`],
    ['#rm-head-j', `8'`],
  ] as const) {
    await page.fill(id, v);
    await page.press(id, 'Enter');
  }
  const r = await removal(page);
  for (const [k, v] of Object.entries({ offsetMm: 3048, widthMm: 3657.6, sillMm: 0, headMm: 2438.4 })) expect(r[k], k).toBeCloseTo(v, 6);
  await expect(box).toContainText('part of the shared wall removed');
  await page.click('#rtab-qty');
  await expect(page.locator('#takeoff2-table tr[data-item="container.panel-removed"]')).toContainText('192');
  await expect(page.locator('#takeoff2-table tr[data-item="steel.cut-perimeter"]')).toContainText('80');
  // a head below the sill is refused and nothing changes
  await page.click('#rtab-props');
  await page.fill('#rm-sill-j', `9'`);
  await page.press('#rm-sill-j', 'Enter');
  await expect(page.locator('#rm-sill-j')).toHaveAttribute('aria-invalid', 'true');
  expect((await removal(page)).sillMm).toBe(0);
  // undo, step by step, back to the whole wall (the pair itself is the first step)
  for (let i = 0; i < 4; i++) await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await removal(page)).toBeNull();
  await expect(box).toContainText('shared wall removed');
});

test('a second opening in the same shared wall: added beside the first, both cut in the takeoff, the wall between kept, nothing in conflict', async ({ page }) => {
  await openPair(page);
  await page.click('#rtab-props');
  const box = page.locator('[data-join="j"]');
  await box.locator('[data-role=removal-partial]').check();
  // the default opening is 3,658 mm wide, centred on the wall; add a 914 mm one in the largest free part
  await box.locator('[data-role=removal-add]').click();
  const joins = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).filter((e: any) => e.kind === 'join') as any[]);
  expect(joins).toHaveLength(2);
  await expect(page.locator('[data-join]')).toHaveCount(2);
  const p = joins.find((j) => j.id === 'j').removal;
  const q = joins.find((j) => j.id !== 'j').removal;
  const [lo, hi] = [p, q].sort((x: any, y: any) => x.offsetMm - y.offsetMm);
  expect(hi.offsetMm - (lo.offsetMm + lo.widthMm), 'retained wall between the two').toBeGreaterThan(0);
  expect(q.widthMm).toBe(914);
  expect(q.sillMm).toBe(p.sillMm);
  expect(q.headMm).toBe(p.headMm);
  const d = await page.evaluate(() => {
    const der = (window as any).__contain3r.editor.derived;
    return {
      removed: der.takeoff2.records.filter((r: any) => r.itemKey === 'container.panel-removed').map((r: any) => r.required),
      codes: der.warnings.map((w: any) => w.code),
    };
  });
  // two walls × width × head for each opening, no gap
  const sf = (w: number, h: number) => (2 * w * h) / 304.8 ** 2;
  expect(d.removed.sort((x: number, y: number) => x - y)).toEqual([sf(q.widthMm, q.headMm), sf(p.widthMm, p.headMm)].sort((x, y) => x - y).map((v) => expect.closeTo(v, 6)));
  for (const c of ['removal-overlap', 'opening-in-removal', 'removal-corner-post']) expect(d.codes).not.toContain(c);
  // one undo takes the second opening away
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  await expect(page.locator('[data-join]')).toHaveCount(1);
});

test('cutting and fabrication: choose plasma, enter a production rate, hours in the takeoff; a per-removal method; undo', async ({ page }) => {
  // the §19 passage (12 × 8 ft through both walls: 80 lf of cutting); 10 lf/hr is a TEST input, not a published rate
  await openPair(page);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({ label: 'passage', recipe: (d: any) => void (d.entities.j.removal = { offsetMm: 3048, widthMm: 3657.6, sillMm: 0, headMm: 2438.4 }) });
  });
  await page.click('#rtab-qty');
  // no method chosen yet: a gap, never invented hours
  await expect(page.locator('#takeoff2-table tr[data-item="fabrication.cutting-method"]')).toContainText('missing quantity');
  await expect(page.locator('#takeoff2-table tr[data-item="fabrication.panel-handling"] td.n')).toHaveText(/^2$/);

  await page.locator('#btn-takeoff2-settings').click();
  await page.locator('#takeoff-settings [data-slot="cut.method"]').click();
  await page.locator('#ts-assembly').selectOption('cut.plasma');
  await expect(page.locator('#ts-params tr[data-param="cut_lfph"]')).toContainText('Missing specification');
  const rate = page.locator('#ts-params tr[data-param="cut_lfph"] input');
  await rate.fill('10');
  await rate.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.locator('#takeoff2-table tr[data-item="crew.steel-cutting"] td.n')).toHaveText(/^8$/);
  await expect(page.locator('#takeoff2-table tr[data-item="equipment.plasma-cutter"] td.n')).toHaveText(/^8$/);
  await expect(page.locator('#takeoff2-table tr[data-item="fabrication.cutting-method"]')).toHaveCount(0);

  // this removal by a fabricator instead: no own cutting hours, one opening on the quote
  await page.click('#rtab-props');
  await page.locator('#cut-method-j select[data-slot="cut.method"]').selectOption('cut.contractor');
  await page.click('#rtab-qty');
  await expect(page.locator('#takeoff2-table tr[data-item="subcontract.steel-cutting"] td.n')).toHaveText(/^1$/);
  await expect(page.locator('#takeoff2-table tr[data-item="crew.steel-cutting"]')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(page.locator('#takeoff2-table tr[data-item="crew.steel-cutting"] td.n')).toHaveText(/^8$/);
});
