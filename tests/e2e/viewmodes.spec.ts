/**
 * 3D viewing modes (directive §7) in the demonstration home: no roof and dollhouse presets,
 * element categories (hidden ones are not picked), see-through walls (clicks pass through),
 * orthographic projection, exploded levels (editing paused, selection kept), settings kept after
 * a reload, the walk mini-map (click to walk) and the active level following the walker up the
 * stair (from the entrance). View state only: the design never changes. Offline.
 */
import { expect as baseExpect, test, type Page } from '@playwright/test';
import { clickTool, selectTool } from '../support/toolbar';

// Detailed 3D (corrugation, hardware) drawn in software WebGL next to other parallel workers:
// give waits and tests more time. The assertions are unchanged.
const expect = baseExpect.configure({ timeout: 20_000 });

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';

// 3D work in a software-rendered browser: allow for a busy machine
test.describe.configure({ timeout: 240_000 });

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

const advance = (page: Page, seconds: number) =>
  page.evaluate((secs) => {
    const vp = (window as any).__contain3r3d;
    let t = performance.now();
    vp.walkLast = t;
    for (let i = 0; i < secs * 60; i++) {
      vp.walkLast ||= t;
      vp.physicsFrame((t += 1000 / 60));
    }
    vp.renderNow();
  }, seconds);

async function openDemo(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-file-menu');
  await page.click('#menu-samples');
  await page.click('#sample-demonstration-home');
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
}
/** Visibility of the scene meshes of a bucket (all levels). */
const shown = (page: Page, bucket: string) =>
  page.evaluate((b) => {
    const out: boolean[] = [];
    (window as any).__contain3r3d.design.root.traverse((o: any) => o.userData.bucket === b && o.count !== 0 && out.push(o.visible));
    return out;
  }, bucket);
/** What a straight-down click at a plan point (mm) selects, through the viewport's own picking. */
const pickDown = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([px, py]) => {
      const vp = (window as any).__contain3r3d;
      const rc = vp.ray(0, 0);
      rc.ray.origin.set(px / 1000, 100, py / 1000);
      rc.ray.direction.set(0, -1, 0);
      const hit = vp.pickAt(rc);
      return hit ? (window as any).__contain3r.editor.store.doc.entities[hit.id].kind : null;
    },
    [x, y] as [number, number],
  );

test('no roof, dollhouse and categories hide parts of the view (and from clicks); the design does not change; kept after a reload', async ({ page }) => {
  await openDemo(page);
  const before = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));
  const undo = await page.evaluate(() => (window as any).__contain3r.editor.store.canUndo);
  await clickTool(page, '#btn-view');
  await expect(page.locator('#view-panel')).toBeVisible();
  expect((await shown(page, 'roof')).every(Boolean)).toBe(true);
  await page.click('#view-preset-roofOff');
  await expect(page.locator('#view-preset-roofOff')).toHaveAttribute('aria-pressed', 'true');
  expect((await shown(page, 'roof')).some(Boolean)).toBe(false);
  expect((await shown(page, 'ceiling')).every(Boolean)).toBe(true);
  await page.click('#view-preset-dollhouse');
  expect((await shown(page, 'ceiling')).some(Boolean)).toBe(false);
  await expect(page.locator('#view-cat-roofs')).not.toBeChecked();
  await expect(page.locator('#view-cat-ceilings')).not.toBeChecked();
  // looking straight down into the ground floor (upper level hidden): the kitchen floor area shows furniture or floor, never a roof
  await selectTool(page, '#levels3d', `activeOnly:${await page.evaluate(() => (window as any).__contain3r.editor.store.activeLevelId)}`);
  const kind = await pickDown(page, 300, 2400);
  expect(['container', 'furniture']).toContain(kind);
  // hide furniture: it is neither drawn nor picked
  await page.uncheck('#view-cat-furniture');
  expect((await shown(page, 'furniture')).some(Boolean)).toBe(false);
  await expect(page.locator('#view-preset-dollhouse')).toHaveAttribute('aria-pressed', 'false');
  expect(await pickDown(page, 300, 2400)).toBe('container');
  // the design and the undo history are untouched
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc))).toBe(before);
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.canUndo)).toBe(undo);
  // kept in the browser
  await page.reload();
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  if (!(await page.evaluate(() => !!(window as any).__contain3r3d))) await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  expect((await shown(page, 'roof')).some(Boolean)).toBe(false);
  expect((await shown(page, 'furniture')).some(Boolean)).toBe(false);
  await clickTool(page, '#btn-view');
  await page.click('#view-preset-full');
  // the Floors filter (still on the ground floor only) keeps that floor's roof lifted; all floors puts it back
  expect((await shown(page, 'roof')).every(Boolean)).toBe(false);
  await selectTool(page, '#levels3d', 'all');
  expect((await shown(page, 'roof')).every(Boolean)).toBe(true);
});

test('see-through walls let clicks reach what is inside; orthographic keeps picking; exploded pauses editing but selects', async ({ page }) => {
  await openDemo(page);
  await clickTool(page, '#btn-view');
  // a horizontal ray at chest height through the north wall of container a (40' HC at 0,0; wall at y = −1,219 mm)
  const through = () =>
    page.evaluate(() => {
      const vp = (window as any).__contain3r3d;
      const rc = vp.ray(0, 0);
      rc.ray.origin.set(-4.5, 1.2, -1.219 - 0.4);
      rc.ray.direction.set(0, 0, 1);
      const hit = vp.pickAt(rc);
      return hit ? (window as any).__contain3r.editor.store.doc.entities[hit.id].kind : null;
    });
  expect(await through()).toBe('container');
  await page.locator('#view-wall-opacity').fill('0.7');
  await expect(page.locator('#view-panel')).toContainText('Clicks pass through the walls');
  expect(await page.evaluate(() => (window as any).__contain3r3d.design.root.getObjectByName('bucket:container').material.transparent)).toBe(true);
  expect(await through()).not.toBe('container');
  await page.locator('#view-wall-opacity').fill('0');

  await page.selectOption('#view-projection', 'orthographic');
  expect(await page.evaluate(() => (window as any).__contain3r3d.view.isOrthographicCamera)).toBe(true);
  await page.click('#btn-fit-3d');
  // a click in the middle of the view still selects something
  const box = (await page.locator('#view3d-canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.selection.size)).toBeGreaterThan(0);
  // walking is always in perspective; back in orbit the orthographic view returns
  await page.click('#btn-walk');
  expect(await page.evaluate(() => (window as any).__contain3r3d.view.isPerspectiveCamera)).toBe(true);
  await page.click('#btn-walk');
  expect(await page.evaluate(() => (window as any).__contain3r3d.view.isOrthographicCamera)).toBe(true);
  await page.selectOption('#view-projection', 'perspective');

  // exploded: the upper level is drawn higher; a click selects, a drag does not move anything
  const top0 = await page.evaluate(() => (window as any).__contain3r3d.designBounds.max.y);
  await page.check('#view-explode');
  await expect(page.locator('#view-panel')).toContainText('Editing in 3D pauses');
  expect(await page.evaluate(() => (window as any).__contain3r3d.designBounds.max.y)).toBeGreaterThan(top0 + 2.9);
  const before = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.entities));
  await page.click('#btn-fit-3d');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.entities))).toBe(before);
  expect(await page.evaluate(() => (window as any).__contain3r3d.gizmo.visible)).toBe(false);
  await page.uncheck('#view-explode');
  expect(await page.evaluate(() => (window as any).__contain3r3d.designBounds.max.y)).toBeCloseTo(top0, 1);
});

test('walk mini-map: shows the floor around you, a click walks there; the active level follows the walker upstairs', async ({ page }) => {
  await openDemo(page);
  await page.click('#btn-walk');
  await expect(page.locator('#walk-minimap')).toBeVisible();
  const m = await page.evaluate(() => {
    const r = (window as any).__contain3r3d.minimap(16000);
    return { n: r.shapes.length, kinds: [...new Set(r.shapes.map((s: any) => s.kind))] };
  });
  expect(m.n).toBeGreaterThan(5);
  expect(m.kinds).toEqual(expect.arrayContaining(['wall', 'door']));
  // a click a little north of the centre of the map walks there along a planned route
  const mm = (await page.locator('#walk-minimap').boundingBox())!;
  const start = await page.evaluate(() => ({ ...(window as any).__contain3r3d.walker }));
  await page.mouse.click(mm.x + mm.width / 2 + 25, mm.y + mm.height / 2);
  await expect(page.locator('#autowalk-bar')).toBeVisible();
  await advance(page, 8);
  const end = await page.evaluate(() => ({ ...(window as any).__contain3r3d.walker }));
  expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(1000);
  // the mini-map can be switched off
  await clickTool(page, '#btn-view');
  await page.uncheck('#view-minimap');
  await expect(page.locator('#walk-minimap')).toHaveCount(0);
  await page.check('#view-minimap');
  await clickTool(page, '#btn-view');

  // from the entrance, walk to a viewpoint upstairs: the active level follows (and says so)
  await page.click('#btn-walk-outside');
  const levels = await page.evaluate(() => (window as any).__contain3r.editor.store.doc.levels.map((l: any) => l.id));
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.activeLevelId)).toBe(levels[0]);
  expect(await page.evaluate((up) => (window as any).__contain3r3d.goToViewpoint({ id: 'x', name: 'Bedroom', levelId: up, x: -2000, y: 0, yawDeg: 90, pitchDeg: 0 }), levels[1])).toBeNull();
  // run the walk until the walker is upstairs (at most 80 s of simulated time)
  for (let i = 0; i < 8 && (await page.evaluate(() => (window as any).__contain3r.editor.store.activeLevelId)) !== levels[1]; i++) await advance(page, 10);
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.activeLevelId)).toBe(levels[1]);
});
