/**
 * Phase 3: interactive 3D editing, 2D/3D synchronisation, level isolation, section box,
 * structural overlay and walk mode. Offline: any request leaving the machine fails the test.
 * Test hooks: window.__contain3r = { editor, plan }, __contain3r3d = Viewport3D,
 * __contain3r3di = Interaction3D.
 */
import { expect, test, type Page } from '@playwright/test';
import { largeHome } from '../support/layouts';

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
const ent = async (page: Page, id: string) => (await doc(page)).entities[id];
const selection = (page: Page) => page.evaluate(() => [...(window as any).__contain3r.editor.store.selection]);

function twoBoxes(extra: Record<string, unknown> = {}) {
  return {
    schema: 'contain3r/design',
    schemaVersion: 4,
    id: 'p3-two',
    name: 'Two boxes',
    units: 'imperial',
    createdAt: '2026-12-12T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z',
    levels: [
      { id: 'G', name: 'Ground' },
      { id: 'L2', name: 'Level 2' },
    ],
    entities: {
      A: { id: 'A', levelId: 'G', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 },
      B: { id: 'B', levelId: 'G', kind: 'container', spec: '40hc', cx: 0, cy: 6000, rot: 0 },
      ...extra,
    },
    spaces: {},
    allowances: {},
  };
}

async function open3d(page: Page, design: unknown, view: '3d' | 'split' = '3d') {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate((json) => (window as any).__contain3r.editor.importFile(json, 'test.contain3r.json'), JSON.stringify(design));
  await page.click(view === '3d' ? '#view-3d' : '#view-split');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  // a fixed, repeatable camera: looking down at the design from the south-east
  await page.evaluate(() => {
    const vp = (window as any).__contain3r3d;
    vp.camera.position.set(14, 30, 26);
    vp.controls.target.set(0, 0, 3);
    vp.controls.update();
    vp.renderNow();
  });
}
const screenOf = (page: Page, id: string) => page.evaluate((i) => (window as any).__contain3r3di.screenOf(i), id) as Promise<{ x: number; y: number }>;

test.describe('3D editing', () => {
  test('selecting in 3D selects the same item in 2D and the inspector; empty click clears', async ({ page }) => {
    await open3d(page, twoBoxes());
    const p = await screenOf(page, 'B');
    await page.mouse.click(p.x, p.y);
    expect(await selection(page)).toEqual(['B']);
    await expect(page.locator('#right-panel')).toContainText("40' High Cube");
    await page.click('#view-2d');
    await page.waitForFunction(() => (window as any).__contain3r?.plan);
    expect(await selection(page)).toEqual(['B']);
    await page.click('#view-3d');
    await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
    const c = (await page.locator('#view3d-canvas').boundingBox())!;
    await page.mouse.click(c.x + 30, c.y + c.height - 80); // ground, far from the boxes
    expect(await selection(page)).toEqual([]);
  });

  test('dragging in 3D moves on the floor plane and snaps face-to-face exactly; one undo step', async ({ page }) => {
    await open3d(page, twoBoxes());
    const b = await screenOf(page, 'B');
    const a = await screenOf(page, 'A');
    // drag B most of the way towards A: the object snap closes the remaining gap
    const t = 0.55;
    await page.mouse.move(b.x, b.y);
    await page.mouse.down();
    await page.mouse.move(b.x + (a.x - b.x) * 0.2, b.y + (a.y - b.y) * 0.2, { steps: 4 });
    await page.mouse.move(b.x + (a.x - b.x) * t, b.y + (a.y - b.y) * t, { steps: 8 });
    await page.mouse.up();
    const B = await ent(page, 'B');
    expect(B.cy - 0).toBe(2438); // flush against A (40' HC width 2,438 mm)
    expect(B.cx).toBe(0);
    await page.click('#btn-undo');
    expect((await ent(page, 'B')).cy).toBe(6000);
  });

  test('gizmo: the red arrow moves along plan x only; the ring rotates 90° (undoable)', async ({ page }) => {
    await open3d(page, twoBoxes());
    await page.evaluate(() => (window as any).__contain3r.editor.store.setSelection(['A']));
    await page.waitForFunction(() => (window as any).__contain3r3d.handleScreen('x'));
    const h = (await page.evaluate(() => (window as any).__contain3r3d.handleScreen('x'))) as { x: number; y: number };
    await page.mouse.move(h.x, h.y);
    await page.mouse.down();
    await page.mouse.move(h.x + 60, h.y + 70, { steps: 8 }); // diagonal drag
    await page.mouse.up();
    const A = await ent(page, 'A');
    expect(A.cy).toBe(0);
    expect(Math.abs(A.cx)).toBeGreaterThan(100);
    const r = (await page.evaluate(() => (window as any).__contain3r3d.handleScreen('rotate'))) as { x: number; y: number };
    await page.mouse.click(r.x, r.y);
    expect((await ent(page, 'A')).rot).toBe(90);
    await page.keyboard.press('Control+z');
    expect((await ent(page, 'A')).rot).toBe(0);
  });

  test('editing shortcuts work in 3D: R rotates, Delete removes, Ctrl+Z restores', async ({ page }) => {
    await open3d(page, twoBoxes());
    await page.mouse.click(...(Object.values(await screenOf(page, 'A')) as [number, number]));
    await page.keyboard.press('r');
    expect((await ent(page, 'A')).rot).toBe(90);
    await page.keyboard.press('Delete');
    expect(await ent(page, 'A')).toBeUndefined();
    await page.keyboard.press('Control+z');
    expect(await ent(page, 'A')).toBeDefined();
  });

  test('library items can be dropped into the 3D view on the active level', async ({ page }) => {
    await open3d(page, twoBoxes());
    const c = (await page.locator('#view3d-canvas').boundingBox())!;
    const pal = (await page.locator('#pal-20std').boundingBox())!;
    await page.mouse.move(pal.x + 20, pal.y + 10);
    await page.mouse.down();
    await page.mouse.move(c.x + c.width * 0.3, c.y + c.height * 0.7, { steps: 6 });
    await page.mouse.move(c.x + c.width * 0.32, c.y + c.height * 0.72, { steps: 4 });
    await page.mouse.up();
    const cs = Object.values((await doc(page)).entities).filter((e: any) => e.kind === 'container') as any[];
    expect(cs).toHaveLength(3);
    expect(cs.find((e: any) => e.spec === '20std').levelId).toBe('G');
  });

  test('clicking an item on another level makes that level active', async ({ page }) => {
    await open3d(page, twoBoxes({ U: { id: 'U', levelId: 'L2', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 } }));
    const u = await screenOf(page, 'U');
    await page.mouse.click(u.x, u.y);
    expect(await selection(page)).toEqual(['U']);
    expect(await page.evaluate(() => (window as any).__contain3r.editor.store.activeLevelId)).toBe('L2');
  });
});

test.describe('2D/3D synchronisation', () => {
  test('split view: a 2D drag shows live in 3D before the mouse is released', async ({ page }) => {
    await open3d(page, twoBoxes(), 'split');
    await expect(page.locator('#plan')).toBeVisible();
    const p = (await page.evaluate(() => (window as any).__contain3r.plan.screenOf('B'))) as { x: number; y: number };
    const before = await page.evaluate(() => (window as any).__contain3r3d.design.entityBoxMm('B').min.x);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 80, p.y, { steps: 6 });
    const during = await page.evaluate(() => (window as any).__contain3r3d.design.entityBoxMm('B').min.x);
    expect(during).toBeGreaterThan(before + 500);
    await page.mouse.up();
    const B = await ent(page, 'B');
    const after = await page.evaluate(() => (window as any).__contain3r3d.design.entityBoxMm('B'));
    expect(Math.abs(after.min.x - (B.cx - 6096))).toBeLessThan(1); // 3D box = 2D footprint within 1 mm
  });

  test('3D follows level changes: elevations, reorder and delete', async ({ page }) => {
    await open3d(page, twoBoxes({ U: { id: 'U', levelId: 'L2', kind: 'container', spec: '20std', cx: 0, cy: 0, rot: 0 } }));
    const y = () => page.evaluate(() => (window as any).__contain3r3d.design.entityBoxMm('U').min.y);
    expect(await y()).toBeCloseTo(2896, 0);
    await page.evaluate(() => {
      const st = (window as any).__contain3r.editor.store;
      st.execute({ label: 'spec', recipe: (d: any) => ((d.entities.A.spec = '40std'), (d.entities.B.spec = '40std')) });
    });
    expect(await y()).toBeCloseTo(2591, 0);
  });
});

test.describe('3D view tools', () => {
  test('level isolation: "Ground only" hides the other levels from view and picking', async ({ page }) => {
    await open3d(page, twoBoxes({ U: { id: 'U', levelId: 'L2', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 } }));
    const u = await screenOf(page, 'U');
    await page.selectOption('#levels3d', `activeOnly:${await page.evaluate(() => (window as any).__contain3r.editor.store.activeLevelId)}`); // Ground only
    expect(await page.evaluate(() => (window as any).__contain3r3d.design.isLevelVisible('L2'))).toBe(false);
    await page.mouse.click(u.x, u.y + 40); // now hits A on the ground
    expect(await selection(page)).toEqual(['A']);
    await page.selectOption('#levels3d', 'all');
    expect(await page.evaluate(() => (window as any).__contain3r3d.design.isLevelVisible('L2'))).toBe(true);
  });

  test('section box cuts the model with clipping planes', async ({ page }) => {
    await open3d(page, twoBoxes({ U: { id: 'U', levelId: 'L2', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 } }));
    await page.click('#btn-section');
    await page.locator('#section-top').fill('1.5');
    const planes = await page.evaluate(() => (window as any).__contain3r3d.renderer.clippingPlanes.map((p: any) => [p.normal.y, p.constant]));
    expect(planes).toEqual([[-1, 1.5]]);
    // the upper box is cut away: clicking where it was selects the ground box below
    const u = await screenOf(page, 'U');
    await page.mouse.click(u.x, u.y + 40);
    expect(await selection(page)).toEqual(['A']);
    await page.click('#btn-section');
    expect(await page.evaluate(() => (window as any).__contain3r3d.renderer.clippingPlanes.length)).toBe(0);
  });

  test('structural overlay: legend counts castings and says it is a preliminary screen', async ({ page }) => {
    await open3d(page, largeHome(16));
    await page.click('#btn-structure');
    const legend = page.locator('#structure-legend');
    // the 16-container frame is drawn first: seconds in software WebGL, more under parallel load
    await expect(legend).toContainText('preliminary screen', { timeout: 30_000 });
    await expect(legend).toContainText('not a structural analysis');
    await expect(legend).toContainText('On castings below: 32'); // 8 upper boxes × 4 castings on castings
    await expect(legend).toContainText('need a licensed engineer');
    await page.click('#btn-structure');
    await expect(legend).toHaveCount(0, { timeout: 30_000 });
  });

  test('structure view: each part on or off, remembered, and off from its own box', async ({ page }) => {
    // a small home: every step draws the view again, slow in software WebGL
    await open3d(page, twoBoxes({ U: { id: 'U', levelId: 'L2', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 } }));
    await page.click('#btn-structure');
    const legend = page.locator('#structure-legend');
    await expect(legend).toBeVisible({ timeout: 30_000 });
    const shown = () => page.evaluate(() => (window as any).__contain3r3d.scene.getObjectByName('structure')?.children.filter((o: any) => o.visible).map((o: any) => o.name).sort() ?? null);
    expect(await shown()).toEqual(['castings', 'load-paths', 'support-points', 'wall-removals']);
    await page.uncheck('#structure-castings');
    await expect.poll(shown).toEqual(['load-paths', 'support-points', 'wall-removals']);
    await expect(legend).not.toContainText('On castings below');
    await page.uncheck('#structure-support-points');
    await expect.poll(shown).toEqual(['load-paths', 'wall-removals']);
    await page.click('#btn-structure-off');
    await expect(legend).toHaveCount(0, { timeout: 30_000 });
    expect(await shown()).toBeNull();
    await expect(page.locator('#btn-structure')).toHaveAttribute('aria-pressed', 'false');
    // on again: the parts switched off stay off
    await page.click('#btn-structure');
    await expect(legend).toBeVisible({ timeout: 30_000 });
    await expect.poll(shown).toEqual(['load-paths', 'wall-removals']);
    await page.check('#structure-castings');
    await expect.poll(shown).toEqual(['castings', 'load-paths', 'wall-removals']);
  });

  test('the structure legend sits bottom left, can be dragged, and goes back on a double-click', async ({ page }) => {
    await open3d(page, twoBoxes());
    await page.click('#btn-structure');
    const legend = page.locator('#structure-legend');
    await expect(legend).toBeVisible({ timeout: 30_000 });
    const box = async () => (await legend.boundingBox())!;
    const area = (await page.locator('#view3d-canvas').boundingBox())!;
    const home = await box();
    expect(home.x - area.x).toBeLessThan(20);
    expect(home.y + home.height).toBeGreaterThan(area.y + area.height - 80);
    const hint = (await page.locator('.view3d-hint').boundingBox())!;
    expect(home.y + home.height).toBeLessThanOrEqual(hint.y);
    const drag = async (dx: number, dy: number) => {
      const b = await box();
      await page.mouse.move(b.x + 60, b.y + 15);
      await page.mouse.down();
      await page.mouse.move(b.x + 60 + dx, b.y + 15 + dy, { steps: 4 });
      await page.mouse.up();
    };
    await drag(200, -90);
    await expect.poll(async () => Math.round((await box()).x - home.x)).toBe(200);
    expect(Math.round((await box()).y - home.y)).toBe(-90);
    // it stays inside the view, and its place is remembered when it is switched off and on
    await drag(5000, -5000);
    await expect.poll(async () => (await box()).x + home.width).toBeLessThanOrEqual(area.x + area.width + 1);
    expect((await box()).y).toBeGreaterThanOrEqual(area.y - 1);
    const moved = await box();
    await page.click('#btn-structure');
    await expect(legend).toHaveCount(0, { timeout: 30_000 });
    await page.click('#btn-structure');
    await expect(legend).toBeVisible({ timeout: 30_000 });
    expect(Math.abs((await box()).x - moved.x)).toBeLessThan(2);
    await legend.locator('.legend-title').dblclick();
    await expect.poll(async () => Math.round((await box()).x - home.x)).toBe(0);
  });

  test('walk mode: keys move the camera at eye height; Esc leaves walk mode', async ({ page }) => {
    await open3d(page, twoBoxes());
    await page.click('#btn-walk');
    const y0 = await page.evaluate(() => (window as any).__contain3r3d.camera.position.y);
    expect(y0).toBeCloseTo(1.6, 2);
    const z0 = await page.evaluate(() => (window as any).__contain3r3d.camera.position.clone());
    await page.keyboard.down('w');
    // software WebGL renders few frames per second under parallel load: wait for movement, not a fixed time
    await page
      .waitForFunction(
        (z) => {
          const p = (window as any).__contain3r3d.camera.position;
          return Math.hypot(p.x - z.x, p.z - z.z) > 0.2;
        },
        z0,
        { timeout: 10_000 },
      )
      .catch(() => {});
    await page.keyboard.up('w');
    const z1 = await page.evaluate(() => (window as any).__contain3r3d.camera.position.clone());
    expect(Math.hypot(z1.x - z0.x, z1.z - z0.z), JSON.stringify({ z0, z1 })).toBeGreaterThan(0.2);
    expect(await ent(page, 'A')).toBeDefined(); // 'w' did not reach the editor (wall tool)
    await page.keyboard.press('Escape');
    await expect(page.locator('#btn-walk')).toHaveAttribute('aria-pressed', 'false');
  });

  test('walk mode: a closed door stops the walker; E opens it and the walker steps inside onto the floor', async ({ page }) => {
    const door = { id: 'D', levelId: 'G', kind: 'opening', type: 'door', hostId: 'A', side: 'N', offsetMm: 6096, widthMm: 914, heightMm: 2032, sillMm: 0 };
    await open3d(page, twoBoxes({ D: door }));
    await page.click('#btn-walk');
    await expect(page.locator('#btn-fly')).toHaveAttribute('aria-pressed', 'false');
    // stand 2 m north of the door, facing south (plan +y)
    await page.evaluate(() => {
      const vp = (window as any).__contain3r3d;
      vp.setNav('walk', 0, { x: 0, y: -3200 });
      vp.yaw = Math.PI;
      vp.look(0, 0);
      vp.renderNow();
    });
    const pos = () => page.evaluate(() => ({ ...(window as any).__contain3r3d.walker }));
    expect((await pos()).feet).toBe(0);
    // software WebGL draws a few frames per second, and each frame moves at most 0.25 s: step the
    // viewport's own physics frame at a fixed 60 fps with W held, so the test checks collisions, not frame rate
    const walkFor = (seconds: number) =>
      page.evaluate((secs) => {
        const vp = (window as any).__contain3r3d;
        let t = performance.now();
        vp.walkLast = t;
        vp.walkKeys.add('w');
        for (let i = 0; i < secs * 60; i++) vp.physicsFrame((t += 1000 / 60));
        vp.walkKeys.delete('w');
        for (let i = 0; i < 60; i++) vp.physicsFrame((t += 1000 / 60));
        vp.walkLast = 0;
        vp.renderNow();
      }, seconds);
    // closed: the walker reaches the door and stops in front of it
    await walkFor(3);
    let p = await pos();
    expect(p.z, JSON.stringify(p)).toBeGreaterThan(-1219 - 400);
    expect(p.z, JSON.stringify(p)).toBeLessThan(-1219);
    // E opens the door in reach
    await page.keyboard.press('e');
    expect(await page.evaluate(() => (window as any).__contain3r3d.design.isDoorOpen('D'))).toBe(true);
    await walkFor(1.5);
    p = await pos();
    expect(p.z, JSON.stringify(p)).toBeGreaterThan(-1000); // inside box A
    expect(p.feet).toBe(148); // on the container floor
    expect(await page.evaluate(() => (window as any).__contain3r3d.camera.position.y)).toBeCloseTo((148 + 1600) / 1000, 3);
    // Outside puts the walker back in front of the entrance
    await page.click('#btn-walk-outside');
    p = await pos();
    expect(p.z).toBeLessThan(-1219 - 1000);
    expect(p.feet).toBe(0);
    // walk mode never changes the design
    expect((await doc(page)).entities.D).toEqual(door);
  });

  test('fly mode moves freely and leaves with Esc', async ({ page }) => {
    await open3d(page, twoBoxes());
    await page.click('#btn-fly');
    await expect(page.locator('#btn-fly')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => (window as any).__contain3r3d.walker)).toBeNull();
    await page.keyboard.press('Escape');
    await expect(page.locator('#btn-fly')).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('navigation lock, roof and ceiling toggles, fly (owner request 2026-12-18)', () => {
  test('Lock: drags only orbit, keys cannot move, rotate or delete, no gizmo; clicks still select; kept until unlocked', async ({ page }) => {
    await open3d(page, twoBoxes());
    await page.click('#btn-lock3d');
    await expect(page.locator('#btn-lock3d')).toHaveAttribute('aria-pressed', 'true');
    const b = await screenOf(page, 'B');
    const a = await screenOf(page, 'A');
    await page.mouse.move(b.x, b.y);
    await page.mouse.down();
    await page.mouse.move(b.x + (a.x - b.x) * 0.5, b.y + (a.y - b.y) * 0.5, { steps: 8 });
    await page.mouse.up();
    expect((await ent(page, 'B')).cy).toBe(6000);
    // the camera moved instead (the drag orbited)
    // a click selects
    await page.evaluate(() => {
      const vp = (window as any).__contain3r3d;
      vp.camera.position.set(14, 30, 26);
      vp.controls.target.set(0, 0, 3);
      vp.controls.update();
      vp.renderNow();
    });
    const b2 = await screenOf(page, 'B');
    await page.mouse.click(b2.x, b2.y);
    expect(await selection(page)).toEqual(['B']);
    expect(await page.evaluate(() => (window as any).__contain3r3d.gizmo.visible)).toBe(false);
    await page.focus('#view3d-canvas');
    for (const k of ['ArrowLeft', 'r', 'Delete', 'Control+d']) await page.keyboard.press(k);
    const B = await ent(page, 'B');
    expect([B.cx, B.cy, B.rot]).toEqual([0, 6000, 0]);
    expect(Object.keys((await doc(page)).entities).sort()).toEqual(['A', 'B']);
    // unlock: the gizmo is back and the keyboard moves again
    await page.click('#btn-lock3d');
    await expect(page.locator('#btn-lock3d')).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => (window as any).__contain3r3d.gizmo.visible)).toBe(true);
    await page.focus('#view3d-canvas');
    await page.keyboard.press('ArrowLeft');
    expect((await ent(page, 'B')).cx).toBeLessThan(0);
  });

  test('Roof off and Ceilings off on the toolbar, in orbit and while flying; walking keys never edit', async ({ page }) => {
    await open3d(page, twoBoxes());
    const shown = (bucket: string) =>
      page.evaluate((bk) => {
        const out: boolean[] = [];
        (window as any).__contain3r3d.design.root.traverse((o: any) => o.userData.bucket === bk && o.count !== 0 && out.push(o.visible));
        return out;
      }, bucket);
    expect((await shown('roof')).every(Boolean)).toBe(true);
    await page.click('#btn-roof-off');
    await expect(page.locator('#btn-roof-off')).toHaveAttribute('aria-pressed', 'true');
    expect((await shown('roof')).some(Boolean)).toBe(false);
    expect((await shown('ceiling')).every(Boolean)).toBe(true);
    await page.click('#btn-fly');
    await page.click('#btn-ceiling-off');
    expect((await shown('ceiling')).some(Boolean)).toBe(false);
    // fly: look straight down and fly forward = descend; the wheel sets the speed
    const y = await page.evaluate(() => {
      const vp = (window as any).__contain3r3d;
      vp.camera.position.set(0, 20, 3);
      vp.look(0, 1e6);
      const pitch = vp.pitch;
      vp.walkKeys.add('w');
      let t = performance.now();
      vp.walkLast = t;
      for (let i = 0; i < 60; i++) vp.flyStep((t += 1000 / 60));
      vp.walkKeys.clear();
      // let go: it glides to a stop
      for (let i = 0; i < 240; i++) {
        vp.walkLast ||= t;
        vp.flyStep((t += 1000 / 60));
      }
      return { pitch, y: vp.camera.position.y, x: vp.camera.position.x, stopped: vp.flyVel.every((v: number) => v === 0) };
    });
    expect(y.pitch).toBeLessThan(-1.55);
    expect(y.y).toBeLessThan(19);
    expect(Math.abs(y.x)).toBeLessThan(0.05);
    expect(y.stopped).toBe(true);
    const c = (await page.locator('#view3d-canvas').boundingBox())!;
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    await page.mouse.wheel(0, -100);
    expect(await page.evaluate(() => (window as any).__contain3r3d.flySpeedMul)).toBeCloseTo(1.25, 6);
    // while flying, R and Delete do nothing to the selection
    await page.evaluate(() => (window as any).__contain3r.editor.store.setSelection(['A']));
    await page.keyboard.press('r');
    await page.keyboard.press('Delete');
    expect((await ent(page, 'A')).rot).toBe(0);
    expect(Object.keys((await doc(page)).entities).sort()).toEqual(['A', 'B']);
  });
});
