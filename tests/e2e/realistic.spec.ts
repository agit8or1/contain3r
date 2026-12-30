/**
 * Realistic renderer (realistic-renderer directive §4, §5, §7, §10, §13): the Design / Realistic /
 * Presentation switch, the lighting panel, vendored textures and sky served from the app (never
 * the internet), and finishes chosen in the inspector, drawn at once and undoable. Offline.
 */
import { expect as baseExpect, test, type Page } from '@playwright/test';
import { clickTool, expectStyle, pickStyle } from '../support/toolbar';

const expect = baseExpect.configure({ timeout: 30_000 });
/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';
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

async function openDemo(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-file-menu');
  await page.click('#menu-samples');
  await page.click('#sample-demonstration-home');
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
}
const vpState = (page: Page) =>
  page.evaluate(() => {
    const vp = (window as any).__contain3r3d;
    return { cfg: vp.modeCfg, quality: vp.quality, env: !!vp.scene.environment, tex: { ...vp.textures.status }, exposure: vp.renderer.toneMappingExposure, sunY: vp.sun.position.y - vp.sun.target.position.y };
  });
const meshKeys = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    (window as any).__contain3r3d.design.root.traverse((o: any) => o.isInstancedMesh && o.count && out.push(o.userData.key));
    return out;
  });

test('modes, lighting and vendored assets: textures and the sky load from the app; the design never changes', async ({ page }) => {
  // Presentation at High in software WebGL (occlusion) draws slowly
  test.setTimeout(400_000);
  const asked: string[] = [];
  page.on('request', (r) => /\/assets\//.test(r.url()) && asked.push(r.url()));
  await openDemo(page);
  const doc0 = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));
  // software WebGL: Auto picks Low (no textures); High turns them on
  expect((await vpState(page)).quality).toBe('low');
  await page.click('#btn-lighting');
  await page.selectOption('#render-quality', 'high');
  await expect.poll(async () => (await vpState(page)).env, { timeout: 90_000 }).toBe(true);
  await expect.poll(async () => {
    const t = (await vpState(page)).tex;
    return t.requested > 5 && t.loaded === t.requested && t.failed === 0;
  }, { timeout: 90_000 }).toBe(true);
  expect(asked.every((u) => u.startsWith('http://127.0.0.1') && /\/apps\/web\/assets\/(textures|hdri|models|thumbs)\//.test(u))).toBe(true);
  expect(asked.some((u) => u.endsWith('.hdr'))).toBe(true);
  // furniture models for the types in the design, from the app's own server
  await expect.poll(async () => page.evaluate(() => (window as any).__contain3r3d.design.modelTypes.length)).toBeGreaterThan(3);
  expect(asked.some((u) => u.endsWith('.glb'))).toBe(true);
  let s = await vpState(page);
  expect(s.cfg.textures && s.cfg.environmentMap && s.cfg.gizmos).toBe(true);

  // lighting: evening sun is lower; exposure follows the slider
  const noonY = s.sunY;
  await page.selectOption('#render-sun-from', 'time');
  await page.locator('#render-time').fill('18');
  await expect.poll(async () => (await vpState(page)).sunY).toBeLessThan(noonY);
  await page.locator('#render-exposure').fill('1.5');
  await expect.poll(async () => (await vpState(page)).exposure).toBeCloseTo(1.5, 5);

  // Design: flat, no environment; Presentation: no gizmos
  await pickStyle(page, 'design');
  s = await vpState(page);
  expect(s.cfg.textures || s.env).toBe(false);
  await pickStyle(page, 'presentation');
  s = await vpState(page);
  expect(s.cfg.gizmos).toBe(false);
  await page.evaluate(() => {
    const st = (window as any).__contain3r.editor.store;
    st.setSelection([(Object.values(st.doc.entities) as any[]).find((e) => e.kind === 'container').id]);
  });
  expect(await page.evaluate(() => (window as any).__contain3r3d.gizmo.visible)).toBe(false);

  // kept after a reload; the design itself never changed
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc))).toBe(doc0);
  await page.reload();
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  await expectStyle(page, 'Presentation');
  expect(await page.evaluate(() => (window as any).__contain3r.editor.ui.settings.render.timeOfDay)).toBe(18);
});

test('finishes: chosen in the inspector, drawn at once, saved in the design, undoable (quantities: editor-core finishes.test)', async ({ page }) => {
  await openDemo(page);
  const id = await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    const c = Object.values(ed.store.doc.entities).find((e: any) => e.kind === 'container') as any;
    ed.store.setSelection([c.id]);
    return c.id as string;
  });
  await expect(page.locator('#finishes')).toBeVisible();
  await page.selectOption('#finish-exterior', 'brick');
  await expect.poll(() => meshKeys(page)).toContain('container|corrugated@brick');
  expect(await page.evaluate((i) => (window as any).__contain3r.editor.store.doc.entities[i].finishes, id)).toEqual({ exterior: { id: 'brick' } });
  // a paintable finish shows a colour picker
  await expect(page.locator('#finish-ceiling-color')).toHaveCount(0);
  await page.selectOption('#finish-ceiling', 'drywall-painted');
  await expect(page.locator('#finish-ceiling-color')).toBeVisible();
  await page.locator('#finish-ceiling-color').fill('#336699');
  expect(await page.evaluate((i) => (window as any).__contain3r.editor.store.doc.entities[i].finishes.ceiling, id)).toEqual({ id: 'drywall-painted', color: '#336699' });
  // undo three times: back to the default finishes and plain meshes
  for (let i = 0; i < 3; i++) await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await page.evaluate((i) => (window as any).__contain3r.editor.store.doc.entities[i].finishes, id)).toBeUndefined();
  // (site items keep their own defaults: asphalt driveway, paving-stone walkway, vinyl pickets)
  await expect.poll(async () => (await meshKeys(page)).some((k) => k.includes('@') && !/^(paving|fence)/.test(k))).toBe(false);
});

test('material browser: swatches from the vendored maps, grouped and searchable; a pick is one undo step', async ({ page }) => {
  const swatches: string[] = [];
  page.on('response', (r) => /\/assets\/textures\/[^/]+\/color\.jpg$/.test(r.url()) && r.status() === 200 && swatches.push(r.url()));
  await openDemo(page);
  const id = await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    const c = Object.values(ed.store.doc.entities).find((e: any) => e.kind === 'container' && !e.finishes) as any;
    ed.store.setSelection([c.id]);
    return c.id as string;
  });
  const fin = () => page.evaluate((i) => (window as any).__contain3r.editor.store.doc.entities[i].finishes, id);
  await page.click('#finish-exterior-browse');
  const br = page.locator('#finish-exterior-browser');
  await expect(br).toBeVisible();
  await expect(br.locator('input[type=search]')).toBeFocused();
  // every exterior finish plus Default, grouped by category; Default is the current one
  const offered = await br.locator('.mb-tile').count();
  expect(offered).toBeGreaterThan(10);
  await expect(br.locator('[data-finish=""]')).toHaveAttribute('aria-pressed', 'true');
  await expect(br.getByRole('group', { name: 'Exterior' })).toBeVisible();
  // textured swatches show the colour maps, loaded from this server
  await expect.poll(() => swatches.some((u) => u.endsWith('/textures/brick/color.jpg'))).toBe(true);
  // search narrows the list; digits typed there are not camera keys
  await br.locator('input[type=search]').fill('brick');
  await expect(br.locator('.mb-tile')).toHaveCount(2);
  await br.locator('[data-finish="brick"]').click();
  await expect(br).toHaveCount(0);
  await expect(page.locator('#finish-exterior-browse')).toBeFocused();
  expect(await fin()).toEqual({ exterior: { id: 'brick' } });
  await expect(page.locator('#finish-exterior')).toHaveValue('brick');
  await expect.poll(() => meshKeys(page)).toContain('container|corrugated@brick');
  // the chosen one is marked; Escape closes without a change
  await page.click('#finish-exterior-browse');
  await expect(br.locator('[data-finish="brick"]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(br).toHaveCount(0);
  expect(await fin()).toEqual({ exterior: { id: 'brick' } });
  // a paintable finish: the swatch is tinted with its colour, and the colour picker appears
  await page.click('#finish-exterior-browse');
  const stucco = br.locator('[data-finish="stucco"] .mb-swatch');
  expect(await stucco.evaluate((el) => getComputedStyle(el).backgroundBlendMode)).toContain('multiply');
  await br.locator('[data-finish="stucco"]').click();
  await expect(page.locator('#finish-exterior-color')).toBeVisible();
  // Default clears it; each pick was one undo step
  await page.click('#finish-exterior-browse');
  await br.locator('[data-finish=""]').click();
  expect(await fin()).toBeUndefined();
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await fin()).toEqual({ exterior: { id: 'stucco' } });
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await fin()).toEqual({ exterior: { id: 'brick' } });
});

test('cameras: preset views animate and frame the design, fit selection, high-resolution image without handles', async ({ page }) => {
  await openDemo(page);
  const cam = () =>
    page.evaluate(() => {
      const vp = (window as any).__contain3r3d;
      const p = vp.camera.position;
      const t = vp.controls.target;
      return { moving: vp.cameraMoving, p: [p.x, p.y, p.z], t: [t.x, t.y, t.z] };
    });
  await clickTool(page, '#btn-view');
  await page.click('#camera-top');
  await expect.poll(async () => (await cam()).moving).toBe(false);
  let c = await cam();
  expect(c.p[1] - c.t[1]).toBeGreaterThan(10); // above
  expect(Math.abs(c.p[0] - c.t[0])).toBeLessThan(0.5);
  await page.click('#camera-front');
  await expect.poll(async () => (await cam()).moving).toBe(false);
  c = await cam();
  expect(c.p[2] - c.t[2]).toBeGreaterThan(10); // from the south (+z)
  const far = Math.hypot(c.p[0] - c.t[0], c.p[1] - c.t[1], c.p[2] - c.t[2]);
  // fit one container: closer than the whole design
  await page.evaluate(() => {
    const st = (window as any).__contain3r.editor.store;
    st.setSelection([(Object.values(st.doc.entities) as any[]).find((e) => e.kind === 'container').id]);
  });
  await page.click('#camera-fit-selection');
  await expect.poll(async () => (await cam()).moving).toBe(false);
  c = await cam();
  expect(Math.hypot(c.p[0] - c.t[0], c.p[1] - c.t[1], c.p[2] - c.t[2])).toBeLessThan(far);
  // 2× image: a PNG twice the canvas size; the move handles are back afterwards
  const size = await page.evaluate(() => {
    const cv = (window as any).__contain3r3d.renderer.domElement as HTMLCanvasElement;
    return [cv.clientWidth, cv.clientHeight];
  });
  const gizmo0 = await page.evaluate(() => (window as any).__contain3r3d.gizmo.visible);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#camera-shot')]);
  expect(dl.suggestedFilename()).toMatch(new RegExp(`-3d-${size[0]! * 2}x${size[1]! * 2}\\.png$`));
  const buf = await (await dl.createReadStream()).toArray();
  const png = Buffer.concat(buf);
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect(png.readUInt32BE(16)).toBe(size[0]! * 2);
  expect(await page.evaluate(() => (window as any).__contain3r3d.gizmo.visible)).toBe(gizmo0);
});

test('camera keys: 4–9 choose the preset views where a 3D view is shown, Shift+F frames the selection; the plan ignores them', async ({ page }) => {
  await openDemo(page);
  const cam = () =>
    page.evaluate(() => {
      const vp = (window as any).__contain3r3d;
      const p = vp.camera.position;
      const t = vp.controls.target;
      return { moving: vp.cameraMoving, preset: vp.lastPreset as string, d: [p.x - t.x, p.y - t.y, p.z - t.z] as [number, number, number] };
    });
  const settle = () => expect.poll(async () => (await cam()).moving).toBe(false);
  const doc0 = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));
  await page.keyboard.press('5');
  await settle();
  let c = await cam();
  expect(c.preset).toBe('top');
  expect(c.d[1]).toBeGreaterThan(10);
  expect(Math.abs(c.d[0])).toBeLessThan(0.5);
  await page.keyboard.press('7');
  await settle();
  c = await cam();
  expect(c.preset).toBe('back');
  expect(c.d[2]).toBeLessThan(-10); // from the north (−z)
  await page.keyboard.press('9');
  await settle();
  c = await cam();
  expect(c.preset).toBe('right');
  expect(c.d[0]).toBeGreaterThan(10); // from the east (+x)
  const far = Math.hypot(...c.d);
  await page.evaluate(() => {
    const st = (window as any).__contain3r.editor.store;
    st.setSelection([(Object.values(st.doc.entities) as any[]).find((e) => e.kind === 'container').id]);
  });
  await page.keyboard.press('Shift+F');
  await settle();
  expect(Math.hypot(...(await cam()).d)).toBeLessThan(far);
  // the keys only move the camera
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc))).toBe(doc0);
  // in the plan alone the digits do nothing to the 3D camera
  await page.keyboard.press('1');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.ui.view)).toBe('2d');
  await page.keyboard.press('6');
  await page.keyboard.press('2');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.ui.view)).toBe('3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  expect(await page.evaluate(() => (window as any).__contain3r3d.lastPreset)).not.toBe('front');
  // the help lists them
  await page.keyboard.press('?');
  await expect(page.locator('#help-modal')).toContainText('front (south) / back (north)');
});

test('doors: cargo doors and room doors swing open and shut from the View panel; view only, the design never changes', async ({ page }) => {
  await openDemo(page);
  const doc0 = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));
  const st = () =>
    page.evaluate(() => {
      const vp = (window as any).__contain3r3d;
      const cargo: string[] = vp.cargoDoorIds();
      const rooms: string[] = vp.hostedDoorIds();
      return { cargo: cargo.length, cargoOpen: cargo.filter((id) => vp.design.isDoorOpen(id)).length, rooms: rooms.length, roomsOpen: rooms.filter((id) => vp.design.isDoorOpen(id)).length, moving: vp.design.doorsMoving };
    });
  const s0 = await st();
  expect(s0.cargo).toBeGreaterThan(0);
  expect(s0.cargoOpen).toBe(0);
  await clickTool(page, '#btn-view');
  // clicked and read in one tick (software WebGL frames are slow): the leaves start to swing
  expect(await page.evaluate(() => ((document.getElementById('doors-cargo-open') as HTMLButtonElement).click(), (window as any).__contain3r3d.design.doorsMoving))).toBe(true);
  let s = await st();
  expect(s.cargoOpen).toBe(s.cargo);
  await expect.poll(async () => (await st()).moving, { timeout: 60_000 }).toBe(false);
  if (s0.rooms) {
    await page.click('#doors-all-open');
    await expect.poll(async () => (await st()).roomsOpen).toBe(s0.rooms);
    await page.click('#doors-all-shut');
    await expect.poll(async () => (await st()).roomsOpen).toBe(0);
  }
  await page.click('#doors-cargo-shut');
  s = await st();
  expect(s.cargoOpen).toBe(0);
  await expect.poll(async () => (await st()).moving, { timeout: 60_000 }).toBe(false);
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc))).toBe(doc0);
});

test('ambient occlusion: Realistic and Presentation at High draw through the occlusion pass; the setting and see-through walls turn it off', async ({ page }) => {
  await openDemo(page);
  // plain surroundings: trees make every software-drawn frame take seconds and are not what is tested
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.setSettings({ render: { ...ed.ui.settings.render, surroundings: 'studio' } });
  });
  const doc0 = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));
  const ao = () => page.evaluate(() => (window as any).__contain3r3d.aoActive as boolean);
  // draw one frame now and measure it in the same task (the drawing buffer is not preserved)
  const frame = () =>
    page.evaluate(() => {
      const vp = (window as any).__contain3r3d;
      vp.renderNow();
      const src = vp.renderer.domElement as HTMLCanvasElement;
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 90;
      const g = c.getContext('2d')!;
      g.drawImage(src, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      let sq = 0;
      const n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) {
        const l = 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!;
        sum += l;
        sq += l * l;
      }
      const mean = sum / n;
      return { mean, sd: Math.sqrt(Math.max(0, sq / n - mean * mean)) };
    });
  // software WebGL: Auto is Low, where the pass is never used
  expect(await ao()).toBe(false);
  await page.click('#btn-lighting');
  await page.selectOption('#render-quality', 'high');
  await pickStyle(page, 'realistic');
  expect(await ao()).toBe(true); // Realistic at High too
  await pickStyle(page, 'presentation');
  await expect.poll(ao).toBe(true);
  const withAo = await frame();
  // a real picture, not a blank or black target
  expect(withAo.mean).toBeGreaterThan(20);
  expect(withAo.sd).toBeGreaterThan(5);
  // the setting turns it off; occlusion only darkens
  await page.locator('#render-ao').uncheck();
  await expect.poll(ao).toBe(false);
  const without = await frame();
  expect(withAo.mean).toBeLessThanOrEqual(without.mean + 0.5);
  await page.locator('#render-ao').check();
  await expect.poll(ao).toBe(true);
  // see-through walls: off (it would shade what is seen through a wall)
  await clickTool(page, '#btn-view');
  await page.locator('#view-wall-opacity').fill('0.5');
  await expect.poll(ao).toBe(false);
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc))).toBe(doc0);
});

test('distance level of detail: far containers turn to boxes as the camera leaves and come back as it returns; view only', async ({ page }) => {
  await openDemo(page);
  const doc0 = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));
  const st = () => page.evaluate(() => (window as any).__contain3r3d.stats() as { far: number; instances: number; objects: number });
  const moveTo = (k: number) =>
    page.evaluate((k) => {
      const vp = (window as any).__contain3r3d;
      const t = vp.controls.target;
      const dir = vp.camera.position.clone().sub(t).normalize();
      vp.camera.position.copy(t).addScaledVector(dir, k);
      vp.controls.update();
      vp.requestRender();
    }, k);
  await expect.poll(async () => (await st()).objects).toBeGreaterThan(0);
  const near = await st();
  await moveTo(2000);
  await expect.poll(async () => (await st()).far, { timeout: 60_000 }).toBeGreaterThan(0);
  // corrugation, castings, bars and opening hardware are gone: far fewer instances (redrawn at
  // most 60 items a frame, so under load the count takes a few frames to settle)
  await expect.poll(async () => (await st()).instances, { timeout: 60_000 }).toBeLessThan(near.instances / 2);
  const far = await st();
  expect(far.objects).toBe(near.objects);
  await moveTo(5);
  await expect.poll(async () => (await st()).far, { timeout: 60_000 }).toBeLessThan(far.far);
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc))).toBe(doc0);
});

test('furnishings and light fixtures: procedural models for beds, kitchen and bath; ceiling fixtures that glow but cast no light; view only', async ({ page }) => {
  await openDemo(page);
  const doc0 = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));
  const info = () => page.evaluate(() => (window as any).__contain3r3d.lightInfo());
  // Low (software WebGL default): no textures, so no models and no fixtures
  expect(await info()).toEqual({ fixtures: 0 });
  await page.click('#btn-lighting');
  await page.selectOption('#render-quality', 'high');
  // procedural models (built in code, nothing fetched) for the types without a vendored model
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r3d.models.status.procedural), { timeout: 90_000 }).toBeGreaterThan(5);
  const types: string[] = await page.evaluate(() => (window as any).__contain3r3d.design.modelTypes);
  for (const t of ['bedQueen', 'fridge', 'stove', 'toilet', 'bathtub', 'vanity']) expect(types).toContain(t);
  const keys = await meshKeys(page);
  expect(keys.some((k) => k.startsWith('furniture|model:toilet:'))).toBe(true);
  // ceiling fixtures in every container; no interior point lights (unshadowed, they lit the
  // neighbouring rooms through the walls)
  const i1 = await info();
  expect(i1.fixtures).toBeGreaterThan(10);
  expect(await page.evaluate(() => {
    let n = 0;
    (window as any).__contain3r3d.scene.traverse((o: any) => (n += o.isPointLight ? 1 : 0));
    return n;
  })).toBe(0);
  // the setting dims the fixtures' glow; they stay drawn
  await page.uncheck('#render-interior-lights');
  await expect.poll(async () => (await info()).fixtures).toBe(i1.fixtures);
  await page.check('#render-interior-lights');
  // Design mode: boxes, no fixtures
  await pickStyle(page, 'design');
  await expect.poll(async () => (await info()).fixtures).toBe(0);
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc))).toBe(doc0);
});

test('site and landscaping: placed from the library, drawn in plan and 3D (models in Realistic), never a quantity', async ({ page }) => {
  test.setTimeout(300_000);
  await openDemo(page);
  const doc0 = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));
  const lines = () => page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.derived.takeoff.lines));
  const lines0 = await lines();
  // the demonstration home has landscaping: paving and fences drawn from parts even at Low
  const keys0 = await meshKeys(page);
  expect(keys0.some((k) => k.startsWith('paving'))).toBe(true);
  expect(keys0.some((k) => k.startsWith('fence'))).toBe(true);
  expect(keys0.some((k) => k === 'site')).toBe(true);
  // Realistic at High: trees, shrubs, beds and post lights get their models (built in code)
  await page.click('#btn-lighting');
  await page.selectOption('#render-quality', 'high');
  await expect.poll(async () => (await meshKeys(page)).some((k) => k.startsWith('site|model:treeShade:')), { timeout: 120_000 }).toBe(true);
  const types: string[] = await page.evaluate(() => (window as any).__contain3r3d.design.modelTypes);
  for (const t of ['treeShade', 'treePalm', 'treeConifer', 'shrub', 'hedge', 'gardenBed', 'postLight']) expect(types).toContain(t);
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc))).toBe(doc0);
  // placed from the library onto the plan: the inspector says it is drawn only; no takeoff line
  await page.click('#view-2d');
  await page.click('#tab-outdoor');
  await expect(page.locator('#site-catalog')).toBeVisible();
  const ids0: string[] = await page.evaluate(() => Object.keys((window as any).__contain3r.editor.store.doc.entities));
  const pb = (await page.locator('#plan').boundingBox())!;
  await page.locator('#pal-treePalm').scrollIntoViewIfNeeded();
  const b = (await page.locator('#pal-treePalm').boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + 10);
  await page.mouse.down();
  await page.mouse.move(pb.x + 120, pb.y + pb.height - 160, { steps: 5 });
  await page.mouse.move(pb.x + 100, pb.y + pb.height - 140, { steps: 5 });
  await page.mouse.up();
  const id = await page.evaluate((before) => Object.keys((window as any).__contain3r.editor.store.doc.entities).find((k) => !before.includes(k)), ids0) as string;
  expect(await page.evaluate((i) => (window as any).__contain3r.editor.store.doc.entities[i].type, id)).toBe('treePalm');
  await page.evaluate((i) => (window as any).__contain3r.editor.store.setSelection([i]), id);
  await expect(page.locator('#prop-type option')).toHaveCount(12);
  await expect(page.getByText('not a takeoff quantity')).toBeVisible();
  expect(await lines()).toBe(lines0);
});

test('sun from place, date and clock: worked out, said in words, north from the building site, kept after a reload', async ({ page }) => {
  await openDemo(page);
  await page.click('#btn-lighting');
  await page.selectOption('#render-sun-from', 'place');
  await page.fill('#render-lat', '40.7');
  await page.fill('#render-lon', '-74');
  await page.fill('#render-utc', '-5');
  await page.fill('#render-date', '2027-12-21');
  await page.locator('#render-clock').fill('12');
  await expect(page.locator('#render-sun-now')).toHaveText(/Sun 26° high in the south \(18\d° from true north\)\. Rises 7:1\d, sets 16:3\d\./);
  const noon = (await vpState(page)).sunY;
  await page.fill('#render-date', '2027-06-21');
  await expect.poll(async () => (await vpState(page)).sunY).toBeGreaterThan(noon);
  // half a number, or one that no place has, changes nothing
  await page.fill('#render-lat', '140');
  await expect(page.locator('#render-lat')).toHaveAttribute('aria-invalid', 'true');
  expect(await page.evaluate(() => (window as any).__contain3r.editor.ui.settings.render.sunLatitudeDeg)).toBe(40.7);
  await page.locator('#render-lat').blur();
  await expect(page.locator('#render-lat')).toHaveValue('40.7');
  await page.locator('#render-clock').fill('23');
  await expect(page.locator('#render-sun-now')).toContainText('below the horizon');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r3d.sun.intensity)).toBe(0);
  expect(await page.evaluate(() => (window as any).__contain3r.editor.ui.settings.render.preset)).toBe('custom');
  await page.reload();
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  expect(await page.evaluate(() => (window as any).__contain3r.editor.ui.settings.render)).toMatchObject({ sun: 'place', sunLongitudeDeg: -74, sunDate: '2027-06-21', sunClock: 23 });
});

test('fewer effects while a slow view moves; all of them again when it rests, and never when switched off', async ({ page }) => {
  // some thirty frames of up to 8 s each on a computer without a graphics card
  test.setTimeout(480_000);
  await openDemo(page);
  await page.click('#btn-lighting');
  await page.selectOption('#render-quality', 'medium');
  await expect.poll(async () => (await vpState(page)).env, { timeout: 90_000 }).toBe(true);
  // drawn without a graphics card every frame is slow
  const move = () =>
    page.evaluate(async () => {
      const vp = (window as any).__contain3r3d;
      const full = vp.canvas.width;
      let most = 0;
      let least = full;
      for (let i = 0; i < 14; i++) {
        vp.camera.position.x += 0.15;
        vp.controls.update();
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
        most = Math.max(most, vp.motionInfo().shown);
        least = Math.min(least, vp.canvas.width);
      }
      return { full, most, least };
    });
  const m = await move();
  expect(m.most).toBe(2);
  expect(m.least).toBeLessThan(m.full * 0.75);
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r3d.motionInfo().shown)).toBe(0);
  expect(await page.evaluate(() => (window as any).__contain3r3d.canvas.width)).toBe(m.full);
  await page.uncheck('#render-lighter');
  const off = await move();
  expect([off.most, off.least]).toEqual([0, off.full]);
});
