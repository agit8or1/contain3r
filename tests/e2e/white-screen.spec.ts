/**
 * The page never goes white (owner reports 2026-12-21 and 22: "screen area still goes all white when
 * moving objects and they have a collision"). An error in one part leaves the rest standing, a lost
 * graphics context recovers at a lower quality, and both are kept for a report. Items are dragged
 * onto each other with the mouse in both themes.
 */
import { expect, test, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

const open = async (page: Page) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0);
};
const noted = (page: Page) => page.evaluate(() => localStorage.getItem('contain3r.problems') ?? '');

test('an error in a panel leaves the plan, the design and the other panels in place', async ({ page }) => {
  await open(page);
  await page.click('#rtab-checks');
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.derived = { ...ed.derived, warnings: [{ severity: 'error', get message() { throw new Error('made to fail'); } }] };
    ed.setUi({});
  });
  await expect(page.locator('.guard')).toContainText('Your design is safe');
  await expect(page.locator('#plan')).toBeVisible();
  expect(await noted(page)).toContain('made to fail');
  await page.click('#rtab-levels');
  await expect(page.locator('#levels-pane')).toBeVisible();
  await expect(page.locator('.guard')).toHaveCount(0);
});

for (const theme of ['dark', 'light'] as const)
  test(`plan, ${theme}: containers dragged onto each other stay drawn, during the drag and after`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page);
    await page.evaluate((theme) => (window as any).__contain3r.editor.setSettings({ theme }), theme);
    const pts = await page.evaluate(() => {
      const { editor, plan } = (window as any).__contain3r;
      const v = plan.view;
      const r = document.getElementById('plan')!.getBoundingClientRect();
      return Object.values(editor.store.doc.entities as Record<string, any>)
        .filter((e) => e.kind === 'container')
        .map((e) => ({ x: r.left + v.width / 2 + v.panX + (e.cx + 700) * v.scale, y: r.top + v.height / 2 + v.panY + (e.cy + 900) * v.scale }));
    });
    /** different colours on a grid over the plan: a blank plan has one */
    const colours = () =>
      page.evaluate(() => {
        const c = document.getElementById('plan') as HTMLCanvasElement;
        const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        const set = new Set<string>();
        for (let y = 5; y < c.height; y += 9) for (let x = 5; x < c.width; x += 9) set.add([0, 1, 2].map((k) => d[(y * c.width + x) * 4 + k]).join());
        return set.size;
      });
    expect(await colours()).toBeGreaterThan(8);
    await page.mouse.move(pts[0]!.x, pts[0]!.y);
    await page.mouse.down();
    for (const f of [0.3, 0.6, 1]) {
      await page.mouse.move(pts[0]!.x + (pts[1]!.x - pts[0]!.x) * f + 20 * f, pts[0]!.y + (pts[1]!.y - pts[0]!.y) * f + 14 * f, { steps: 4 });
      await page.waitForTimeout(60);
      expect(await colours()).toBeGreaterThan(8);
    }
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.derived.errorIds.size)).toBeGreaterThan(1);
    expect(await colours()).toBeGreaterThan(8);
    expect(errors).toEqual([]);
  });

test('3D: a lost graphics context says so, lowers the quality and is drawn again', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.setSettings({ render: { ...ed.ui.settings.render, mode: 'design' } });
    ed.setUi({ view: '3d' });
  });
  await page.waitForFunction(() => (window as any).__contain3r3d);
  await page.evaluate(() => {
    const gl = (window as any).__contain3r3d.renderer.getContext();
    const x = gl.getExtension('WEBGL_lose_context');
    x.loseContext();
    setTimeout(() => x.restoreContext(), 300);
  });
  await expect(page.getByText('The 3D view was reset')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__contain3r.editor.ui.settings.render.quality)).toBe('low');
  expect(await noted(page)).toContain('graphics context lost');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r3d.frameIsWhite()), { timeout: 20_000 }).toBe(false);
});

test('the cause: moving items onto each other makes no further graphics contexts, nor does switching views', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any;
    w.__made = 0;
    w.__lost = 0;
    addEventListener('webglcontextlost', (e) => (e.target as HTMLElement).isConnected && w.__lost++, true);
    const get = HTMLCanvasElement.prototype.getContext as any;
    (HTMLCanvasElement.prototype as any).getContext = function (kind: string, ...a: any[]) {
      if (/webgl/.test(kind) && !this.__seen) {
        this.__seen = true;
        w.__made++;
      }
      return get.call(this, kind, ...a);
    };
  });
  await open(page);
  await page.click('#view-split');
  await page.waitForFunction(() => (window as any).__contain3r3d);
  const made = () => page.evaluate(() => (window as any).__made as number);
  const start = await made();
  // onto the neighbour and back, 24 times: browsers keep about 16 contexts
  const overlaps = await page.evaluate(async () => {
    const ed = (window as any).__contain3r.editor;
    const [a, b] = Object.values(ed.store.doc.entities as Record<string, any>).filter((e) => e.kind === 'container');
    const home = a.cy;
    let hit = 0;
    for (let i = 0; i < 24; i++) {
      ed.store.execute({ label: 'Move', recipe: (d: any) => void (d.entities[a.id].cy = i % 2 ? home : b.cy - 300) });
      ed.store.setSelection(i % 2 ? [] : [a.id]);
      await new Promise((r) => setTimeout(r, 40));
      if (ed.derived.errorIds.size) hit++;
    }
    return hit;
  });
  expect(overlaps).toBeGreaterThan(10);
  expect(await made()).toBe(start);
  for (let i = 0; i < 10; i++) {
    await page.click('#view-2d');
    await page.click('#view-split');
    await page.waitForFunction(() => (window as any).__contain3r3d);
  }
  expect(await page.evaluate(() => (window as any).__lost)).toBe(0);
  expect(await page.evaluate(() => (window as any).__contain3r3d.renderer.getContext().isContextLost())).toBe(false);
});
