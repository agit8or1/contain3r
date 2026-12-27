/**
 * Walkthrough controls (directive §5): walk settings (eye height, speed, field of view, look,
 * reduced motion), the touch joystick, a walk start picked in the 2D plan, and mouse look with
 * pointer lock. Offline: any request leaving the machine fails.
 */
import { expect, test, type Page } from '@playwright/test';
import { clickTool } from '../support/toolbar';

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

const vp = (page: Page, f: string) =>
  page.evaluate((expr) => new Function('vp', `return ${expr}`)((window as any).__contain3r3d), f);

function design(extra: Record<string, unknown> = {}) {
  return {
    schema: 'contain3r/design',
    schemaVersion: 4,
    id: 'walk-controls',
    name: 'Walk controls',
    units: 'imperial',
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
    levels: [{ id: 'G', name: 'Ground' }],
    entities: {
      A: { id: 'A', levelId: 'G', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 },
      D: {
        id: 'D',
        levelId: 'G',
        kind: 'opening',
        type: 'door',
        hostId: 'A',
        side: 'N',
        offsetMm: 6096,
        widthMm: 914,
        heightMm: 2032,
        sillMm: 0,
      },
      ...extra,
    },
    spaces: {},
    allowances: {},
  };
}

async function open(page: Page, view: '3d' | 'split' = '3d') {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(
    (json) => (window as any).__contain3r.editor.importFile(json, 'walk.contain3r.json'),
    JSON.stringify(design()),
  );
  await page.click(view === '3d' ? '#view-3d' : '#view-split');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
}

/** Page coordinates of a plan point (mm). */
async function planAt(page: Page, x: number, y: number) {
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

test('walk settings: eye height and field of view apply at once, are kept after a reload, and reset', async ({
  page,
}) => {
  await open(page);
  await page.click('#btn-walk');
  const feet = (await vp(page, 'vp.walker.feet')) / 1000;
  expect(await vp(page, 'vp.camera.position.y')).toBeCloseTo(feet + 1.6, 3);
  expect(await vp(page, 'vp.camera.fov')).toBe(60);
  await page.click('#btn-walk-settings');
  await expect(page.locator('#walk-settings')).toBeVisible();
  await page.locator('#walk-eye').fill('1100');
  expect(await vp(page, 'vp.camera.position.y')).toBeCloseTo(feet + 1.1, 3);
  expect(await vp(page, 'vp.walkParams.heightMm')).toBe(1250);
  await page.locator('#walk-fov').fill('80');
  expect(await vp(page, 'vp.camera.fov')).toBe(80);
  await page.locator('#walk-speed').fill('2');
  expect(await vp(page, 'vp.walkParams.speed')).toBe(2000);
  await page.locator('#walk-look').fill('2');
  await page.check('#walk-invert');
  // orbit keeps its own field of view
  await page.click('#walk-settings button.primary');
  await expect(page.locator('#walk-settings')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#btn-walk')).toHaveAttribute('aria-pressed', 'false');
  expect(await vp(page, 'vp.camera.fov')).toBe(45);
  // kept in this browser
  await page.reload();
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  await page.click('#btn-walk');
  expect(await vp(page, 'vp.camera.position.y')).toBeCloseTo((await vp(page, 'vp.walker.feet')) / 1000 + 1.1, 3);
  expect(await vp(page, 'vp.camera.fov')).toBe(80);
  expect(await vp(page, 'vp.walkSettings')).toMatchObject({
    eyeMm: 1100,
    fovDeg: 80,
    speedMps: 2,
    lookSensitivity: 2,
    invertY: true,
  });
  // invert: dragging the mouse up looks down
  const p0 = await vp(page, 'vp.pitch');
  const box = (await page.locator('#view3d-canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 40, { steps: 4 });
  await page.mouse.up();
  expect(await vp(page, 'vp.pitch')).toBeLessThan(p0 - 0.1);
  await page.click('#btn-walk-settings');
  await page.click('#walk-settings-reset');
  expect(await vp(page, 'vp.walkSettings')).toMatchObject({
    eyeMm: 1600,
    fovDeg: 60,
    speedMps: 1.4,
    lookSensitivity: 1,
    invertY: false,
  });
});

test('reduced motion follows the system setting unless overridden', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.click('#btn-walk');
  expect(await vp(page, 'vp.reducedMotion')).toBe(true);
  expect(await vp(page, 'vp.walkParams.runFactor')).toBe(1);
  await page.click('#btn-walk-settings');
  await page.selectOption('#walk-reduced', 'off');
  expect(await vp(page, 'vp.reducedMotion')).toBe(false);
  expect(await vp(page, 'vp.walkParams.runFactor')).toBeGreaterThan(1);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.selectOption('#walk-reduced', 'on');
  expect(await vp(page, 'vp.reducedMotion')).toBe(true);
});

test('touch joystick: shown on request, dragging it walks, letting go stops', async ({ page }) => {
  await open(page);
  await page.click('#btn-walk');
  await expect(page.locator('#walk-joystick')).toHaveCount(0); // not a touch screen
  await page.click('#btn-walk-settings');
  await page.selectOption('#walk-touch', 'on');
  await page.click('#walk-settings button.primary');
  const stick = page.locator('#walk-joystick');
  await expect(stick).toBeVisible();
  const b = (await stick.boundingBox())!;
  const z0 = await vp(page, '({ x: vp.walker.x, z: vp.walker.z })');
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 60, { steps: 3 });
  expect(await vp(page, 'vp.stick.forward')).toBeCloseTo(1, 3);
  await page
    .waitForFunction(
      (z) => {
        const w = (window as any).__contain3r3d.walker;
        return Math.hypot(w.x - z.x, w.z - z.z) > 200;
      },
      z0,
      { timeout: 10_000 },
    )
    .catch(() => {});
  await page.mouse.up();
  expect(await vp(page, 'vp.stick')).toEqual({ forward: 0, strafe: 0 });
  const z1 = await vp(page, '({ x: vp.walker.x, z: vp.walker.z })');
  expect(Math.hypot(z1.x - z0.x, z1.z - z0.z), JSON.stringify({ z0, z1 })).toBeGreaterThan(200);
});

test('start from plan: a point picked in 2D starts the walk there; no room there starts at the entrance', async ({
  page,
}) => {
  await open(page, 'split');
  await clickTool(page, '#btn-walk-pick');
  await expect(page.locator('.canvas-hint').first()).toContainText('Click where the walk should start');
  let p = await planAt(page, -3000, 200);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#btn-walk')).toHaveAttribute('aria-pressed', 'true');
  const w = await vp(page, 'vp.walker');
  expect(w.feet).toBe(148); // on the container floor
  expect(Math.abs(w.x + 3000)).toBeLessThan(150); // a plan click is as precise as the zoom
  expect(Math.abs(w.z - 200)).toBeLessThan(150);
  expect(await page.evaluate(() => (window as any).__contain3r.editor.ui.tool.kind)).toBe('select');
  // in the steel wall: no room, so the walk starts outside the door
  await page.keyboard.press('Escape');
  await clickTool(page, '#btn-walk-pick');
  p = await planAt(page, 2000, -1219);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#toast')).toContainText('No room to stand');
  const o = await vp(page, 'vp.walker');
  expect(o.feet).toBe(0);
  expect(o.z).toBeLessThan(-1219 - 500);
});

test('mouse look: captures the pointer, the mouse turns the view and a click opens the door ahead', async ({
  page,
}) => {
  await open(page);
  await page.click('#btn-walk'); // starts outside the door, facing it
  await page.click('#btn-mouse-look');
  await page.waitForFunction(() => document.pointerLockElement === (window as any).__contain3r3d.canvas, null, {
    timeout: 5000,
  });
  await expect(page.locator('#btn-mouse-look')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#walk-crosshair')).toBeVisible();
  // walk up to the door
  await page.evaluate(() => {
    const v = (window as any).__contain3r3d;
    v.setNav('walk', 0, { x: 0, y: -2200 });
    v.yaw = Math.PI;
    v.look(0, 0);
  });
  // a click (without moving the mouse, which would turn the view) acts at the centre of the view:
  // the door ahead opens, wherever the pointer was
  await page.mouse.down();
  await page.mouse.up();
  expect(await vp(page, "vp.design.isDoorOpen('D')")).toBe(true);
  // mouse movement turns the view
  const box = (await page.locator('#view3d-canvas').boundingBox())!;
  const y0 = await vp(page, 'vp.yaw');
  await page.mouse.move(box.x + 300, box.y + 20, { steps: 5 });
  expect(await vp(page, 'vp.yaw')).not.toBeCloseTo(y0, 3);
  // Esc releases the mouse and stays in walk mode
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.locator('#btn-mouse-look')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#btn-walk')).toHaveAttribute('aria-pressed', 'true');
});
