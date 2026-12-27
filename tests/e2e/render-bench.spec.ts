/**
 * Renderer benchmark and screenshots (realistic-renderer directive §12, §16). Not part of the normal
 * E2E run: each block runs only when asked.
 *
 *   RENDER_BENCH=<label> npx playwright test tests/e2e/render-bench.spec.ts --workers=1
 *     → docs/perf/render-<label>.json: for 2, 10, 50, 100, 250 and 500 containers (largeHome
 *       layouts): load and first-frame time, full and one-entity scene sync, frame time, draw
 *       calls, triangles, geometries, textures and texture memory, instances.
 *   RENDER_SHOTS=<label> npx playwright test tests/e2e/render-bench.spec.ts --workers=1
 *     → docs/screenshots/renderer/<label>/*.png: the demonstration home from fixed cameras
 *       (exterior, container, corrugation, door and window, interior, kitchen, bathroom,
 *       property, split view), so before and after are comparable.
 *
 * Headless Chromium renders WebGL in software (SwiftShader): frame times are far slower than on
 * a real GPU and are only comparable with each other, never a frame-rate claim for hardware.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { largeHome } from '../support/layouts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';
const BENCH = process.env.RENDER_BENCH;
const SHOTS = process.env.RENDER_SHOTS;
const SIZES = [2, 10, 50, 100, 250, 500];

test.describe.configure({ mode: 'serial', timeout: 300_000 });

async function open3d(page: Page) {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
}

/** Scene statistics, with texture memory estimated from the materials' maps (bytes, with mipmaps). */
const sceneInfo = (page: Page) =>
  page.evaluate(() => {
    const vp = (window as any).__contain3r3d;
    const seen = new Set<any>();
    let texBytes = 0;
    vp.scene.traverse((o: any) => {
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms)
        for (const k of Object.keys(m)) {
          const t = m[k];
          if (!t?.isTexture || seen.has(t)) continue;
          seen.add(t);
          const img = t.image;
          const w = img?.width ?? img?.data?.width ?? 0;
          const h = img?.height ?? img?.data?.height ?? 0;
          texBytes += w * h * 4 * (t.generateMipmaps ? 4 / 3 : 1);
        }
    });
    const env = vp.scene.environment;
    if (env?.image) texBytes += (env.image.width ?? 0) * (env.image.height ?? 0) * 8;
    const s = vp.stats();
    return { ...s, textureBytes: Math.round(texBytes) };
  });

/** Average and 95th-percentile time to draw one frame, waiting for the GPU (readPixels). */
const frameTimes = (page: Page, frames = 20) =>
  page.evaluate((n) => {
    const vp = (window as any).__contain3r3d;
    const gl = vp.renderer.getContext();
    const px = new Uint8Array(4);
    const xs: number[] = [];
    for (let i = 0; i < n; i++) {
      const t = performance.now();
      vp.renderNow();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      xs.push(performance.now() - t);
    }
    xs.sort((a, b) => a - b);
    const avg = xs.reduce((a, b) => a + b, 0) / xs.length;
    return { avgMs: avg, p95Ms: xs[Math.floor(xs.length * 0.95)] ?? avg, fpsEquivalent: 1000 / avg };
  }, frames);

const r = (x: number) => Math.round(x * 100) / 100;

test.describe('render benchmark', () => {
  test.skip(!BENCH, 'set RENDER_BENCH=<label>');
  const results: Record<string, unknown>[] = [];
  for (const n of SIZES)
    test(`${n} containers`, async ({ page }) => {
      await open3d(page);
      await page.click('#view-3d');
      await page.waitForFunction(() => (window as any).__contain3r3d);
      // RENDER_MODE / RENDER_QUALITY: measure a mode and quality (default: the app's own choice)
      await page.evaluate(
        ([m, q]) => {
          const ed = (window as any).__contain3r.editor;
          ed.setSettings({ render: { ...ed.ui.settings.render, ...(m ? { mode: m } : {}), ...(q ? { quality: q } : {}) } });
        },
        [process.env.RENDER_MODE ?? '', process.env.RENDER_QUALITY ?? ''] as [string, string],
      );
      const json = JSON.stringify(largeHome(n));
      const load = await page.evaluate(async (j) => {
        const { editor } = (window as any).__contain3r;
        const vp = (window as any).__contain3r3d;
        const t0 = performance.now();
        await editor.importFile(j, 'bench.contain3r.json');
        editor.setUi({ notice: null, toast: null });
        // the 3D view syncs on the store change; wait for it, then draw one frame
        for (let i = 0; i < 200 && vp.stats().objects === 0; i++) await new Promise((res) => setTimeout(res, 25));
        const t1 = performance.now();
        vp.fit();
        vp.renderNow();
        vp.renderer.getContext().finish();
        return { loadMs: performance.now() - t0, untilSceneMs: t1 - t0 };
      }, json);
      const sync = await page.evaluate(() => {
        const { editor } = (window as any).__contain3r;
        const vp = (window as any).__contain3r3d;
        const doc = editor.store.doc;
        const t = performance.now();
        vp.design.sync(doc);
        const fullMs = performance.now() - t;
        const id = (Object.values(doc.entities).find((e: any) => e.kind === "container") as any).id as string;
        const xs: number[] = [];
        for (let i = 0; i < 10; i++) {
          const t2 = performance.now();
          vp.design.sync(doc, [id]);
          xs.push(performance.now() - t2);
        }
        xs.sort((a, b) => a - b);
        return { fullMs, oneEntityMedianMs: xs[5]! };
      });
      // textures, sky and models load asynchronously: measure frames once they are in
      await page.waitForFunction(
        () => {
          const vp = (window as any).__contain3r3d;
          const a = vp.textures.status;
          const b = vp.models.status;
          return (!vp.modeCfg.environmentMap || !!vp.scene.environment) && a.loaded + a.failed >= a.requested && b.loaded + b.failed >= b.requested;
        },
        null,
        { timeout: 120_000 },
      );
      const frame = await frameTimes(page);
      const info = await sceneInfo(page);
      const rendering = await page.evaluate(() => {
        const vp = (window as any).__contain3r3d;
        return { mode: vp.renderSettings.mode, quality: vp.quality, textures: vp.modeCfg.textures, environment: vp.modeCfg.environmentMap, shadowMap: vp.modeCfg.shadows ? vp.modeCfg.shadowMapSize : 0 };
      });
      const row = {
        containers: n,
        loadMs: r(load.loadMs),
        untilSceneMs: r(load.untilSceneMs),
        syncFullMs: r(sync.fullMs),
        syncOneEntityMs: r(sync.oneEntityMedianMs),
        frameAvgMs: r(frame.avgMs),
        frameP95Ms: r(frame.p95Ms),
        fpsEquivalentSoftware: r(frame.fpsEquivalent),
        drawCalls: info.calls,
        triangles: info.triangles,
        geometries: info.geometries,
        textures: info.textures,
        textureMiB: r(info.textureBytes / 1048576),
        instances: info.instances,
        meshes: info.meshes,
        detail: await page.evaluate(() => (window as any).__contain3r3d.design.detailLevel()),
        rendering,
      };
      results.push(row);
      console.log(JSON.stringify(row));
      expect(info.calls).toBeGreaterThan(0);
    });
  test.afterAll(() => {
    if (!results.length) return;
    const out = resolve('docs/perf', `render-${BENCH}.json`);
    mkdirSync(resolve('docs/perf'), { recursive: true });
    writeFileSync(
      out,
      JSON.stringify(
        {
          label: BENCH,
          measuredAt: new Date().toISOString(),
          environment: 'headless Chromium, software WebGL (SwiftShader), 1600×900; frame times are comparable with each other only',
          results,
        },
        null,
        2,
      ) + '\n',
    );
  });
});

/** Camera at `eye` looking at `at` (metres, scene coordinates), drawn once. */
const look = (page: Page, eye: number[], at: number[]) =>
  page.evaluate(
    ([e, a]) => {
      const vp = (window as any).__contain3r3d;
      vp.camera.position.set(e[0], e[1], e[2]);
      vp.controls.target.set(a[0], a[1], a[2]);
      vp.controls.update();
      vp.camera.lookAt(a[0], a[1], a[2]);
      vp.renderNow();
    },
    [eye, at] as [number[], number[]],
  );

/** Where things are in the demonstration home (metres, scene coordinates). */
const places = (page: Page) =>
  page.evaluate(() => {
    const { editor } = (window as any).__contain3r;
    const vp = (window as any).__contain3r3d;
    const doc = editor.store.doc;
    const ents = Object.values(doc.entities) as any[];
    const box = (id: string) => {
      const b = vp.design.entityBoxMm(id);
      return { min: [b.min.x / 1000, b.min.y / 1000, b.min.z / 1000], max: [b.max.x / 1000, b.max.y / 1000, b.max.z / 1000] };
    };
    const g = doc.levels[0].id;
    const cont = ents.find((e) => e.kind === 'container' && e.levelId === g);
    const door = ents.find((e) => e.kind === 'opening' && e.type === 'door' && e.hostId === cont.id) ?? ents.find((e) => e.kind === 'opening' && e.type === 'door');
    const win = ents.find((e) => e.kind === 'opening' && e.type === 'window' && e.hostId === door.hostId) ?? ents.find((e) => e.kind === 'opening' && e.type === 'window');
    const kitchen = ents.find((e) => e.kind === 'furniture' && e.type === 'island');
    const toilet = ents.find((e) => e.kind === 'furniture' && e.type === 'toilet');
    const hostOf = (f: any) => ents.find((c) => c.kind === 'container' && c.levelId === f.levelId && (() => { const b = box(c.id); return f.cx / 1000 > b.min[0]! && f.cx / 1000 < b.max[0]! && f.cy / 1000 > b.min[2]! && f.cy / 1000 < b.max[2]!; })());
    return {
      cont: box(cont.id),
      door: box(door.id),
      doorHost: box(door.hostId),
      win: box(win.id),
      kitchen: box(kitchen.id),
      kitchenRoom: box(hostOf(kitchen).id),
      toilet: box(toilet.id),
      bathRoom: box(hostOf(toilet).id),
    };
  });

type B = { min: number[]; max: number[] };
const mid = (b: B) => b.min.map((v, i) => (v + b.max[i]!) / 2);
/** A point `dist` metres out from an opening, on the side away from its host's centre. */
function outside(o: B, host: B, dist: number, up = 0) {
  const c = mid(o);
  const h = mid(host);
  const thinX = o.max[0]! - o.min[0]! < o.max[2]! - o.min[2]!;
  const e = [...c];
  if (thinX) e[0]! += Math.sign(c[0]! - h[0]! || 1) * dist;
  else e[2]! += Math.sign(c[2]! - h[2]! || 1) * dist;
  e[1]! += up;
  return { eye: e, at: c };
}

test.describe('renderer screenshots', () => {
  test.skip(!SHOTS, 'set RENDER_SHOTS=<label>');
  test('demonstration home from fixed cameras', async ({ page }) => {
    await open3d(page);
    await page.click('#btn-file-menu');
    await page.click('#menu-samples');
    await page.click('#sample-demonstration-home');
    await page.click('#view-3d');
    await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
    await page.evaluate(() => (window as any).__contain3r.editor.setUi({ notice: null, toast: null }));
    // the mode and quality to show (software WebGL would pick Low): RENDER_MODE, RENDER_QUALITY
    const mode = process.env.RENDER_MODE ?? 'realistic';
    const quality = process.env.RENDER_QUALITY ?? 'high';
    await page.evaluate(
      ([m, q]) => {
        const ed = (window as any).__contain3r.editor;
        ed.setSettings({ render: { ...ed.ui.settings.render, mode: m, quality: q } });
      },
      [mode, quality] as [string, string],
    );
    // textures and the sky load asynchronously
    await page.waitForFunction(
      (m) => {
        const vp = (window as any).__contain3r3d;
        const st = vp.textures.status;
        const ms = vp.models.status;
        return (m === 'design' || !!vp.scene.environment) && st.loaded + st.failed >= st.requested && ms.loaded + ms.failed >= ms.requested;
      },
      mode,
      { timeout: 60_000 },
    );
    const dir = resolve('docs/screenshots/renderer', SHOTS!);
    mkdirSync(dir, { recursive: true });
    const canvas = page.locator('#view3d-canvas, canvas.view3d').first();
    const shot = async (name: string) => {
      await page.waitForTimeout(150);
      await (await canvas.count() ? canvas : page.locator('canvas').last()).screenshot({ path: resolve(dir, `${name}.png`) });
    };
    const p = await places(page);

    await page.evaluate(() => (window as any).__contain3r3d.fit());
    await page.evaluate(() => (window as any).__contain3r3d.renderNow());
    await shot('01-exterior');
    const c = p.cont;
    await look(page, [c.max[0]! + 3, c.max[1]! + 1.2, c.max[2]! + 5], mid(c));
    await shot('02-container');
    const o = outside(p.win, p.doorHost, 1.6, 0.2);
    await look(page, [o.eye[0]! + 1.2, o.eye[1]!, o.eye[2]!], [o.at[0]! - 0.8, o.at[1]! - 0.4, o.at[2]!]);
    await shot('03-corrugation');
    const d = outside(p.door, p.doorHost, 3, 0.3);
    await look(page, d.eye, d.at);
    await shot('04-door-window');
    const kr = p.kitchenRoom;
    const k = mid(p.kitchen);
    await look(page, [kr.min[0]! + 0.6, p.kitchen.min[1]! + 1.6, (kr.min[2]! + kr.max[2]!) / 2], [k[0]!, k[1]!, k[2]!]);
    await shot('05-interior');
    await look(page, [k[0]! + 2.6, p.kitchen.min[1]! + 1.5, (kr.min[2]! + kr.max[2]!) / 2], [k[0]!, k[1]!, k[2]!]);
    await shot('06-kitchen');
    const br = p.bathRoom;
    const t = mid(p.toilet);
    await look(page, [br.max[0]! - 0.5, p.toilet.min[1]! + 1.6, (br.min[2]! + br.max[2]!) / 2], [t[0]!, t[1]!, t[2]!]);
    await shot('07-bathroom');
    await page.evaluate(() => {
      const vp = (window as any).__contain3r3d;
      vp.fit();
      const tg = vp.controls.target;
      const pos = vp.camera.position;
      pos.set(tg.x + (pos.x - tg.x) * 1.6, tg.y + (pos.y - tg.y) * 2.2, tg.z + (pos.z - tg.z) * 1.6);
      vp.controls.update();
      vp.renderNow();
    });
    await shot('08-property');
    await page.click('#view-split');
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const vp = (window as any).__contain3r3d;
      vp.fit();
      vp.renderNow();
    });
    await page.screenshot({ path: resolve(dir, '10-split.png') });
  });
});
