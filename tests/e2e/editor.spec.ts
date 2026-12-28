/**
 * Phase 2 editor (apps/web) end-to-end tests. Every major feature has at least one test.
 * Runs offline: any request that leaves the machine fails the test.
 * Test hooks: window.__contain3r = { editor, plan } (set by the plan canvas).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pdfText } from '../support/pdf';
import { largeHome } from '../support/layouts';
import { clickTool } from '../support/toolbar';

/* eslint-disable @typescript-eslint/no-explicit-any */
const ROOT = process.cwd();
const URL = '/apps/web/dist/index.html';
const LEGACY = resolve(ROOT, 'tests/fixtures/legacy');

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

async function open(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
}
const doc = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__contain3r.editor.store.doc)));
const entities = async (page: Page, kind?: string) => Object.values((await doc(page)).entities).filter((e: any) => !kind || e.kind === kind) as any[];
async function screenOf(page: Page, id: string) {
  return (await page.evaluate((i) => (window as any).__contain3r.plan.screenOf(i), id)) as { x: number; y: number };
}
async function scale(page: Page) {
  return (await page.evaluate(() => (window as any).__contain3r.plan.view.scale)) as number;
}
/** Drag a palette item to a page position. */
async function dragFromPalette(page: Page, paletteId: string, x: number, y: number, shift = false) {
  const b = (await page.locator(`#${paletteId}`).boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + 10);
  await page.mouse.down();
  await page.mouse.move(x - 30, y - 30, { steps: 5 });
  await page.mouse.move(x, y, { steps: 5 });
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.up();
  if (shift) await page.keyboard.up('Shift');
}
async function canvasCenter(page: Page) {
  const b = (await page.locator('#plan').boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function loadDesign(page: Page, design: unknown) {
  await page.evaluate((json) => (window as any).__contain3r.editor.importFile(json, 'test.contain3r.json'), JSON.stringify(design));
  await page.waitForFunction(() => (window as any).__contain3r.editor.ui.saveStatus === 'saved' || true);
}
async function savedState(page: Page) {
  await expect(page.locator('#save-state')).toHaveText('All changes saved', { timeout: 10_000 });
}

test.describe('load', () => {
  test('starts with an empty design, no errors, offline', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('Contain3r');
    await expect(page.locator('#project-name')).toHaveValue('Untitled design');
    expect(await entities(page)).toHaveLength(0);
    expect(await page.evaluate(() => document.fonts.check('12px Inter'))).toBe(true);
  });
  test('works when opened from disk (file://)', async ({ page }) => {
    await page.goto('file://' + resolve(ROOT, 'apps/web/dist/index.html'));
    await page.waitForFunction(() => (window as any).__contain3r?.plan);
    await dragFromPalette(page, 'pal-20std', ...Object.values(await canvasCenter(page)) as [number, number]);
    expect(await entities(page, 'container')).toHaveLength(1);
  });
  test('the root URL opens the new editor, over http and from disk (ADR 0011)', async ({ page }) => {
    await page.goto('/');
    await page.waitForURL('**/apps/web/dist/index.html');
    await page.waitForFunction(() => (window as any).__contain3r?.plan);
    await page.goto('file://' + resolve(ROOT, 'index.html'));
    await page.waitForURL('**/apps/web/dist/index.html');
    await page.waitForFunction(() => (window as any).__contain3r?.plan);
  });
  test('attribution and licence are shown in About', async ({ page }) => {
    await open(page);
    await clickTool(page, '#btn-about');
    await expect(page.locator('#about-modal')).toContainText('Copyright © 2025 Oasis Engineering');
    await expect(page.locator('#about-modal')).toContainText('MIT License');
    await page.keyboard.press('Escape');
    await expect(page.locator('#about-modal')).toHaveCount(0);
  });
});

test.describe('placing and snapping', () => {
  test('drag from the library places a container; a second one snaps face-to-face exactly', async ({ page }) => {
    await open(page);
    const c = await canvasCenter(page);
    await dragFromPalette(page, 'pal-40hc', c.x, c.y);
    const [a] = await entities(page, 'container');
    expect(a.spec).toBe('40hc');
    const sa = await screenOf(page, a.id);
    const k = await scale(page);
    // drop the second box roughly one width below, 6 px off — it must snap to the shared face
    await dragFromPalette(page, 'pal-40hc', sa.x + 4, sa.y + 2438 * k + 6);
    const cs = await entities(page, 'container');
    expect(cs).toHaveLength(2);
    const b = cs.find((x) => x.id !== a.id);
    expect(b.cy - a.cy).toBeCloseTo(2438, 6);
    expect(b.cx).toBeCloseTo(a.cx, 6);
    await page.click('#rtab-checks');
    await expect(page.locator('#checks-pane')).not.toContainText('Overlap');
  });
  test('click-to-place mode with Shift keeps placing; Esc stops', async ({ page }) => {
    await open(page);
    await page.locator('#pal-20hc').click();
    const c = await canvasCenter(page);
    await page.keyboard.down('Shift');
    await page.mouse.click(c.x - 200, c.y - 150);
    await page.mouse.click(c.x + 200, c.y + 150);
    await page.keyboard.up('Shift');
    await expect(page.locator('.canvas-hint')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.canvas-hint')).toHaveCount(0);
    expect(await entities(page, 'container')).toHaveLength(2);
  });
  test('keyboard: Enter on a library item adds it at the view centre', async ({ page }) => {
    await open(page);
    await page.locator('#pal-10std').focus();
    await page.keyboard.press('Enter');
    expect(await entities(page, 'container')).toHaveLength(1);
  });
  test('openings attach to the nearest container wall and slide along it', async ({ page }) => {
    await open(page);
    const c = await canvasCenter(page);
    await dragFromPalette(page, 'pal-40std', c.x, c.y);
    const [box] = await entities(page, 'container');
    const k = await scale(page);
    await page.click('#tab-openings');
    await dragFromPalette(page, 'pal-door', c.x + 100, c.y - (2438 / 2) * k + 3);
    const [o] = await entities(page, 'opening');
    expect(o.hostId).toBe(box.id);
    expect(o.side).toBe('N');
    const off0 = o.offsetMm;
    // slide it along the wall
    const p = await screenOf(page, o.id);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 60, p.y, { steps: 6 });
    await page.mouse.up();
    const [o2] = await entities(page, 'opening');
    expect(o2.offsetMm).toBeGreaterThan(off0 + 500);
    expect(o2.hostId).toBe(box.id);
    // the opening follows its container when the container moves
    await page.evaluate(([id]) => {
      const ed = (window as any).__contain3r.editor;
      ed.store.setSelection([id]);
    }, [box.id]);
    await page.locator('#plan').focus();
    await page.keyboard.press('Shift+ArrowRight');
    const moved = (await doc(page)).entities[box.id];
    expect(moved.cx - box.cx).toBeCloseTo(304.8, 6);
    expect((await doc(page)).entities[o.id].offsetMm).toBe(o2.offsetMm);
  });
  test('wall tool draws orthogonal walls in a chain', async ({ page }) => {
    await open(page);
    await page.click('#tab-walls');
    await page.click('#btn-draw-wall');
    const c = await canvasCenter(page);
    await page.mouse.click(c.x - 100, c.y);
    await page.mouse.click(c.x + 100, c.y + 7); // not quite level: ortho makes it horizontal
    await page.mouse.click(c.x + 100, c.y + 150);
    await page.keyboard.press('Escape');
    const ws = await entities(page, 'wall');
    expect(ws).toHaveLength(2);
    expect(ws[0].y1).toBeCloseTo(ws[0].y2, 6);
    expect(ws[1].x1).toBeCloseTo(ws[1].x2, 6);
  });
  test('walls are drawn by dragging, from the 3D view too, and resized by their ends', async ({ page }) => {
    await open(page);
    await page.click('#view-3d');
    await page.click('#tab-walls');
    await page.click('#btn-draw-wall');
    await expect(page.locator('#plan')).toBeVisible(); // the plan opens beside the 3D view
    await page.click('#view-2d');
    const c = await canvasCenter(page);
    const drag = async (x0: number, y0: number, x1: number, y1: number) => {
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 });
      await page.mouse.move(x1, y1, { steps: 4 });
      await page.mouse.up();
    };
    // a room of four walls, each one drag
    await drag(c.x - 100, c.y + 60, c.x + 100, c.y + 60);
    await drag(c.x + 100, c.y + 60, c.x + 100, c.y + 200);
    await drag(c.x + 100, c.y + 200, c.x - 100, c.y + 200);
    await drag(c.x - 100, c.y + 200, c.x - 100, c.y + 60);
    await page.keyboard.press('Escape');
    const ws = await entities(page, 'wall');
    expect(ws).toHaveLength(4);
    // drag the end of the first wall: it gets longer and the room stays closed
    await page.mouse.click(c.x, c.y + 60);
    await drag(c.x + 100, c.y + 60, c.x + 160, c.y + 60);
    const after = await entities(page, 'wall');
    const by = (w: any) => after.find((x) => x.id === w.id)!;
    expect(by(ws[0]).x2).toBeGreaterThan(ws[0].x2 + 300);
    expect(by(ws[1]).x1).toBeCloseTo(by(ws[0]).x2, 3);
    expect(by(ws[1]).x2).toBeCloseTo(by(ws[0]).x2, 3);
    expect(by(ws[2]).x1).toBeCloseTo(by(ws[0]).x2, 3);
    expect(by(ws[3])).toEqual(ws[3]);
    await page.click('#btn-undo');
    expect((await entities(page, 'wall')).find((x) => x.id === ws[0].id)!.x2).toBeCloseTo(ws[0].x2, 6);
  });
  test('furniture and outdoor items can be placed', async ({ page }) => {
    await open(page);
    const c = await canvasCenter(page);
    await page.click('#tab-furniture');
    await dragFromPalette(page, 'pal-sofa', c.x, c.y);
    await page.click('#tab-outdoor');
    await dragFromPalette(page, 'pal-deck', c.x, c.y + 200);
    expect(await entities(page, 'furniture')).toHaveLength(1);
    expect(await entities(page, 'outdoor')).toHaveLength(1);
  });
});

test.describe('editing', () => {
  test('typed dimensions are exact: X = 10\'-0" puts the left edge at 3048 mm', async ({ page }) => {
    await open(page);
    const c = await canvasCenter(page);
    await dragFromPalette(page, 'pal-40hc', c.x, c.y);
    const x = page.locator('#prop-x');
    await x.fill(`10'`);
    await x.press('Enter');
    const [box] = await entities(page, 'container');
    expect(box.cx - 12192 / 2).toBe(3048);
    await expect(x).toHaveValue(`10'-0"`);
    // metric input is accepted too
    await x.fill('3.5 m');
    await x.press('Enter');
    expect((await entities(page, 'container'))[0].cx - 6096).toBeCloseTo(3500, 9);
    // invalid input is flagged and not applied
    await x.fill('ten feet');
    await x.press('Enter');
    await expect(x).toHaveAttribute('aria-invalid', 'true');
    expect((await entities(page, 'container'))[0].cx - 6096).toBeCloseTo(3500, 9);
  });
  test('drag-move is one undo step; undo/redo by button and keyboard', async ({ page }) => {
    await open(page);
    const c = await canvasCenter(page);
    await dragFromPalette(page, 'pal-20std', c.x, c.y);
    const [a] = await entities(page, 'container');
    const p = await screenOf(page, a.id);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(p.x + i * 17, p.y + i * 9);
    await page.mouse.up();
    const moved = (await entities(page, 'container'))[0];
    expect(moved.cx).not.toBe(a.cx);
    await page.click('#btn-undo');
    expect((await entities(page, 'container'))[0].cx).toBe(a.cx);
    await page.click('#btn-redo');
    expect((await entities(page, 'container'))[0].cx).toBe(moved.cx);
    await page.locator('#plan').focus();
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    expect(await entities(page, 'container')).toHaveLength(0);
    await page.keyboard.press('Control+y');
    expect(await entities(page, 'container')).toHaveLength(1);
  });
  test('rotate, duplicate, delete, select-all, box-select, group', async ({ page }) => {
    await open(page);
    const c = await canvasCenter(page);
    await dragFromPalette(page, 'pal-20std', c.x, c.y);
    await page.locator('#plan').focus();
    await page.keyboard.press('r');
    expect((await entities(page, 'container'))[0].rot).toBe(90);
    // its door end looks down the plan: top to bottom it looks up, left to right it stays
    await page.keyboard.press('m');
    expect((await entities(page, 'container'))[0].rot).toBe(90);
    await page.keyboard.press('Shift+M');
    expect((await entities(page, 'container'))[0].rot).toBe(270);
    await page.locator('#act-mirror').click({ modifiers: ['Shift'] });
    expect((await entities(page, 'container'))[0].rot).toBe(90);
    await page.locator('#plan').focus();
    await page.keyboard.press('d');
    expect(await entities(page, 'container')).toHaveLength(2);
    await page.keyboard.press('Control+a');
    expect(await page.evaluate(() => (window as any).__contain3r.editor.store.selection.size)).toBe(2);
    await page.keyboard.press('Control+g');
    const g = await entities(page, 'container');
    expect(g[0].groupId).toBeTruthy();
    expect(g[0].groupId).toBe(g[1].groupId);
    await page.keyboard.press('Escape');
    // box select from empty space
    const b = (await page.locator('#plan').boundingBox())!;
    await page.mouse.move(b.x + 5, b.y + 60);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width - 5, b.y + b.height - 5, { steps: 5 });
    await page.mouse.up();
    expect(await page.evaluate(() => (window as any).__contain3r.editor.store.selection.size)).toBe(2);
    await page.keyboard.press('Delete');
    expect(await entities(page, 'container')).toHaveLength(0);
  });
  test('keyboard-only selection with [ and ] and arrow nudges (1 inch)', async ({ page }) => {
    await open(page);
    await page.locator('#pal-20std').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.locator('#plan').focus();
    await page.keyboard.press(']');
    const [a] = await entities(page, 'container');
    expect(await page.evaluate(() => [...(window as any).__contain3r.editor.store.selection])).toEqual([a.id]);
    await page.keyboard.press('ArrowLeft');
    expect((await entities(page, 'container'))[0].cx).toBeCloseTo(a.cx - 25.4, 9);
  });
  test('combine two touching containers: engineering warning and wall-removal quantity', async ({ page }) => {
    await open(page);
    await loadDesign(page, {
      ...largeHome(2, { levels: 1, name: 'Pair' }),
    });
    await page.evaluate(() => {
      const ed = (window as any).__contain3r.editor;
      const ids = Object.values(ed.store.doc.entities)
        .filter((e: any) => e.kind === 'join')
        .map((e: any) => e.id);
      ed.store.execute({ label: 'x', recipe: (d: any) => ids.forEach((i: string) => delete d.entities[i]) });
      ed.store.setSelection(Object.values(ed.store.doc.entities).filter((e: any) => e.kind === 'container').map((e: any) => e.id));
    });
    await page.click('#act-combine');
    await page.click('#rtab-checks');
    await expect(page.locator('#checks-pane')).toContainText('engineer');
    await page.click('#rtab-qty');
    await expect(page.locator('#qty-table')).toContainText('engineering');
  });
});

test.describe('levels and 3D', () => {
  test('stack above creates the next level and aligns corner castings', async ({ page }) => {
    await open(page);
    const c = await canvasCenter(page);
    await dragFromPalette(page, 'pal-40hc', c.x, c.y);
    await page.click('#act-stack');
    const d = await doc(page);
    expect(d.levels).toHaveLength(2);
    const cs = Object.values(d.entities).filter((e: any) => e.kind === 'container') as any[];
    expect(cs).toHaveLength(2);
    expect(cs[0].cx).toBe(cs[1].cx);
    expect(cs[0].cy).toBe(cs[1].cy);
    await expect(page.locator('#status-level')).toHaveText('Level 2');
    await expect(page.locator('#prop-support')).toContainText('castings');
    await page.click('#rtab-levels');
    await expect(page.locator('#levels-pane li')).toHaveCount(2);
    await expect(page.locator('#levels-pane')).toContainText(`floor at 9'-6"`);
    await page.keyboard.press('PageDown');
    await expect(page.locator('#status-level')).toHaveText('Ground');
  });
  test('levels can be added, renamed, reordered and deleted (with undo)', async ({ page }) => {
    await open(page);
    await page.click('#rtab-levels');
    await page.click('#btn-add-level');
    await page.click('#btn-add-level');
    await expect(page.locator('#levels-pane li')).toHaveCount(3);
    await page.getByRole('button', { name: 'Rename Level 3' }).click();
    await page.getByLabel('Level name').fill('Roof terrace');
    await page.getByLabel('Level name').press('Enter');
    await expect(page.locator('#levels-pane')).toContainText('Roof terrace');
    await page.getByRole('button', { name: 'Move Roof terrace down' }).click();
    expect((await doc(page)).levels.map((l: any) => l.name)).toEqual(['Ground', 'Roof terrace', 'Level 2']);
    await page.getByRole('button', { name: 'Delete Roof terrace' }).click();
    expect((await doc(page)).levels).toHaveLength(2);
    await page.click('#btn-undo');
    expect((await doc(page)).levels).toHaveLength(3);
  });
  test('3D preview shows every level and follows edits', async ({ page }) => {
    await open(page);
    await loadDesign(page, largeHome(16));
    await page.click('#view-3d');
    await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
    const s = await page.evaluate(() => (window as any).__contain3r3d.stats());
    const n = (await entities(page)).filter((e: any) => e.kind !== 'join').length;
    expect(s.objects).toBe(n);
    await page.evaluate(() => {
      const ed = (window as any).__contain3r.editor;
      const id = Object.keys(ed.store.doc.entities).find((k: string) => ed.store.doc.entities[k].kind === 'furniture');
      ed.store.setSelection([id]);
    });
    await page.keyboard.press('2');
    // deleting while in 3D through the inspector updates the scene
    await page.click('#act-delete');
    await expect.poll(() => page.evaluate(() => (window as any).__contain3r3d.stats().objects)).toBe(n - 1);
    await page.keyboard.press('1');
    await expect(page.locator('#plan')).toBeVisible();
  });
});

test.describe('persistence and projects', () => {
  test('autosaves to IndexedDB and restores after reload', async ({ page }) => {
    await open(page);
    await page.locator('#project-name').fill('Lake house');
    await page.locator('#project-name').press('Enter');
    const c = await canvasCenter(page);
    await dragFromPalette(page, 'pal-40hc', c.x, c.y);
    await dragFromPalette(page, 'pal-20hc', c.x, c.y + 250);
    await savedState(page);
    const before = await doc(page);
    await page.reload();
    await page.waitForFunction(() => (window as any).__contain3r?.plan);
    const after = await doc(page);
    expect(after.name).toBe('Lake house');
    expect(after.entities).toEqual(before.entities);
    expect(after.id).toBe(before.id);
  });
  test('multiple projects: new, switch, duplicate, delete', async ({ page }) => {
    await open(page);
    await page.locator('#project-name').fill('First');
    await page.locator('#project-name').press('Enter');
    await page.locator('#pal-20std').focus();
    await page.keyboard.press('Enter');
    await savedState(page);
    await page.click('#btn-file-menu');
    await page.click('#menu-new');
    await expect(page.locator('#project-name')).toHaveValue('Untitled design');
    expect(await entities(page)).toHaveLength(0);
    await savedState(page);
    await page.click('#btn-file-menu');
    await page.click('#menu-projects');
    const rows = page.locator('#projects-modal tbody tr');
    await expect(rows).toHaveCount(2);
    await rows.filter({ hasText: 'First' }).getByRole('button', { name: 'Open' }).click();
    await expect(page.locator('#project-name')).toHaveValue('First');
    expect(await entities(page, 'container')).toHaveLength(1);
    await page.click('#btn-file-menu');
    await page.click('#menu-duplicate');
    await expect(page.locator('#project-name')).toHaveValue('First (copy)');
    await page.click('#btn-file-menu');
    await page.click('#menu-projects');
    await expect(rows).toHaveCount(3);
    page.once('dialog', (d) => d.accept());
    await rows.filter({ hasText: 'Untitled design' }).getByRole('button', { name: /Delete/ }).click();
    await expect(rows).toHaveCount(2);
  });
  test('save to file and open it again round-trips the design exactly', async ({ page }) => {
    await open(page);
    await loadDesign(page, largeHome(16));
    const before = await doc(page);
    const dl = page.waitForEvent('download');
    await page.keyboard.press('Control+s');
    const file = await (await dl).path();
    const text = readFileSync(file, 'utf8');
    const parsed = JSON.parse(text);
    expect(parsed.schema).toBe('contain3r/design');
    expect(parsed.schemaVersion).toBe(4);
    await page.locator('#file-open').setInputFiles({ name: 'copy.contain3r.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await expect.poll(async () => (await doc(page)).id).not.toBe(before.id); // same id exists → imported as a new project
    const after = await doc(page);
    expect(after.entities).toEqual(before.entities);
    expect(after.levels).toEqual(before.levels);
  });
  test('opens classic studio files (v2) with the same contents', async ({ page }) => {
    await open(page);
    await page.locator('#file-open').setInputFiles(resolve(LEGACY, 'demo-v2.json'));
    await expect(page.locator('#notice-modal')).toContainText('Classic design imported');
    await page.locator('#notice-modal').getByRole('button', { name: 'OK' }).click();
    const d = await doc(page);
    const es = Object.values(d.entities) as any[];
    expect(d.levels).toHaveLength(2);
    expect(es.filter((e) => e.kind === 'container')).toHaveLength(3);
    expect(es.filter((e) => e.kind === 'opening')).toHaveLength(5);
    expect(es.filter((e) => e.kind === 'opening' && e.hostId)).toHaveLength(5);
    expect(es.filter((e) => e.kind === 'furniture')).toHaveLength(1);
    expect(es.filter((e) => e.kind === 'wall')).toHaveLength(1);
    expect(es.filter((e) => e.kind === 'outdoor')).toHaveLength(1);
  });
  test('malicious files cannot run script and bad records are reported', async ({ page }) => {
    await open(page);
    await page.locator('#file-open').setInputFiles(resolve(LEGACY, 'evil.json'));
    await expect(page.locator('#notice-modal')).toBeVisible();
    await expect(page.locator('#notice-items')).toContainText('removed');
    await page.locator('#notice-modal').getByRole('button', { name: 'OK' }).click();
    await page.click('#rtab-levels');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
    // only the library's own pictures: nothing the file brought in
    const imgs = await page.locator('img').evaluateAll((l) => l.map((i) => i.getAttribute('src') ?? ''));
    expect(imgs.filter((s) => !/^http:\/\/127\.0\.0\.1:\d+\/apps\/web\/assets\/thumbs\/pal-[\w-]+\.webp$/.test(s))).toEqual([]);
  });
  test('rejects files that are not designs', async ({ page }) => {
    await open(page);
    await page.locator('#file-open').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
    await expect(page.locator('#notice-modal')).toContainText('could not be opened');
  });
  test('imports the classic studio autosave on first run', async ({ page }) => {
    await page.goto(URL);
    await page.evaluate((raw) => localStorage.setItem('contain3r-autosave', raw), readFileSync(resolve(LEGACY, 'demo-v2.json'), 'utf8'));
    // fresh storage: delete the project the first visit created
    await page.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('contain3r'); q.onsuccess = q.onerror = q.onblocked = () => r(null); }));
    await page.reload();
    await expect(page.locator('#notice-modal')).toContainText('Classic design imported');
    expect(await entities(page, 'container')).toHaveLength(3);
  });
});

test.describe('quantities, allowances and export', () => {
  test('quantities update on change; allowances are labelled published averages; unpriced items say No price', async ({ page }) => {
    await open(page);
    await page.locator('#pal-40hc').focus();
    await page.keyboard.press('Enter');
    await page.locator('#pal-45hc').focus();
    await page.keyboard.press('Enter');
    await page.click('#rtab-qty');
    await expect(page.locator('#qty-table')).toContainText("40' High Cube");
    await expect(page.locator('#allowance-notice')).toContainText('Not an estimate or a quote');
    await expect(page.locator('#unpriced')).toContainText('No price');
    await expect(page.locator('#unpriced')).toContainText("45' High Cube");
    const total1 = await page.locator('#allowance-total').textContent();
    // edit a rate: becomes "user"
    await page.click('#btn-edit-allowances');
    await expect(page.locator('#allowances-disclaimer')).toContainText('NOT an estimate');
    const inp = page.locator('#allowances-table input[data-key="container.40hc"]');
    await inp.fill('1000');
    await inp.press('Enter');
    await expect(page.locator('#allowances-table')).toContainText('user-entered');
    // a rate used only by the build plans' cost pages is edited in the same table
    const crane = page.locator('#allowances-table tr', { has: page.locator('input[data-key="plan.crane"]') });
    await expect(crane).toContainText('published average');
    await crane.locator('input').fill('900');
    await crane.locator('input').press('Enter');
    await expect(crane).toContainText('user-entered');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('#allowance-total')).not.toHaveText(total1!);
    await expect(page.locator('#allowance-total')).not.toHaveText('');
    await page.click('#btn-edit-allowances');
    await expect(page.locator('#allowances-table input[data-key="container.40hc"]')).toHaveValue('1000.00');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('#allowance-table')).toContainText('$1,000.00');
  });
  test('PDF drawing set: every level, quantities, placeholder labels and attribution', async ({ page }) => {
    await open(page);
    await loadDesign(page, largeHome(16));
    await page.click('#btn-file-menu');
    const dl = page.waitForEvent('download');
    await page.click('#menu-export-pdf');
    const buf = readFileSync(await (await dl).path());
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    const text = await pdfText(buf);
    expect(text).toContain('Plan');
    expect(text).toContain('Ground');
    expect(text).toContain('Level 2');
    expect(text).toContain('published average');
    expect(text).toContain('Oasis Engineering');
    expect(text).toContain('not a permit approval');
    // plan sheets are vector, to a standard scale, on ANSI B (17 × 11 in = 1224 × 792 pt)
    expect(text).toContain('Floor plan');
    expect(text).toMatch(/Scale\s+1\/\d+" = 1'-0"/);
    expect(buf.toString('latin1')).toMatch(/\/MediaBox \[0 0 1224\.?0* 792\.?0*\]/);
  });
  test('SVG plan sheet export: to scale, with title block and notices', async ({ page }) => {
    await open(page);
    await loadDesign(page, largeHome(16));
    await page.click('#btn-file-menu');
    const dl = page.waitForEvent('download');
    await page.click('#menu-export-svg');
    const d = await dl;
    expect(d.suggestedFilename()).toMatch(/plan\.svg$/);
    const svg = readFileSync(await d.path(), 'utf8');
    expect(svg).toContain('width="431.8mm" height="279.4mm"');
    expect(svg).toMatch(/Scale 1\/\d+&quot; = 1&#39;-0&quot;/);
    expect(svg).toContain('Oasis Engineering');
    expect(svg).toContain('not a permit approval');
    expect(svg).not.toContain('<script');
  });
  test('PNG export of the plan', async ({ page }) => {
    await open(page);
    await loadDesign(page, largeHome(16));
    await page.click('#btn-file-menu');
    const dl = page.waitForEvent('download');
    await page.click('#menu-export-png');
    const buf = readFileSync(await (await dl).path());
    expect(buf.subarray(1, 4).toString()).toBe('PNG');
    expect(buf.length).toBeGreaterThan(20_000);
  });
});

test.describe('settings, mobile and accessibility', () => {
  test('theme and units persist', async ({ page }) => {
    await open(page);
    await clickTool(page, '#btn-theme');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.selectOption('#prop-units', 'metric');
    await page.locator('#pal-20std').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#prop-x')).not.toHaveValue(/'/);
    await savedState(page);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect((await doc(page)).units).toBe('metric');
  });
  test('phone layout: library and inspector open as drawers; touch placement works', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    (page as any)._external = [];
    (page as any)._errors = [];
    page.on('pageerror', (e) => (page as any)._errors.push(e.message));
    await open(page);
    await expect(page.locator('#left-panel')).not.toBeInViewport();
    await page.click('#btn-toggle-left');
    await expect(page.locator('#left-panel')).toBeInViewport();
    await page.locator('#pal-20std').click();
    await expect(page.locator('#left-panel')).not.toBeInViewport(); // drawer closes for placement
    const c = await canvasCenter(page);
    await page.touchscreen.tap(c.x, c.y);
    expect(await entities(page, 'container')).toHaveLength(1);
    await page.click('#btn-toggle-right');
    await expect(page.locator('#right-panel')).toBeInViewport();
    expect((page as any)._errors).toEqual([]);
    await ctx.close();
  });
  test('no serious or critical axe violations (empty and populated, both themes)', async ({ page }) => {
    await open(page);
    const scan = async () => (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ") + " " + (n.any[0]?.message ?? "")).join(" | ")}`);
    expect(await scan()).toEqual([]);
    await loadDesign(page, largeHome(16));
    await page.evaluate(() => {
      const ed = (window as any).__contain3r.editor;
      ed.store.setSelection([Object.keys(ed.store.doc.entities).find((k) => ed.store.doc.entities[k].kind === 'container')]);
    });
    expect(await scan()).toEqual([]);
    await clickTool(page, '#btn-theme');
    expect(await scan()).toEqual([]);
    await page.click('#btn-help');
    expect(await scan()).toEqual([]);
  });
});

test('dragging a container takes the furniture and inner walls in it along, as one undo step', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    const ed = (window as any).__contain3r.editor;
    const d = JSON.parse(JSON.stringify(ed.store.doc));
    const levelId = d.levels[0].id;
    d.entities = {
      box: { id: 'box', levelId, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 },
      next: { id: 'next', levelId, kind: 'container', spec: '40hc', cx: 0, cy: 8000, rot: 0 },
      stove: { id: 'stove', levelId, kind: 'furniture', type: 'stove', cx: 4000, cy: -600, rot: 0 },
      sofa: { id: 'sofa', levelId, kind: 'furniture', type: 'sofa', cx: 0, cy: 8000, rot: 0 },
      wall: { id: 'wall', levelId, kind: 'wall', type: 'interior', x1: 2000, y1: -1219, x2: 2000, y2: 1219, thicknessMm: 102 },
    };
    await ed.openNewDesign(d, 'test');
    (window as any).__contain3r.plan.fit?.();
  });
  const before = (await doc(page)).entities as any;
  const p = await screenOf(page, 'box');
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 40, p.y - 30, { steps: 4 });
  await page.mouse.move(p.x + 80, p.y - 60, { steps: 4 });
  await page.mouse.up();
  const after = (await doc(page)).entities as any;
  const dx = after.box.cx - before.box.cx;
  const dy = after.box.cy - before.box.cy;
  expect(Math.hypot(dx, dy)).toBeGreaterThan(500);
  expect(after.stove.cx - before.stove.cx).toBeCloseTo(dx, 3);
  expect(after.stove.cy - before.stove.cy).toBeCloseTo(dy, 3);
  expect(after.wall.x1 - before.wall.x1).toBeCloseTo(dx, 3);
  expect(after.wall.y2 - before.wall.y2).toBeCloseTo(dy, 3);
  expect(after.sofa).toEqual(before.sofa);
  expect(await page.evaluate(() => [...(window as any).__contain3r.editor.store.selection])).toEqual(['box']);
  await page.click('#btn-undo');
  expect((await doc(page)).entities).toEqual(before);
});
