/**
 * The plan never goes blank while items are dragged (owner report 2026-12-18: "sometimes the
 * layout area goes blank when moving items"). A drag draws everything but the moving items once
 * into an offscreen bitmap; when that bitmap's context is lost (GPU reset, memory pressure) it
 * reads as blank, which blanked the plan for the rest of the drag. The renderer now notices and
 * paints each frame in full. Simulated here: mid-drag the layer and the plan canvas are emptied
 * and the layer's context reports lost, as after a GPU reset; or no layer context at all.
 */
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';

async function pixel(page: Page, x: number, y: number) {
  return page.evaluate(
    ([x, y]) => {
      const c = document.getElementById('plan') as HTMLCanvasElement;
      const r = c.getBoundingClientRect();
      const g = document.createElement('canvas');
      g.width = c.width;
      g.height = c.height;
      const ctx = g.getContext('2d')!;
      ctx.drawImage(c, 0, 0);
      const k = c.width / r.width;
      return Array.from(ctx.getImageData(Math.round((x! - r.left) * k), Math.round((y! - r.top) * k), 1, 1).data.slice(0, 3)).join(',');
    },
    [x, y],
  );
}

for (const mode of ['lost', 'null'] as const) {
  test(`a drag keeps the rest of the plan drawn when the drag layer's context is ${mode}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((mode) => {
      const w = window as any;
      w.__layers = [];
      const orig = OffscreenCanvas.prototype.getContext;
      (OffscreenCanvas.prototype as any).getContext = function (this: OffscreenCanvas, ...a: any[]) {
        if (mode === 'null') return null;
        const ctx = (orig as any).apply(this, a);
        if (ctx && !w.__layers.includes(ctx)) {
          ctx.isContextLost = () => w.__lose === true;
          w.__layers.push(ctx);
        }
        return ctx;
      };
    }, mode);
    await page.goto(URL);
    await page.waitForFunction(() => (window as any).__contain3r?.plan);
    await page.click('#start-sample-two-bedroom');
    await page.waitForFunction(() => Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
    await page.waitForTimeout(200);
    const pts = await page.evaluate(() => {
      const { editor, plan } = (window as any).__contain3r;
      const v = plan.view;
      const r = (document.getElementById('plan') as HTMLCanvasElement).getBoundingClientRect();
      return Object.values(editor.store.doc.entities as Record<string, any>)
        .filter((e) => e.kind === 'container' && e.levelId === editor.store.activeLevelId)
        .map((e) => ({ x: r.left + v.width / 2 + v.panX + e.cx * v.scale, y: r.top + v.height / 2 + v.panY + e.cy * v.scale }));
    });
    expect(pts.length).toBeGreaterThanOrEqual(2);
    const moving = pts[0]!;
    // the container farthest from the moving one, so the drag never covers it
    const still = pts.slice(1).sort((a, b) => Math.hypot(b.x - moving.x, b.y - moving.y) - Math.hypot(a.x - moving.x, a.y - moving.y))[0]!;
    // a point a little inside the still container, clear of any label
    const probe = { x: still.x + 6, y: still.y + 6 };
    const before = await pixel(page, probe.x, probe.y);
    await page.mouse.move(moving.x, moving.y);
    await page.mouse.down();
    await page.mouse.move(moving.x + 15, moving.y + 40, { steps: 6 });
    await page.waitForTimeout(100);
    if (mode === 'lost') {
      // a GPU reset mid-drag: the layer bitmap and the plan canvas come back empty
      await page.evaluate(() => {
        const w = window as any;
        w.__lose = true;
        for (const c of w.__layers) {
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.clearRect(0, 0, c.canvas.width, c.canvas.height);
        }
        const plan = document.getElementById('plan') as HTMLCanvasElement;
        const m = plan.getContext('2d')!;
        m.setTransform(1, 0, 0, 1, 0, 0);
        m.fillStyle = '#000';
        m.fillRect(0, 0, plan.width, plan.height);
      });
      await page.mouse.move(moving.x + 20, moving.y + 45, { steps: 3 });
      await page.waitForTimeout(100);
    }
    expect(await page.evaluate(() => (window as any).__contain3r.plan.dragIds?.size ?? 0)).toBeGreaterThan(0);
    expect(await pixel(page, probe.x, probe.y), 'the container that is not moving is still drawn mid-drag').toBe(before);
    await page.mouse.up();
    expect(errors).toEqual([]);
  });
}
