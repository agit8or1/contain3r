/**
 * Performance tests for the editor (2D and the Phase 3 instanced 3D view) with 16, 32, 48 and 100 containers (plus 250 and
 * 1000 as stress points). Designs come from tests/support/layouts.ts (multi-level, combined
 * wings, openings, walls, furniture). Measured in the real app with real pointer events.
 *
 * Budgets are asserted for the required sizes; numbers are written to docs/perf/ when
 * PERF_OUT is set:  PERF_OUT=docs/perf npx playwright test tests/e2e/perf.spec.ts
 * Note: headless Chromium here renders WebGL in software (SwiftShader); real GPUs are faster.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { largeHome } from '../support/layouts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SIZES = [16, 32, 48, 100, 250, 500, 1000];
const REQUIRED = new Set([16, 32, 48, 100]);
const results: Record<string, unknown>[] = [];

test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] ?? 0;
};
const r1 = (x: number) => Math.round(x * 100) / 100;

for (const n of SIZES) {
  test(`${n} containers`, async ({ page }) => {
    await page.goto('/apps/web/dist/index.html');
    await page.waitForFunction(() => (window as any).__contain3r?.plan);
    const design = largeHome(n);
    const json = JSON.stringify(design);

    // 1. load: parse + validate + store + spatial index + takeoff/warnings/spaces + first frame
    const load = await page.evaluate(async (j) => {
      const { editor, plan } = (window as any).__contain3r;
      const t0 = performance.now();
      await editor.importFile(j, 'perf.contain3r.json');
      const t1 = performance.now();
      plan.fit();
      plan.draw();
      const t2 = performance.now();
      editor.setUi({ notice: null, toast: null });
      return {
        importMs: t1 - t0,
        firstFrameMs: t2 - t1,
        totalMs: t2 - t0,
        entities: Object.keys(editor.store.doc.entities).length,
        levels: editor.store.doc.levels.length,
      };
    }, json);

    // 2. full redraw of the fitted plan (everything visible)
    const redraw = await page.evaluate(() => {
      const { plan } = (window as any).__contain3r;
      const xs: number[] = [];
      for (let i = 0; i < 30; i++) {
        plan.renderer.invalidate?.();
        const t = performance.now();
        plan.draw();
        xs.push(performance.now() - t);
      }
      return { xs, drawn: plan.live.drawn };
    });

    // 3. drag: select every item on the ground level and drag it with real pointer events
    const sel = await page.evaluate(() => {
      const { editor } = (window as any).__contain3r;
      const L = editor.store.doc.levels[0].id;
      editor.store.setActiveLevel(L);
      const ids = Object.values(editor.store.doc.entities)
        .filter((e: any) => e.levelId === L && e.kind !== 'join' && !(e.kind === 'opening' && e.hostId))
        .map((e: any) => e.id);
      editor.store.setSelection(ids);
      const first = ids.find((id: string) => editor.store.doc.entities[id].kind === 'container');
      return { count: ids.length, first, ids };
    });
    await page.evaluate(() => {
      const { plan } = (window as any).__contain3r;
      const w = window as any;
      w.__perf = { move: [] as number[], draw: [] as number[], up: 0 };
      const mv = plan.move.bind(plan);
      const dr = plan.draw.bind(plan);
      const up = plan.up.bind(plan);
      plan.move = (e: PointerEvent) => {
        const t = performance.now();
        mv(e);
        w.__perf.move.push(performance.now() - t);
      };
      plan.draw = () => {
        const t = performance.now();
        dr();
        w.__perf.draw.push(performance.now() - t);
      };
      plan.up = (e: PointerEvent, c?: boolean) => {
        const t = performance.now();
        up(e, c);
        w.__perf.up = performance.now() - t;
      };
    });
    const start = (await page.evaluate((id) => (window as any).__contain3r.plan.screenOf(id), sel.first)) as {
      x: number;
      y: number;
    };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    const before = await page.evaluate((id) => (window as any).__contain3r.editor.store.doc.entities[id].cx, sel.first);
    for (let i = 1; i <= 60; i++) {
      await page.mouse.move(start.x + i * 3, start.y + Math.round(i * 1.5));
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
    }
    await page.mouse.up();
    const drag = await page.evaluate(() => (window as any).__perf);
    const after = await page.evaluate((id) => (window as any).__contain3r.editor.store.doc.entities[id].cx, sel.first);
    expect(after).not.toBe(before);
    const frames = drag.move.map((m: number, i: number) => m + (drag.draw[i] ?? 0));

    // 4. undo / redo of that drag (includes index update + incremental takeoff + warnings)
    const undo = await page.evaluate(() => {
      const { editor } = (window as any).__contain3r;
      const t0 = performance.now();
      editor.store.undo();
      const t1 = performance.now();
      editor.store.redo();
      const t2 = performance.now();
      return { undoMs: t1 - t0, redoMs: t2 - t1 };
    });

    // 5. single-item edit: incremental recalculation
    const recalc = await page.evaluate(() => {
      const { editor } = (window as any).__contain3r;
      const id = Object.keys(editor.store.doc.entities).find(
        (k: string) => editor.store.doc.entities[k].kind === 'furniture',
      );
      const t0 = performance.now();
      editor.store.execute({ label: 'nudge', recipe: (d: any) => void (d.entities[id!].cx += 25.4) });
      const t1 = performance.now();
      return { commandMs: t1 - t0, derivedMs: editor.derived.recalcMs, recomputed: editor.engine.lastRecomputed };
    });

    // 6. save: IndexedDB write of the whole design + JSON size
    const save = await page.evaluate(async () => {
      const { editor } = (window as any).__contain3r;
      const t0 = performance.now();
      await editor.repo.save(editor.store.doc);
      const t1 = performance.now();
      const r = await editor.repo.load(editor.store.doc.id);
      const t2 = performance.now();
      return { saveMs: t1 - t0, reloadMs: t2 - t1, ok: r.ok, bytes: JSON.stringify(editor.store.doc).length };
    });
    expect(save.ok).toBe(true);

    // 7. 3D: first build, frame, incremental update, a drag of every ground-level item in 3D
    //    (preview patches → incremental instance updates), picking, draw calls, and that the
    //    GPU geometry count stays constant over edits (instancing: no per-entity geometry).
    await page.click('#view-3d');
    await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0, null, { timeout: 120_000 });
    const three = await page.evaluate(async (ids: string[]) => {
      const vp = (window as any).__contain3r3d;
      const { editor } = (window as any).__contain3r;
      const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
      await frame();
      const first = vp.lastBuildMs;
      const frames: number[] = [];
      for (let i = 0; i < 10; i++) {
        const t = performance.now();
        vp.renderNow();
        frames.push(performance.now() - t);
      }
      const geomBefore = vp.stats().geometries;
      const id = Object.keys(editor.store.doc.entities).find(
        (k: string) => editor.store.doc.entities[k].kind === 'container',
      );
      editor.store.execute({ label: 'nudge', recipe: (d: any) => void (d.entities[id!].cx += 25.4) });
      const inc = vp.lastBuildMs;
      // drag preview of every selected ground-level item: store patch + 3D sync + one render
      const drag: number[] = [];
      editor.store.begin('Move');
      for (let i = 1; i <= 30; i++) {
        const t = performance.now();
        editor.store.preview((d: any) => {
          for (const k of ids) {
            const e = d.entities[k];
            if ('cx' in e) e.cx += 25.4 * i;
            else if ('x1' in e) {
              e.x1 += 25.4 * i;
              e.x2 += 25.4 * i;
            }
          }
        });
        vp.renderNow();
        drag.push(performance.now() - t);
      }
      editor.store.commit();
      for (let i = 0; i < 5; i++) {
        editor.store.undo();
        editor.store.redo();
      }
      await frame();
      const geomAfter = vp.stats().geometries;
      // picking: ray through the canvas centre
      const c = vp.renderer.domElement.getBoundingClientRect();
      const pk: number[] = [];
      for (let i = 0; i < 20; i++) {
        const t = performance.now();
        vp.design.pick(vp.ray(c.width / 2 + i, c.height / 2), vp.renderer.clippingPlanes);
        pk.push(performance.now() - t);
      }
      vp.renderNow();
      return { firstBuildMs: first, frames, incrementalMs: inc, drag, pick: pk, geomBefore, geomAfter, ...vp.stats() };
    }, sel.ids);
    await page.click('#view-2d');
    const heap = await page.evaluate(() => ((performance as any).memory?.usedJSHeapSize ?? 0) / 1048576);

    const row = {
      containers: n,
      levels: load.levels,
      entities: load.entities,
      loadMs: r1(load.totalMs),
      importMs: r1(load.importMs),
      firstFrameMs: r1(load.firstFrameMs),
      redrawP50Ms: r1(pct(redraw.xs, 50)),
      redrawP95Ms: r1(pct(redraw.xs, 95)),
      drawnItems: redraw.drawn,
      dragItems: sel.count,
      dragFrames: frames.length,
      dragFrameP50Ms: r1(pct(frames, 50)),
      dragFrameP95Ms: r1(pct(frames, 95)),
      dragCommitMs: r1(drag.up),
      undoMs: r1(undo.undoMs),
      redoMs: r1(undo.redoMs),
      editMs: r1(recalc.commandMs),
      recalcMs: r1(recalc.derivedMs),
      recalcEntities: recalc.recomputed,
      saveMs: r1(save.saveMs),
      reopenMs: r1(save.reloadMs),
      fileKiB: r1(save.bytes / 1024),
      threeFirstBuildMs: r1(three.firstBuildMs),
      threeFrameP50Ms: r1(pct(three.frames, 50)),
      threeIncrementalMs: r1(three.incrementalMs),
      threeDragFrameP50Ms: r1(pct(three.drag, 50)),
      threeDragFrameP95Ms: r1(pct(three.drag, 95)),
      threePickP95Ms: r1(pct(three.pick, 95)),
      threeObjects: three.objects,
      threeInstances: three.instances,
      threeDrawCalls: three.calls,
      threeTriangles: three.triangles,
      threeGeometries: three.geomAfter,
      heapMiB: r1(heap),
    };
    results.push(row);
    console.log(JSON.stringify(row));

    if (REQUIRED.has(n)) {
      // Budgets (software-rendered headless Chromium). 60 fps = 16.7 ms per frame.
      expect(row.dragFrameP95Ms, 'drag frame p95').toBeLessThan(16.7);
      expect(row.loadMs, 'load').toBeLessThan(2000);
      expect(row.undoMs, 'undo').toBeLessThan(100);
      expect(row.editMs, 'single edit incl. recalculation').toBeLessThan(50);
      expect(row.saveMs, 'save').toBeLessThan(1000);
      expect(row.recalcEntities, 'incremental takeoff touches only changed items').toBeLessThanOrEqual(2);
      expect(row.threeIncrementalMs, '3D update after one edit').toBeLessThan(16.7);
    }
    // 3D at every size: draw calls bounded by buckets × levels (+ helpers), not by item count,
    // and no GPU geometry is created per edit.
    expect(row.threeDrawCalls, '3D draw calls').toBeLessThanOrEqual(300);
    expect(three.geomAfter, 'GPU geometries constant across edits').toBe(three.geomBefore);
  });
}

test.afterAll(() => {
  const out = process.env.PERF_OUT;
  if (!out || !results.length) return;
  const dir = resolve(process.cwd(), out);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    resolve(dir, 'phase3-results.json'),
    JSON.stringify(
      {
        date: new Date().toISOString(),
        environment: 'headless Chromium (Playwright), SwiftShader software WebGL, 1600×1000',
        results,
      },
      null,
      2,
    ) + '\n',
  );
});
