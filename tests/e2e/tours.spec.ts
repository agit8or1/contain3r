/**
 * Automatic walkthroughs (3D directive §8) in the demonstration home: double-click to walk,
 * saved viewpoints, a two-stop tour up the interior stair and back out (doors on the way open),
 * pause and resume, an unreachable viewpoint rejected, and the viewpoints and tour saved in the
 * design. Time is fast-forwarded through the viewport's own physics frames. Offline.
 */
import { expect as baseExpect, test, type Page } from '@playwright/test';

// Detailed 3D (corrugation, hardware) drawn in software WebGL next to other parallel workers:
// give waits and tests more time. The assertions are unchanged.
const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 180_000 });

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
const pos = (page: Page) => page.evaluate(() => ({ ...(window as any).__contain3r3d.walker }));

/** Run the viewport's frames for `seconds` of simulated time; returns the highest feet seen. */
const advance = (page: Page, seconds: number) =>
  page.evaluate((secs) => {
    const vp = (window as any).__contain3r3d;
    let t = performance.now();
    vp.walkLast = t;
    let top = vp.walker?.feet ?? 0;
    for (let i = 0; i < secs * 60; i++) {
      vp.walkLast ||= t;
      vp.physicsFrame((t += 1000 / 60));
      top = Math.max(top, vp.walker?.feet ?? 0);
    }
    vp.renderNow();
    return top;
  }, seconds);

async function openDemo(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-file-menu');
  await page.click('#menu-samples');
  await page.click('#sample-demonstration-home');
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  await page.click('#btn-walk');
}

async function saveView(page: Page, name: string) {
  await page.fill('#viewpoint-name', name);
  await page.click('#btn-save-viewpoint');
  await expect(page.locator('#viewpoint-list li', { hasText: '' }).locator(`input.vp-name[value="${name}"]`)).toHaveCount(1);
}

test('double-click the ground to walk there along a planned route', async ({ page }) => {
  await openDemo(page);
  // look west along the front of the house, a little down; walk to a ground point 4 m ahead
  await page.evaluate(() => {
    const vp = (window as any).__contain3r3d;
    vp.yaw = Math.PI / 2;
    vp.pitch = -0.35;
    vp.look(0, 0);
    vp.renderNow();
  });
  const start = await pos(page);
  const target = { x: start.x - 4000, z: start.z - 300 };
  const px = await page.evaluate(({ x, z }) => {
    const vp = (window as any).__contain3r3d;
    vp.camera.updateMatrixWorld();
    const v = vp.camera.position.clone().set(x / 1000, 0, z / 1000).project(vp.camera);
    const r = vp.canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, target);
  await page.mouse.dblclick(px.x, px.y);
  await expect(page.locator('#autowalk-bar')).toBeVisible();
  await expect(page.locator('#autowalk-label')).toContainText('Walking there');
  expect(await page.evaluate(() => !!(window as any).__contain3r3d.scene.getObjectByName('walk-route'))).toBe(true);
  await advance(page, 6);
  await expect(page.locator('#autowalk-bar')).toHaveCount(0);
  const p = await pos(page);
  expect(Math.hypot(p.x - target.x, p.z - target.z), JSON.stringify(p)).toBeLessThan(400);
  expect(await page.evaluate(() => !!(window as any).__contain3r3d.scene.getObjectByName('walk-route'))).toBe(false); // gone when done
});

test('viewpoints and a tour up the stair and back out, with pause, resume and a rejected stop', async ({ page }) => {
  test.setTimeout(240_000);
  await openDemo(page);
  await page.click('#btn-tours');
  await expect(page.locator('#tours-panel')).toBeVisible();
  // typing a name does not walk (W, A, S, D, G, E stay in the field)
  await page.fill('#viewpoint-name', 'Wages');
  await page.locator('#viewpoint-name').press('d');
  expect((await pos(page)).vx).toBe(0);
  await saveView(page, 'Front');
  // stand in the upper bedroom and look west; save it
  await page.evaluate(() => {
    const vp = (window as any).__contain3r3d;
    vp.setNav('walk', 2896, { x: -2000, y: 0 });
    vp.yaw = Math.PI / 2;
    vp.look(0, 0);
  });
  expect((await pos(page)).feet).toBe(2896 + 148);
  await saveView(page, 'Bedroom');
  // the strip between the bed, its nightstand and the wall: one can stand there but not walk in
  await page.evaluate(() => (window as any).__contain3r3d.setNav('walk', 2896, { x: -5640, y: -100 }));
  await saveView(page, 'Pocket');
  await page.click('#btn-walk-outside');
  let d = await doc(page);
  expect(d.walkthrough.viewpoints.map((v: any) => v.name)).toEqual(['Front', 'Bedroom', 'Pocket']);
  const bed = d.walkthrough.viewpoints[1];
  expect(bed.levelId).toBe(d.levels[1].id);
  expect(bed.yawDeg).toBe(90);

  // the pocket is rejected, the walker does not move
  const before = await pos(page);
  await page.locator('#viewpoint-list li', { has: page.locator('input[value="Pocket"]') }).getByRole('button', { name: 'Go' }).click();
  await expect(page.locator('#toast')).toContainText('Cannot walk there: there is no way to walk there');
  await expect(page.locator('#autowalk-bar')).toHaveCount(0);
  expect(await pos(page)).toEqual(before);

  // a tour: Bedroom then Front, waiting a second at each
  const row = (n: string) => page.locator('#viewpoint-list li', { has: page.locator(`input[value="${n}"]`) });
  await row('Bedroom').locator('input[type=checkbox]').check();
  await row('Front').locator('input[type=checkbox]').check();
  await page.fill('#tour-name', 'Upstairs and out');
  await page.fill('#tour-dwell', '1');
  await page.click('#btn-save-tour');
  d = await doc(page);
  expect(d.walkthrough.tours).toEqual([
    {
      id: expect.any(String),
      name: 'Upstairs and out',
      stops: [
        { viewpointId: bed.id, dwellS: 1 },
        { viewpointId: d.walkthrough.viewpoints[0].id, dwellS: 1 },
      ],
    },
  ]);
  // a tour with the pocket in it never starts
  await row('Pocket').locator('input[type=checkbox]').check();
  await page.click('#btn-save-tour');
  await page.locator('#tour-list li').nth(1).getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('#toast')).toContainText('Tour not started: Pocket');
  await expect(page.locator('#autowalk-bar')).toHaveCount(0);

  await page.locator('#tour-list li').first().getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('#tours-panel')).toHaveCount(0);
  await expect(page.locator('#autowalk-label')).toContainText('Upstairs and out: Bedroom (1 of 2)');
  // the front door on the route was opened for the walk
  expect(await page.evaluate(() => (window as any).__contain3r3d.design.openDoorIds().size)).toBeGreaterThan(0);
  await advance(page, 2);
  await page.click('#autowalk-pause');
  await expect(page.locator('#autowalk-label')).toContainText('Paused');
  const held = await pos(page);
  await advance(page, 2);
  const still = await pos(page);
  expect(Math.hypot(still.x - held.x, still.z - held.z)).toBeLessThan(150); // it stops (it may slide to a halt)
  await page.click('#autowalk-resume');
  const top = await advance(page, 25);
  // up the stair to the bedroom, a look west, then back out to the front
  expect(top).toBeGreaterThanOrEqual(2896 + 148); // the upper floor (door thresholds are a little higher)
  expect(top).toBeLessThan(2896 + 300);
  await advance(page, 25);
  await expect(page.locator('#autowalk-bar')).toHaveCount(0);
  const end = await pos(page);
  const front = d.walkthrough.viewpoints[0];
  expect(Math.hypot(end.x - front.x, end.z - front.y), JSON.stringify(end)).toBeLessThan(400);
  expect(end.feet).toBe(0);
});

test('walking keys pause a tour', async ({ page }) => {
  await openDemo(page);
  await page.click('#btn-tours');
  await page.evaluate(() => (window as any).__contain3r3d.setNav('walk', 0, { x: 300, y: 2400 }));
  await saveView(page, 'Living');
  await page.click('#btn-walk-outside');
  await page.locator('#viewpoint-list li').getByRole('button', { name: 'Go' }).click();
  await expect(page.locator('#autowalk-bar')).toBeVisible();
  await page.locator('#view3d-canvas').focus();
  await page.keyboard.down('s');
  await page.keyboard.up('s');
  await expect(page.locator('#autowalk-label')).toContainText('Paused');
  await page.click('#autowalk-stop');
  await expect(page.locator('#autowalk-bar')).toHaveCount(0);
});
