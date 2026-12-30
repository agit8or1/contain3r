/**
 * Weatherproofing in the browser (construction estimating milestone 7): two 40′ high cubes side
 * by side with a window; start the design, joints measured once, the roof seam counted once,
 * cartridges a gap until the joint and cartridge are entered, a penetration without protection
 * warned, a coastal protection template, undo, remove. Values typed are synthetic test inputs.
 */
import { expect, test, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

const URL = '/apps/web/dist/index.html';
const FT = 304.8;

async function openPair(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate((FT) => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({
      label: 'test pair',
      recipe: (d: any) => {
        const L = d.levels[0].id;
        d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0, label: 'North' };
        d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0, label: 'South' };
        d.entities.w = { id: 'w', kind: 'opening', levelId: L, type: 'window', hostId: 'b', side: 'S', offsetMm: 4000, widthMm: 4 * FT, heightMm: 4 * FT, sillMm: 900 };
      },
    });
  }, FT);
  await page.click('#rtab-qty');
}

type Rec = { required: number | null; gap: string | undefined; subject: string };
const records = (page: Page, item: string): Promise<Rec[]> =>
  page.evaluate((item) => (window as any).__contain3r.editor.getSnapshot().derived.takeoff2.records.filter((r: any) => r.itemKey === item).map((r: any) => ({ required: r.required, gap: r.gap, subject: r.subject.kind })), item);

test('weatherproofing: joints once, opening flashing, cartridges, penetrations, protection, undo', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const scripts: string[] = [];
  page.on('request', (r) => r.url().includes('construction-panels.') && scripts.push(r.url()));
  await openPair(page);
  // the construction panels are a separate script, loaded with the Quantities tab
  await expect(page.locator('#weatherproofing')).toBeVisible();
  expect(scripts).toHaveLength(1);
  const sec = page.locator('#weatherproofing');
  await expect(sec).toContainText('measured once');
  // before: the container assembly counts half the roof seam on each container
  expect((await records(page, 'sealant.roof-seam')).length).toBe(2);
  await page.click('#btn-weatherproofing-start');

  // one roof seam of 40 ft (12,192 mm), once; 2 vertical seams
  await expect(sec.locator('[data-joint="container-roof-seam"] [data-role="measured"]')).toContainText('1 run');
  await expect(sec.locator('[data-joint="container-vertical"] [data-role="measured"]')).toContainText('2 run');
  expect(await records(page, 'sealant.roof-seam')).toEqual([]);
  const seam = await records(page, 'seal.container-roof-seam');
  expect(seam).toHaveLength(1);
  expect(seam[0]!.required).toBeCloseTo(12192 / FT, 6);

  // the window: sill, jambs and head flashing (9 in past each corner by default), no flashing tape
  expect((await records(page, 'flashing.flexible.jamb'))[0]!.required).toBeCloseTo(2 * (4 + 0.75), 6);
  expect(await records(page, 'flashing.tape')).toEqual([]);

  // cartridges: a gap until the joint size and cartridge volume are entered
  const cart = await records(page, 'sealant.cartridge-hybrid');
  expect(cart.find((r) => r.subject === 'opening')!.gap).toMatch(/Missing specification/);
  const win = sec.locator('[data-joint="window"]');
  await win.locator('summary').click();
  await win.locator('input[aria-label="Joint width"]').fill('0.5');
  await win.locator('input[aria-label="Joint width"]').blur();
  await win.locator('input[aria-label="Depth"]').fill('0.25');
  await win.locator('input[aria-label="Depth"]').blur();
  const hybrid = sec.locator('[data-sealant="hybrid"]');
  await hybrid.locator('input[aria-label="Cartridge"]').fill('10.1');
  await hybrid.locator('input[aria-label="Cartridge"]').blur();
  // 12 ft (head and jambs) × 12 × 0.5 × 0.25 = 18 in³ ÷ 18.227 in³
  await expect.poll(async () => (await records(page, 'sealant.cartridge-hybrid')).find((r) => r.subject === 'opening')?.required ?? null).toBeCloseTo(18 / (10.1 * (231 / 128)), 6);

  // a penetration with neither boot nor sealant is warned about
  await sec.locator('[data-add-penetration="electrical"]').click();
  const pen = sec.locator('[data-penetration]').first();
  await pen.locator('input[type="checkbox"]').uncheck();
  await expect(sec.locator('#wp-warnings li[data-code="unprotected-penetration"]')).toHaveCount(1);
  await page.click('#btn-undo');
  await expect(sec.locator('#wp-warnings li[data-code="unprotected-penetration"]')).toHaveCount(0);
  // a hole through the steel fails until its record is complete
  await expect(pen.locator('[data-role="gaps"]')).toContainText('Counted as failed');
  await pen.locator('[aria-label="Container of this hole"]').selectOption({ index: 1 });
  for (const k of ['reason', 'corrosion', 'reviewedBy']) {
    await pen.locator(`[data-field="${k}"]`).fill('as noted');
    await pen.locator(`[data-field="${k}"]`).blur();
  }
  await expect(pen.locator('[data-role="gaps"]')).toContainText('Recorded');

  // coastal: a warning until the walls have a protection system; the template fills products, not coverage
  await sec.locator('#wp-exposure').selectOption('coastal');
  await expect(sec.locator('#wp-warnings li[data-code="corrosion-exposure"].warn')).toHaveCount(1);
  await sec.locator('[data-surface="exterior-walls"] select').selectOption('coastal');
  await expect(sec.locator('[data-system="exterior-walls"] [data-coat]')).toHaveCount(3);
  await expect(sec.locator('[data-system="exterior-walls"] [data-role="coverage"]').first()).toHaveText('coverage ?');
  await expect(sec.locator('#wp-warnings li[data-code="corrosion-exposure"].warn')).toHaveCount(0);
  const zinc = await records(page, 'coating.zinc-rich-primer');
  expect(zinc[0]!.gap).toMatch(/Missing specification/);
  // the container assembly's own wall coating steps aside
  expect(await records(page, 'coating.exterior')).toEqual([]);

  // courtyard and roof drainage: roof drainage warned until recorded
  await expect(sec.locator('#wp-warnings li[data-code="roof-drainage"]')).toHaveCount(1);
  await sec.locator('#wp-drain-roof input').check();
  await expect(sec.locator('#wp-warnings li[data-code="roof-drainage"]')).toHaveCount(0);

  // removed: the container assembly's half seams come back
  await page.click('#btn-weatherproofing-remove');
  await expect(page.locator('#btn-weatherproofing-start')).toBeVisible();
  expect((await records(page, 'sealant.roof-seam')).length).toBe(2);
  expect(errors).toEqual([]);
});
