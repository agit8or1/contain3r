/**
 * Feature-inventory E2E suite: one or more tests per row of docs/AUDIT-PHASE1.md §2.
 * Features that do not exist yet are recorded as test.fixme with their roadmap phase.
 * All tests run offline: any request that is not to the local server fails the test.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pdfContentText } from '../support/pdf';

// Playwright runs specs from the repository root.
const ROOT = process.cwd();
const FIXTURES = resolve(ROOT, 'tests/fixtures/legacy');

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    __pwned?: unknown;
  }
}
// Top-level bindings of the legacy app (classic script globals, not window properties).
declare const state: any,
  undoStack: any[],
  current3D: any,
  refresh: () => void,
  renderProps: () => void,
  genId: () => string;
const g = (page: Page) => ({
  items: (floor = 0) => page.evaluate((f) => state.floors[f].items, floor),
  state: () => page.evaluate(() => JSON.parse(JSON.stringify(state))),
  undoLen: () => page.evaluate(() => undoStack.length as number),
  eval: <T>(fn: () => T) => page.evaluate(fn),
});

test.beforeEach(async ({ page }) => {
  const external: string[] = [];
  (page as any)._external = external;
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (/^(http:\/\/127\.0\.0\.1|file:|data:|blob:)/.test(u)) return r.continue();
    external.push(u);
    return r.abort();
  });
  const errors: string[] = [];
  (page as any)._errors = errors;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
});
test.afterEach(async ({ page }) => {
  expect((page as any)._external, 'no requests may leave the machine').toEqual([]);
});

async function open(page: Page, { clear = true } = {}) {
  await page.goto('/legacy/index.html');
  if (clear) {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  }
  await page.waitForFunction(() => undoStack?.length >= 1);
}

/** Screen position of a plan coordinate (feet). */
const screenOf = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([x, y]) => {
      const s = state;
      const r = document.querySelector('#svg2d')!.getBoundingClientRect();
      return {
        x: r.left + r.width / 2 + s.pan.x + x * s.scale,
        y: r.top + r.height / 2 + s.pan.y + y * s.scale,
      };
    },
    [x, y] as const,
  );

async function dragFromPalette(page: Page, selector: string, to: { x: number; y: number }) {
  const b = (await page.locator(selector).boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

/** A screen point that actually hits the item (not furniture on top of it, not a door's swing arc). */
async function pointOnItem(page: Page, id: string) {
  const p = await page.evaluate((id) => {
    const shape = document.querySelector(`#items [data-id="${id}"] > :first-child`)!;
    const b = shape.getBoundingClientRect();
    for (let fy = 0.5; fy < 1; fy += 0.1)
      for (const sy of [1, -1])
        for (let fx = 0.5; fx < 1; fx += 0.05)
          for (const sx of [1, -1]) {
            const x = b.left + b.width * (0.5 + sx * (fx - 0.5)),
              y = b.top + b.height * (0.5 + sy * (fy - 0.5));
            if ((document.elementFromPoint(x, y)?.closest('[data-id]') as HTMLElement | null)?.dataset.id === id)
              return { x, y };
          }
    return null;
  }, id);
  if (!p) throw new Error(`item ${id} is not clickable`);
  return p;
}
async function clickItem(page: Page, id: string) {
  const p = await pointOnItem(page, id);
  await page.mouse.click(p.x, p.y);
}

/* ------------------------------------------------------------------ Load */
test.describe('Load', () => {
  test('loads over HTTP offline with no errors and self-hosted font', async ({ page }) => {
    await open(page);
    expect((page as any)._errors).toEqual([]);
    expect(await page.evaluate(() => document.fonts.check('12px Inter'))).toBe(true);
    await expect(page).toHaveTitle(/Contain3r/);
  });
  test('the classic studio is served at /legacy/ (the root URL opens the new editor, ADR 0011)', async ({ page }) => {
    await page.goto('/legacy/');
    await page.waitForFunction(() => undoStack?.length >= 1);
    await expect(page.locator('.brand')).toContainText('Contain3r');
  });
  test('works when opened from disk (file://)', async ({ page }) => {
    await page.goto('file://' + resolve(ROOT, 'legacy/index.html'));
    await page.waitForFunction(() => undoStack?.length >= 1);
    expect(await page.evaluate(() => typeof (window as any).THREE)).toBe('object');
    expect((page as any)._errors).toEqual([]);
  });
});

/* ------------------------------------------------------------------ Catalog & 2D editing */
test.describe('2D editing', () => {
  test('catalog lists the four container types with dimensions', async ({ page }) => {
    await open(page);
    await expect(page.locator('#pal-containers .palette-item')).toHaveCount(4);
    await expect(page.locator('#pal-containers')).toContainText('40×8×9.5 ft');
  });

  test('drag a container from the palette onto the plan', async ({ page }) => {
    await open(page);
    const n = (await g(page).items()).length;
    await dragFromPalette(page, '#pal-containers .palette-item >> nth=3', await screenOf(page, 0, 20));
    const items = await g(page).items();
    expect(items).toHaveLength(n + 1);
    expect(items.at(-1)).toMatchObject({ kind: 'container', type: '40hc' });
    await expect(page.locator('#props-pane')).toContainText("40' High Cube");
  });

  test('move snaps to ½ ft and is undoable', async ({ page }) => {
    await open(page);
    const before = (await g(page).items())[0];
    await clickItem(page, 'i1');
    const p = await pointOnItem(page, 'i1');
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    const scale = await page.evaluate(() => state.scale);
    await page.mouse.move(p.x + 3.3 * scale, p.y + 1.2 * scale, { steps: 5 });
    await page.mouse.up();
    const moved = (await g(page).items())[0];
    expect(moved.x - before.x).toBe(3.5);
    expect(moved.y - before.y).toBe(1);
    await page.keyboard.press('Control+z');
    expect((await g(page).items())[0]).toMatchObject({
      x: before.x,
      y: before.y,
    });
  });

  test('a click without movement selects but adds no undo step', async ({ page }) => {
    await open(page);
    const n = await g(page).undoLen();
    await clickItem(page, 'i1');
    await clickItem(page, 'i2');
    expect(await g(page).undoLen()).toBe(n);
    expect(await page.evaluate(() => state.selectedId)).toBe('i2');
  });

  test('R / D / Delete / Ctrl+Z / Ctrl+Y', async ({ page }) => {
    await open(page);
    await clickItem(page, 'i2');
    await page.keyboard.press('r');
    expect((await g(page).items()).find((i: any) => i.id === 'i2').rotation).toBe(90);
    const n = (await g(page).items()).length;
    await page.keyboard.press('d');
    expect(await g(page).items()).toHaveLength(n + 1);
    await page.keyboard.press('Delete');
    expect(await g(page).items()).toHaveLength(n);
    await page.keyboard.press('Control+z');
    expect(await g(page).items()).toHaveLength(n + 1);
    await page.keyboard.press('Control+y');
    expect(await g(page).items()).toHaveLength(n);
  });

  test('browser shortcuts with Ctrl are not hijacked (Ctrl+D does not duplicate)', async ({ page }) => {
    await open(page);
    await clickItem(page, 'i1');
    const n = (await g(page).items()).length;
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true })));
    expect(await g(page).items()).toHaveLength(n);
  });

  test('door dropped near a wall attaches, slides along it, and cannot leave it', async ({ page }) => {
    await open(page);
    await page.click('.tabs button[data-tab=walls]');
    await dragFromPalette(page, '#pal-doors .palette-row >> nth=0', await screenOf(page, 0, -4.5)); // near 40hc north wall
    const door = (await g(page).items()).at(-1);
    expect(door).toMatchObject({ kind: 'opening', parentId: 'i1', side: 'N' });
    // drag the door far past the east end of the wall
    const dp = await pointOnItem(page, door.id);
    await page.mouse.move(dp.x, dp.y);
    await page.mouse.down();
    const end = await screenOf(page, 60, -4);
    await page.mouse.move(end.x, end.y, { steps: 6 });
    await page.mouse.up();
    const after = (await g(page).items()).find((i: any) => i.id === door.id);
    const len = after.side === 'N' || after.side === 'S' ? 40 : 8;
    expect(after.positionFt + 1.5).toBeLessThanOrEqual(len);
  });

  test('typed opening position is clamped to its wall', async ({ page }) => {
    await open(page);
    await clickItem(page, 'i5'); // 3 ft window on 40 ft north wall
    await page.selectOption('#prop-side', 'E');
    await page.fill('#prop-pos', '30');
    await page.press('#prop-pos', 'Enter');
    await expect(page.locator('#prop-pos')).toHaveValue('6.5');
  });

  test('zoom (wheel, buttons, fit) and pan (space+drag, middle-drag)', async ({ page }) => {
    await open(page);
    const zoom = () => page.locator('#zoom-pct').textContent();
    const z0 = await zoom();
    const c = await screenOf(page, 0, 0);
    await page.mouse.move(c.x, c.y + 200);
    await page.mouse.wheel(0, -300);
    expect(await zoom()).not.toBe(z0);
    await page.click('#zoom-fit');
    expect(await zoom()).toBe(z0);
    const pan0 = (await g(page).state()).pan;
    await page.keyboard.down(' ');
    await page.mouse.move(c.x + 300, c.y + 300);
    await page.mouse.down();
    await page.mouse.move(c.x + 350, c.y + 320, { steps: 3 });
    await page.mouse.up();
    await page.keyboard.up(' ');
    const pan1 = (await g(page).state()).pan;
    expect(pan1.x - pan0.x).toBeCloseTo(50, 6);
    expect(pan1.y - pan0.y).toBeCloseTo(20, 6);
    await page.mouse.move(c.x + 300, c.y + 300);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(c.x + 280, c.y + 300, { steps: 3 });
    await page.mouse.up({ button: 'middle' });
    expect((await g(page).state()).pan.x - pan1.x).toBeCloseTo(-20, 6);
  });

  test('clicking empty canvas (including on a grid line) deselects', async ({ page }) => {
    await open(page);
    await clickItem(page, 'i1');
    const p = await screenOf(page, 0, 20); // x = 0 is the axis line
    await page.mouse.click(p.x, p.y);
    expect(await page.evaluate(() => state.selectedId)).toBeNull();
  });

  test('interior wall: place, read length and allowance', async ({ page }) => {
    await open(page);
    await page.click('.tabs button[data-tab=walls]');
    await dragFromPalette(page, '#pal-walls .palette-row >> nth=0', await screenOf(page, 0, 20));
    await expect(page.locator('#props-pane')).toContainText("Length: 8'");
    await expect(page.locator('#bom-list')).toContainText('$280'); // 8 lf × $35 published average
  });

  test('furniture: place and rotate from the properties panel', async ({ page }) => {
    await open(page);
    await page.click('.tabs button[data-tab=furniture]');
    await dragFromPalette(page, '[data-furn-cat="bedroom"] .palette-row >> nth=0', await screenOf(page, 0, 20));
    await page.selectOption('#prop-rot', '90');
    expect((await g(page).items()).at(-1)).toMatchObject({
      kind: 'furn',
      type: 'bedQueen',
      rotation: 90,
    });
  });

  test('deck resize updates the allowance total live', async ({ page }) => {
    await open(page);
    await clickItem(page, 'i15');
    await page.fill('#prop-w', '10'); // 10 × 8 = 80 sf × $42 = $3,360 instead of $12,768
    await expect(page.locator('#tot-cost')).toHaveText('$36,185');
  });

  test('overlapping containers are flagged and counted once', async ({ page }) => {
    await open(page);
    await dragFromPalette(page, '#pal-containers .palette-item >> nth=3', await screenOf(page, 0, 0)); // on top of i1
    await expect(page.locator('#design-warnings')).toContainText('overlapping');
    await expect(page.locator('.svg-container.overlap')).not.toHaveCount(0);
  });

  test.fixme('snap containers to each other (corner castings, faces) — done in the Phase 2 editor (tests/e2e/editor.spec.ts); not back-ported to the classic studio', () => {});
  test.fixme('custom container sizes, 10 ft and 45 ft boxes — done in the Phase 2 editor (tests/e2e/editor.spec.ts); not back-ported to the classic studio', () => {});
  test.fixme('multi-select, groups, align — done in the Phase 2 editor (tests/e2e/editor.spec.ts); not back-ported to the classic studio', () => {});
});

/* ------------------------------------------------------------------ Floors & 3D */
test.describe('Floors and 3D', () => {
  test('add, rename, switch and delete floors; elevation follows the floor below', async ({ page }) => {
    await open(page);
    await page.click('#btn-add-floor');
    await expect(page.locator('#floor-tabs button')).toHaveCount(2);
    page.once('dialog', (d) => d.accept('Loft'));
    await page.click('#floor-tabs button.active');
    await expect(page.locator('#floor-tabs')).toContainText('Loft');
    const st = await g(page).state();
    expect(st.floors[1].elevation).toBe(9.5); // ground has high-cubes
    await page.click('#floor-tabs button >> nth=0');
    await clickItem(page, 'i1');
    await page.selectOption('#prop-type', '40std');
    await clickItem(page, 'i2');
    await page.selectOption('#prop-type', '20std');
    expect((await g(page).state()).floors[1].elevation).toBe(8.5);
    page.once('dialog', (d) => d.accept());
    await page.click('#floor-tabs button >> nth=1', { button: 'right' });
    await expect(page.locator('#floor-tabs button')).toHaveCount(1);
  });

  test('3D view renders containers with openings cut out and stacked floors', async ({ page }) => {
    await open(page);
    await page.setInputFiles('#file-load', resolve(FIXTURES, 'demo-v2.json'));
    await page.keyboard.press('2');
    // the file is read and drawn in its own time: wait for both floors, not for a fixed moment
    await page.waitForFunction(() => typeof current3D !== 'undefined' && current3D?.itemsRoot?.children.length === 2);
    const r = await page.evaluate(() => {
      const c = current3D;
      c.renderer.render(c.scene, c.camera);
      return {
        calls: c.renderer.info.render.calls,
        levels: c.itemsRoot.children.map((f: any) => f.position.y),
      };
    });
    expect(r.calls).toBeGreaterThan(20);
    expect(r.levels).toEqual([0, 9.5]);
    await expect(page.locator('#canvas-3d canvas')).toBeVisible();
  });

  test('3D stays visible for a 300-container layout', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const f = state.floors[0];
      f.items = [];
      for (let i = 0; i < 300; i++)
        f.items.push({
          id: genId(),
          kind: 'container',
          type: '40hc',
          x: (i % 18) * 42,
          y: Math.floor(i / 18) * 10,
          rotation: 0,
        });
      refresh();
    });
    await page.keyboard.press('2');
    await page.waitForTimeout(300);
    const calls = await page.evaluate(() => {
      const c = current3D;
      c.renderer.render(c.scene, c.camera);
      return c.renderer.info.render.calls;
    });
    expect(calls).toBeGreaterThan(300);
  });

  test.fixme('select and edit in 3D; walk mode — ROADMAP Phase 3', () => {});
});

/* ------------------------------------------------------------------ Allowances & totals */
test.describe('Allowances and totals', () => {
  test('allowances (published averages) are labelled, editable, persisted and resettable', async ({ page }) => {
    await open(page);
    await expect(page.locator('#allowance-notice')).toContainText('Not an estimate or a quote');
    await expect(page.locator('#tot-cost')).toHaveText('$45,593');
    await page.click('#btn-edit-allowances');
    await expect(page.locator('#allowances-disclaimer')).toContainText('NOT an estimate');
    const input = page.locator('#allowances-table input[data-key="container.40hc"]');
    await input.fill('7000');
    await input.press('Enter');
    await expect(page.locator('#allowances-table tr', { hasText: "40' High Cube" })).toContainText('user-entered');
    await expect(page.locator('#tot-cost')).toHaveText('$47,593');
    await page.click('#allowances-modal [data-close]');
    await page.reload();
    await expect(page.locator('#tot-cost')).toHaveText('$47,593');
    page.once('dialog', (d) => d.accept());
    await page.click('#btn-edit-allowances');
    await page.click('#allowances-reset');
    await expect(page.locator('#tot-cost')).toHaveText('$45,593');
  });

  test('negative or empty allowance input is rejected', async ({ page }) => {
    await open(page);
    await page.click('#btn-edit-allowances');
    const input = page.locator('#allowances-table input[data-key="opening.door"]');
    await input.fill('-5');
    await input.press('Enter');
    await expect(input).toHaveClass(/invalid/);
    await expect(page.locator('#tot-cost')).toHaveText('$45,593');
  });

  test('footprint is the union of container footprints', async ({ page }) => {
    await open(page);
    await expect(page.locator('#tot-sqft')).toHaveText('480');
  });
});

/* ------------------------------------------------------------------ Persistence */
test.describe('Persistence', () => {
  test('autosave survives reload, including typed property edits', async ({ page }) => {
    await open(page);
    await clickItem(page, 'i1');
    await page.fill('#prop-x', '-25'); // no blur, no Enter
    await page.reload();
    await page.waitForFunction(() => undoStack?.length >= 1);
    expect((await g(page).items()).find((i: any) => i.id === 'i1').x).toBe(-25);
  });

  test('save → open round trip (v3 file)', async ({ page }) => {
    await open(page);
    await page.click('#btn-add-floor');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-save')]);
    const file = await dl.path();
    const saved = JSON.parse(readFileSync(file!, 'utf8'));
    expect(saved.version).toBe(3);
    expect(saved.allowances['container.40hc']).toMatchObject({
      rateCents: 500000,
      source: 'market-average',
    });
    const before = await g(page).state();
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.setInputFiles('#file-load', file!);
    await expect(page.locator('#floor-tabs button')).toHaveCount(2);
    expect((await g(page).state()).floors).toEqual(before.floors);
  });

  test('opens an original Oasis v2 file without complaints', async ({ page }) => {
    await open(page);
    await page.setInputFiles('#file-load', resolve(FIXTURES, 'demo-v2.json'));
    await expect(page.locator('#notice-modal')).not.toHaveClass(/show/);
    await expect(page.locator('#floor-tabs button')).toHaveCount(2);
    await expect(page.locator('#tot-containers')).toHaveText('3');
  });

  test('a malicious design file cannot run script; bad items are reported', async ({ page }) => {
    await open(page);
    await page.setInputFiles('#file-load', resolve(FIXTURES, 'evil.json'));
    await expect(page.locator('#notice-modal')).toHaveClass(/show/);
    await expect(page.locator('#notice-body li')).toHaveCount(3);
    await page.keyboard.press('Escape');
    for (const id of (await g(page).items()).map((i: any) => i.id))
      await page.evaluate((id) => {
        state.selectedId = id;
        renderProps();
      }, id);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.__pwned ?? null)).toBeNull();
    await expect(page.locator('#floor-tabs')).toContainText('<img'); // shown as text, not markup
  });

  test('a damaged autosave is repaired with a notice and a backup', async ({ page }) => {
    await open(page);
    await page.evaluate(() =>
      localStorage.setItem(
        'contain3r-autosave',
        JSON.stringify({
          floors: [
            {
              items: [
                { id: 'i1', kind: 'container', type: '45hc', x: 0, y: 0 },
                { id: 'i2', kind: 'container', type: '20std', x: 0, y: 20 },
              ],
            },
          ],
        }),
      ),
    );
    await page.reload();
    await expect(page.locator('#notice-title')).toHaveText('Autosave restored with repairs');
    expect((await g(page).items()).map((i: any) => i.id)).toEqual(['i2']);
    expect(
      await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('contain3r-autosave-backup-'))),
    ).toBe(true);
    expect((page as any)._errors).toEqual([]);
  });
});

/* ------------------------------------------------------------------ Export */
test.describe('Export', () => {
  test('PNG export downloads an image', async ({ page }) => {
    await open(page);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-export-png')]);
    const buf = readFileSync((await dl.path())!);
    expect(buf.subarray(1, 4).toString()).toBe('PNG');
  });

  test('PDF: a plan per floor, 3D page, allowance schedule that adds up; view restored', async ({ page }) => {
    await open(page);
    await page.click('#btn-add-floor');
    await page.click('#floor-tabs button >> nth=0');
    await page.click('#zoom-in');
    const view = await page.evaluate(() => ({
      scale: state.scale,
      floor: state.currentFloor,
    }));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-export-pdf')]);
    const buf = readFileSync((await dl.path())!);
    const raw = buf.toString('latin1');
    expect(raw.match(/\/Type \/Page[^s]/g)).toHaveLength(4);
    expect(buf.length).toBeLessThan(3 * 1024 * 1024);
    const text = pdfContentText(buf);
    expect(text).toContain('$45,593.00');
    expect(text).toContain('Oasis Engineering \\(MIT License\\)'); // PDF strings escape parentheses
    await page.waitForTimeout(100);
    expect(
      await page.evaluate(() => ({
        scale: state.scale,
        floor: state.currentFloor,
      })),
    ).toEqual(view);
  });
});

/* ------------------------------------------------------------------ UX */
test.describe('UX', () => {
  test('help and about dialogs; attribution present', async ({ page }) => {
    await open(page);
    await page.keyboard.press('?');
    await expect(page.locator('#help-modal')).toHaveClass(/show/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#help-modal')).not.toHaveClass(/show/);
    await page.click('#btn-about');
    await expect(page.locator('#about-modal')).toContainText('Oasis Container Home Studio');
    await expect(page.locator('#about-modal')).toContainText('MIT License');
  });

  test('phone layout: canvas fills the width, drawers open and close', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    const w = await page.evaluate(() => ({
      main: document.querySelector('.main')!.getBoundingClientRect().width,
      doc: document.documentElement.scrollWidth,
    }));
    expect(w.main).toBe(390);
    expect(w.doc).toBeLessThanOrEqual(390);
    await page.click('#btn-toggle-right');
    await expect(page.locator('#right-panel')).toBeInViewport({ ratio: 0.9 });
    await page.click('#drawer-scrim', { position: { x: 20, y: 300 } });
    await expect(page.locator('#right-panel')).not.toBeInViewport();
  });

  test.fixme('light theme — done in the Phase 2 editor (tests/e2e/editor.spec.ts); not back-ported to the classic studio', () => {});
  test.fixme('WCAG 2.2 AA: axe-core clean, keyboard selection of canvas objects — done in the Phase 2 editor (tests/e2e/editor.spec.ts); not back-ported to the classic studio', () => {});
});
