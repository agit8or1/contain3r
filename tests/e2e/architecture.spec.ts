/**
 * Phase 3: interior walls, rooms with accurate dimensions, doors on interior walls, wall
 * snapping (polar), stairs, and the move-by (offset) command. Offline.
 */
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';

test.beforeEach(async ({ page }) => {
  const external: string[] = [];
  const errors: string[] = [];
  (page as any)._external = external;
  (page as any)._errors = errors;
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (/^(http:\/\/127\.0\.0\.1|file:|data:|blob:)/.test(u)) return r.continue();
    external.push(u);
    return r.abort();
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
});
test.afterEach(async ({ page }) => {
  expect((page as any)._external, 'no requests may leave the machine').toEqual([]);
  expect((page as any)._errors, 'no page errors').toEqual([]);
});

const doc = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__contain3r.editor.store.doc)));
const entities = async (page: Page, kind: string) => Object.values((await doc(page)).entities).filter((e: any) => e.kind === kind) as any[];

/** Page coordinates of a world point (mm) on the plan. */
async function at(page: Page, x: number, y: number) {
  return page.evaluate(
    ([wx, wy]) => {
      const p = (window as any).__contain3r.plan;
      const v = p.view;
      const r = p.canvas.getBoundingClientRect();
      return { x: r.left + v.width / 2 + v.panX + wx! * v.scale, y: r.top + v.height / 2 + v.panY + wy! * v.scale };
    },
    [x, y],
  );
}

async function oneBox(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    const L = ed.store.activeLevelId;
    ed.store.execute({ label: 'add', recipe: (d: any) => void (d.entities.C = { id: 'C', levelId: L, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 }) });
    (window as any).__contain3r.plan.fit();
    (window as any).__contain3r.plan.draw();
  });
}

test.describe('walls and rooms', () => {
  test('a wall drawn across a container splits it into two rooms with exact net areas and sizes', async ({ page }) => {
    await oneBox(page);
    await page.click('#tab-walls');
    await page.click('#btn-draw-wall');
    // from the north outer face to the south outer face, 1 m east of the centre (snaps to the faces)
    const a = await at(page, 1000, -1225);
    const b = await at(page, 1003, 1225);
    await page.mouse.click(a.x, a.y);
    await page.mouse.click(b.x, b.y);
    await page.keyboard.press('Escape');
    const [w] = await entities(page, 'wall');
    expect(w.x1).toBe(w.x2); // orthogonal
    expect(Math.abs(w.y1)).toBeGreaterThanOrEqual(1176); // reaches the inner face (snapped)
    await page.click('#rtab-spaces');
    const rows = page.locator('#rooms-table tbody tr');
    await expect(rows).toHaveCount(2);
    const rooms = await page.evaluate(() => (window as any).__contain3r.editor.derived.rooms);
    const half = w.thicknessMm / 2;
    const left = rooms.find((r: any) => r.bounds.minX < 0);
    // interior 12,032 × 2,352 mm (typical, unverified); the wall's thickness is excluded
    expect(left.widthMm).toBeCloseTo(w.x1 - half + 6016, 6);
    expect(left.depthMm).toBe(2352);
    expect(rooms.reduce((s: number, r: any) => s + r.areaMm2, 0)).toBeCloseTo((12032 - w.thicknessMm) * 2352, 3);
    await expect(page.locator('#spaces-pane')).toContainText('exclude interior wall thickness');
    // tag a room and see it named on the plan data
    await rows.first().locator('select.room-use').selectOption('bedroom');
    const tagged = await page.evaluate(() => (window as any).__contain3r.editor.derived.rooms.filter((r: any) => r.tag.use === 'bedroom').length);
    expect(tagged).toBe(1);
    // a name of one's own, which stays when a wall divides the room beside it
    const name = rows.first().locator('input.room-name');
    await name.fill('Room of Ana');
    await name.press('Enter');
    await expect(rows.first().locator('button')).toHaveText('Room of Ana');
    await page.evaluate(() => {
      const ed = (window as any).__contain3r.editor;
      const own = ed.derived.rooms.find((r: any) => r.tag.name === 'Room of Ana');
      const x = own.bounds.minX < 0 ? 4500 : -4500;
      ed.store.execute({ label: 'wall', recipe: (d: any) => void (d.entities.W2 = { id: 'W2', levelId: ed.store.activeLevelId, kind: 'wall', type: 'interior', x1: x, y1: -1176, x2: x, y2: 1176, thicknessMm: 100 }) });
    });
    await expect(rows).toHaveCount(3);
    await expect(rows.locator('button', { hasText: 'Room of Ana' })).toHaveCount(1);
    await page.locator('#spaces-pane').screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/room-names.png` });
  });

  test('a room can have its own floor: its area comes off the container floor (takeoff)', async ({ page }) => {
    await oneBox(page);
    // a 100 mm wall across the 40 ft HC at x = 0
    await page.evaluate(() => {
      const ed = (window as any).__contain3r.editor;
      const L = ed.store.activeLevelId;
      ed.store.execute({ label: 'wall', recipe: (d: any) => void (d.entities.W = { id: 'W', levelId: L, kind: 'wall', type: 'interior', x1: 0, y1: -1176, x2: 0, y2: 1176, thicknessMm: 100 }) });
    });
    await page.click('#rtab-spaces');
    await expect(page.locator('#rooms-table tbody tr')).toHaveCount(2);
    const leftKey = await page.evaluate(() => (window as any).__contain3r.editor.derived.rooms.find((r: any) => r.bounds.maxX < 0).key);
    await page.locator(`#rooms-table tr[data-room="${leftKey}"] select.room-floor`).selectOption('carpet');
    const qty = (key: string) => page.evaluate((k) => (window as any).__contain3r.editor.derived.takeoff2.items.find((i: any) => i.itemKey === k)?.withWaste ?? null, key);
    // left room (6016 − 50) × 2352 mm = 151.04 sf → carpet × 1.10 = 166.14 → 167 sf
    await expect.poll(() => qty('flooring.carpet')).toBe(167);
    // container: 12,032 × 2352 − the room = 153.57 sf → generic flooring × 1.10 = 168.93 → 169 sf
    expect(await qty('flooring.finish')).toBe(169);
    // back to the container's floor: the whole floor again, 304.61 × 1.10 = 335.07 → 336 sf
    await page.locator(`#rooms-table tr[data-room="${leftKey}"] select.room-floor`).selectOption('');
    await expect.poll(() => qty('flooring.carpet')).toBeNull();
    expect(await qty('flooring.finish')).toBe(336);
  });

  test('Shift draws walls in 15° steps', async ({ page }) => {
    await oneBox(page);
    await page.click('#tab-walls');
    await page.click('#btn-draw-wall');
    const a = await at(page, -4000, -4000);
    const b = await at(page, -1000, -1100); // ~44°
    await page.mouse.click(a.x, a.y);
    await page.keyboard.down('Shift');
    await page.mouse.click(b.x, b.y);
    await page.keyboard.up('Shift');
    await page.keyboard.press('Escape');
    const [w] = await entities(page, 'wall');
    expect((Math.atan2(w.y2 - w.y1, w.x2 - w.x1) * 180) / Math.PI).toBeCloseTo(45, 6);
  });

  test('a door dropped on an interior wall attaches to it and shows in 3D', async ({ page }) => {
    await oneBox(page);
    await page.evaluate(() => {
      const ed = (window as any).__contain3r.editor;
      const L = ed.store.activeLevelId;
      ed.store.execute({ label: 'wall', recipe: (d: any) => void (d.entities.W = { id: 'W', levelId: L, kind: 'wall', type: 'interior', x1: 0, y1: -1176, x2: 0, y2: 1176, thicknessMm: 100.6 }) });
    });
    await page.click('#tab-openings');
    const p = await at(page, 60, 200);
    const pal = (await page.locator('#pal-door').boundingBox())!;
    await page.mouse.move(pal.x + 20, pal.y + 10);
    await page.mouse.down();
    await page.mouse.move(p.x - 20, p.y, { steps: 5 });
    await page.mouse.move(p.x, p.y, { steps: 5 });
    await page.mouse.up();
    const [o] = await entities(page, 'opening');
    expect(o.hostId).toBe('W');
    await expect(page.locator('#right-panel')).toContainText('Centre from wall start');
    await page.click('#view-3d');
    await page.waitForFunction((id) => !!(window as any).__contain3r3d?.design.entityBoxMm(id), o.id);
  });
});

test.describe('stairs and offset', () => {
  test('stairs: riser count sets the riser height (design value to check)', async ({ page }) => {
    await oneBox(page);
    await page.evaluate(() => {
      const ed = (window as any).__contain3r.editor;
      const L = ed.store.activeLevelId;
      ed.store.execute({ label: 'stairs', select: ['S'], recipe: (d: any) => void (d.entities.S = { id: 'S', levelId: L, kind: 'outdoor', type: 'stairs', cx: 0, cy: 6000, rot: 0, widthMm: 914.4, depthMm: 3657.6 }) });
    });
    await expect(page.locator('#prop-risers')).toHaveValue('16'); // drawing default: 2,896 mm / 190.5 mm, rounded up
    await page.locator('#prop-risers').fill('15');
    await expect(page.locator('#stair-riser')).toHaveText(`0'-7 5/8"`); // 2,896 / 15 = 193.1 mm
    expect((await doc(page)).entities.S.risers).toBe(15);
    await expect(page.locator('#right-panel')).toContainText('not code-compliant values');
    await page.locator('#stair-shapes > summary').click();
    await expect(page.locator('#stair-shapes li')).toHaveCount(3);
    await expect(page.locator('#stair-shapes [data-shape="half"]')).toContainText('7 + 6 steps and a landing');
  });

  test('move by: typed offsets move the selection exactly (one undo step each)', async ({ page }) => {
    await oneBox(page);
    await page.evaluate(() => (window as any).__contain3r.editor.store.setSelection(['C']));
    await page.locator('#moveby-x').fill("10'");
    await page.locator('#moveby-x').press('Enter');
    await page.locator('#moveby-y').fill('-1 m');
    await page.locator('#moveby-y').press('Enter');
    const c = (await doc(page)).entities.C;
    expect(c.cx).toBe(3048);
    expect(c.cy).toBe(-1000);
    await page.click('#btn-undo');
    expect((await doc(page)).entities.C.cy).toBe(0);
  });
});
