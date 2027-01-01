/**
 * Roofing, drainage and foundations in the browser (construction estimating milestone 8): two 40′
 * high cubes side by side; start the roofing design, membrane rolls a gap until the roll is entered,
 * turn one roof to drain into the other (a valley: warned, red arrow), drainage arrows in the plan
 * and the 3D view, gutters and downspouts; start the foundation, a wall removal flagged with only
 * corner supports, piers from the engineer's sizes, undo, remove. Values typed are synthetic test
 * inputs, not suggested values.
 */
import { expect, test, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

const URL = '/apps/web/dist/index.html';
const FT = 304.8;

async function openPair(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({
      label: 'test pair',
      recipe: (d: any) => {
        const L = d.levels[0].id;
        d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0, label: 'North' };
        d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0, label: 'South' };
        d.entities.j = { id: 'j', kind: 'join', levelId: L, a: 'a', b: 'b', status: 'preliminary-engineering' };
      },
    });
  });
  await page.click('#rtab-qty');
}

type Rec = { required: number | null; gap: string | undefined; confidence: string };
const records = (page: Page, item: string): Promise<Rec[]> =>
  page.evaluate((item) => (window as any).__contain3r.editor.getSnapshot().derived.takeoff2.records.filter((r: any) => r.itemKey === item).map((r: any) => ({ required: r.required, gap: r.gap, confidence: r.confidence })), item);
const total = async (page: Page, item: string) => (await records(page, item)).reduce((t, r) => t + (r.required ?? 0), 0);
async function fill(page: Page, sel: string, v: string) {
  const el = page.locator(sel);
  await el.fill(v);
  await el.blur();
}

test('roofing: rolls, valley warning, drainage arrows in 2D and 3D, gutters; foundation: corner supports, piers, undo', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openPair(page);
  const rf = page.locator('#roofing');
  await expect(rf).toBeVisible();
  // without a design: the container assembly's drainage gap
  expect((await records(page, 'roofing.container-drainage')).length).toBe(2);
  await page.click('#btn-roofing-start');
  expect(await records(page, 'roofing.container-drainage')).toEqual([]);
  await expect(rf.locator('#rf-roofs [data-container]')).toHaveCount(2);

  // TPO rolls: a gap until the roll is entered (10 × 100 ft, 6 in laps → 945.25 sf a roll)
  expect((await records(page, 'roof.membrane-roll-tpo'))[0]!.gap).toMatch(/Missing specification.*Roofing and drainage/);
  const mem = rf.locator('[data-role="membrane"]');
  await fill(page, '#roofing [data-role="membrane"] input[aria-label="Roll"]', '10');
  await fill(page, '#roofing [data-role="membrane"] input[aria-label="×"]', '100');
  await fill(page, '#roofing [data-role="membrane"] input[aria-label="Side lap"]', '6');
  await fill(page, '#roofing [data-role="membrane"] input[aria-label="End lap"]', '6');
  await expect(mem).toBeVisible();
  const area = await total(page, 'roof.area-tpo');
  expect(area).toBeCloseTo((2 * 12192 * 2438) / 92903.04, 6);
  await expect.poll(() => total(page, 'roof.membrane-roll-tpo')).toBeCloseTo(area / 945.25, 6);
  await expect(page.locator('#rf-warnings')).toContainText('ponding');

  // by default each roof drains away from the other: two blue arrows; no valley
  const arrows3d = () => page.evaluate(() => (window as any).__contain3r3d?.drainageArrowCount ?? -1);
  await expect(page.locator('#rf-warnings [data-code="valley"]')).toHaveCount(0);
  // turn the north roof to drain onto the south one, the south onto the north: a valley
  await rf.locator('#rf-roofs [data-container="a"] select[aria-label="Drains to"]').selectOption('maxY');
  await rf.locator('#rf-roofs [data-container="b"] select[aria-label="Drains to"]').selectOption('minY');
  await expect(page.locator('#rf-warnings [data-code="valley"]')).toHaveCount(1);
  const arrows = await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    return ed.store.doc.roofing.roofs;
  });
  expect(arrows).toEqual({ a: { low: 'maxY' }, b: { low: 'minY' } });

  // gutters: none on a valley; back to outward, gutters on both outer eaves, 30 ft per downspout
  await page.click('#btn-undo');
  await page.click('#btn-undo');
  await expect(page.locator('#rf-warnings [data-code="valley"]')).toHaveCount(0);
  await fill(page, '#roofing [data-role="gutters"] input[aria-label="Run per downspout"]', '30');
  await expect.poll(() => total(page, 'roof.gutter')).toBeCloseTo(2 * 40, 6);
  expect(await total(page, 'roof.downspout')).toBe(4);
  expect(await total(page, 'roof.downspout-length')).toBeCloseTo((4 * 2896) / FT, 6);

  // installation labour: a gap until the roofer's rate is entered (synthetic 200 sf per crew-hour, crew of 2)
  expect((await records(page, 'crew.roofing'))[0]!.gap).toMatch(/Missing specification/);
  await fill(page, '#roofing [data-role="labour"] input[aria-label="Installation rate"]', '200');
  await fill(page, '#roofing [data-role="labour"] input[aria-label="Crew"]', '2');
  await expect.poll(() => total(page, 'crew.roofing')).toBeCloseTo(area / 200, 6);
  expect(await total(page, 'labor.roofing')).toBeCloseTo((area / 200) * 2, 6);

  // 3D: the two arrows are drawn above the roofs (split view keeps the Quantities tab)
  await page.click('#view-split');
  await page.waitForFunction(() => (window as any).__contain3r3d, null, { timeout: 120_000 });
  await expect.poll(arrows3d, { timeout: 60_000 }).toBe(2);

  // foundation: the wall removal with corner supports only is flagged; piers from the engineer's sizes
  const fd = page.locator('#foundation');
  expect((await records(page, 'structure.container-anchor')).length).toBe(2);
  await page.click('#btn-foundation-start');
  expect(await records(page, 'structure.container-anchor')).toEqual([]);
  await expect(page.locator('#fd-warnings [data-code="corner-supports"]')).toHaveCount(2);
  expect(await total(page, 'foundation.support-point')).toBe(8);
  expect((await records(page, 'foundation.pier-concrete'))[0]!.gap).toMatch(/Missing specification.*Foundation and floors/);
  await fill(page, '#foundation [data-role="pier"] input[aria-label="Size"]', '24');
  await fill(page, '#foundation [data-role="pier"] input[aria-label="Depth"]', '48');
  await expect.poll(() => total(page, 'foundation.pier-concrete')).toBeCloseTo((8 * Math.PI * 144 * 48) / 46656, 6);
  expect((await records(page, 'foundation.pier-concrete'))[0]!.confidence).toBe('preliminary-engineering');
  await fill(page, '#fd-intermediate', '1');
  await expect(page.locator('#fd-warnings [data-code="corner-supports"]')).toHaveCount(0);
  expect(await total(page, 'foundation.support-point')).toBe(12);
  await page.click('#btn-undo');
  await expect(page.locator('#fd-warnings [data-code="corner-supports"]')).toHaveCount(2);
  // a closed crawlspace on continuous footings: its walls are counted, a missing way in is said
  const sys = fd.locator('select').filter({ has: page.locator('option[value="continuous-footing"]') }).first();
  await sys.selectOption('continuous-footing');
  await fd.locator('[data-role="crawlspace"] input[type="checkbox"]').check();
  await fill(page, '#foundation [data-role="crawlspace"] input[aria-label="Walls"]', '24');
  await expect(page.locator('#fd-warnings [data-code="crawlspace"]').first()).toContainText('no way in');
  await expect.poll(() => total(page, 'foundation.crawlspace-wall-area')).toBeGreaterThan(0);
  await page.click('#btn-foundation-remove');
  await page.click('#btn-roofing-remove');
  expect((await records(page, 'structure.container-anchor')).length).toBe(2);
  await expect(fd.locator('#btn-foundation-start')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the plan draws the drainage arrows of the active level', async ({ page }) => {
  await openPair(page);
  const blue = () =>
    page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>('#plan')!;
      const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
      let n = 0;
      // #2563eb, the drainage arrow blue
      for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i]! - 0x25) < 20 && Math.abs(data[i + 1]! - 0x63) < 20 && Math.abs(data[i + 2]! - 0xeb) < 20) n++;
      return n;
    });
  await page.evaluate(() => (window as any).__contain3r.plan.fit?.());
  const before = await blue();
  await page.click('#btn-roofing-start');
  await expect.poll(async () => (await blue()) - before).toBeGreaterThan(20);
});
