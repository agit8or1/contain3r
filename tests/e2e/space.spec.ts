import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { readPdf } from '../../packages/reports/src/pdf-read';
/* eslint-disable @typescript-eslint/no-explicit-any */

const open = async (page: Page, id: string) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate((x) => (window as any).__contain3r.editor.openSample(x), id);
  await page.click('#rtab-checks');
};
const overlay = (page: Page) => page.evaluate(() => (window as any).__contain3r.editor.ui.overlay?.parts.length ?? 0);

test('use of the floor: coloured, each kind switched off, an area explained when clicked, gone after a change', async ({ page }) => {
  await open(page, 'courtyard-six');
  await page.locator('#space-use > summary').click();
  await page.click('#btn-space-map');
  await expect(page.locator('#space-legend li')).toHaveCount(8);
  const all = await overlay(page);
  expect(all).toBeGreaterThan(10);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/space-map.png` });
  await page.locator('#space-legend [data-heat="good"] input').uncheck();
  expect(await overlay(page)).toBeLessThan(all);
  await page.locator('#space-legend [data-heat="good"] input').check();
  // a hall is chosen, as a click on the plan does
  const hall = await page.evaluate(() => {
    const { editor } = (window as any).__contain3r;
    return editor.ui.overlay.parts.find((q: any) => q.mark === 'W' && q.levelId === editor.store.activeLevelId).id as string;
  });
  await page.evaluate((id) => { const ed = (window as any).__contain3r.editor; ed.setUi({ overlay: { ...ed.ui.overlay, selected: [id] } }); }, hall);
  await expect(page.locator('#space-area')).toContainText('Needed to pass');
  await expect(page.locator('#space-area-cost')).toContainText(/about \$[\d,]+ of the estimate/);
  if (process.env.SHOTS) {
    await page.getByRole('button', { name: '3D View' }).click();
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${process.env.SHOTS}/space-map-3d.png` });
    await page.getByRole('button', { name: '2D Plan' }).click();
  }
  await page.evaluate(() => { const ed = (window as any).__contain3r.editor; const d = structuredClone(ed.store.doc); const s: any = Object.values(d.entities).find((e: any) => e.kind === 'furniture'); delete d.entities[s.id]; ed.store.load(d); });
  await expect.poll(() => overlay(page)).toBe(0);
});

test('what the floor is for: by storey, one room alone, room to use things, and compared after a change', async ({ page }) => {
  await open(page, 'family-four-bedroom');
  await page.locator('#space-use > summary').click();
  await page.click('#btn-space-map');
  await expect(page.locator('#space-legend li')).toHaveCount(8);
  const first = await overlay(page);
  await expect(page.locator('#space-legend [data-heat="use"] input')).not.toBeChecked();
  await page.locator('#space-legend [data-heat="use"] input').check();
  expect(await overlay(page)).toBeGreaterThan(first);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/space-operate.png` });
  await page.locator('#space-room').selectOption({ index: 1 });
  expect(await overlay(page)).toBeLessThan(first);
  await page.locator('#space-room').selectOption('');
  await page.locator('#space-account > summary').click();
  await expect(page.locator('#space-account [data-use="bedroom"]')).toContainText('%');
  await expect(page.locator('#space-shares')).toContainText('Halls');
  await page.click('#btn-space-keep');
  await page.evaluate(() => { const ed = (window as any).__contain3r.editor; const d = structuredClone(ed.store.doc); const e: any = Object.values(d.entities).find((x: any) => x.kind === 'furniture' && x.type === 'closet'); delete d.entities[e.id]; ed.store.load(d); });
  await expect.poll(() => overlay(page)).toBe(0);
  await page.click('#btn-space-map');
  await expect(page.locator('#space-was')).toBeVisible();
  await expect(page.locator('#space-was')).toContainText(/Score before \d+, now \d+/);
  if (process.env.SHOTS) await page.locator('#space-account').screenshot({ path: `${process.env.SHOTS}/space-account.png` });
});

test('a better use of the floor: changes listed, one left out and checked, tried and applied in one undo step', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, 'two-bedroom');
  // the sample has the better use of its floor already: one without its closets has something to gain
  await page.evaluate(async () => {
    const ed = (window as any).__contain3r.editor;
    const d = structuredClone(ed.store.doc);
    for (const e of Object.values(d.entities) as any[]) if (e.kind === 'furniture' && e.type === 'closet') delete d.entities[e.id];
    await ed.openNewDesign(d, 'Without closets');
  });
  const before = await page.evaluate(() => JSON.stringify(Object.entries((window as any).__contain3r.editor.store.doc.entities).sort(([a], [b]) => (a < b ? -1 : 1))));
  await page.locator('#space-use > summary').click();
  await page.click('#btn-space-improve');
  await page.check('#space-level-2');
  await expect(page.locator('#space-kind-wall')).toBeChecked();
  await page.click('#btn-space-go');
  await expect(page.locator('#btn-space-go')).toHaveText('Look again', { timeout: 200_000 });
  const wide = await page.evaluate(() => { const m = document.querySelector('#space-now svg')!.getBoundingClientRect(); return m.right - document.querySelector('#space')!.getBoundingClientRect().right; });
  expect(wide).toBeLessThanOrEqual(1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/space-compare.png` });
  const steps = page.locator('#space-steps li');
  const n = await steps.count();
  expect(n).toBeGreaterThan(0);
  await expect(page.locator('#space-table [data-role="score"]')).toBeVisible();
  if (n > 1) {
    await steps.last().locator('input').uncheck();
    await expect(page.locator('#space-table')).toHaveCount(0);
    await page.click('#btn-space-recheck');
    await expect(page.locator('#space-table')).toBeVisible({ timeout: 60_000 });
  }
  await expect(page.locator('#space-table [data-role="turn"]')).toContainText(/\d+ of \d+/);
  const got = page.waitForEvent('download', { timeout: 120_000 });
  await page.click('#btn-space-pdf');
  const file = await got;
  expect(file.suggestedFilename()).toMatch(/before-and-after\.pdf$/);
  if (process.env.SHOTS) await file.saveAs(`${process.env.SHOTS}/space-compare.pdf`);
  const pdf = await readPdf(new Uint8Array(readFileSync((await file.path())!)));
  const words = pdf.pages.map((p) => p.words.map((w) => w.text).join(' '));
  expect(words[0]).toContain('A better use of the floor');
  // a sheet of each, told apart by its title block
  for (const which of ['before', 'after']) expect(words.filter((w) => w.includes(`cubes): ${which}`)).length, which).toBe(1);
  await page.click('#btn-space-try');
  await expect(page.locator('#space-modal')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.trialBase !== null)).toBe(true);
  await page.evaluate(() => (window as any).__contain3r.editor.store.applyTrial('Better use of the floor'));
  expect(await page.evaluate(() => JSON.stringify(Object.entries((window as any).__contain3r.editor.store.doc.entities).sort(([a], [b]) => (a < b ? -1 : 1))))).not.toBe(before);
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await page.evaluate(() => JSON.stringify(Object.entries((window as any).__contain3r.editor.store.doc.entities).sort(([a], [b]) => (a < b ? -1 : 1))))).toBe(before);
});

test('storage: what is there, a place for what is missing, added and taken back', async ({ page }) => {
  await open(page, 'courtyard-six');
  await page.locator('#space-use > summary').click();
  await page.locator('#storage-plan > summary').click();
  await page.locator('#btn-storage').click();
  await expect(page.locator('#storage-places li').first()).toBeVisible({ timeout: 60_000 });
  const count = () => page.evaluate(() => Object.keys((window as any).__contain3r.editor.store.doc.entities).length);
  const before = await count();
  const rows = await page.locator('#storage-items li').count();
  if (process.env.SHOTS) await page.locator('#storage-plan').screenshot({ path: `${process.env.SHOTS}/storage.png` });
  await page.locator('#storage-places button').first().click();
  await expect(page.locator('#storage-items li')).toHaveCount(rows + 1, { timeout: 60_000 });
  expect(await count()).toBe(before + 1);
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await count()).toBe(before);
});

test('a better use of one part of the floor: only its changes are chosen, and the rest stays on offer', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, 'short-container-home');
  await page.locator('#space-use > summary').click();
  await page.click('#btn-space-map');
  await expect(page.locator('#space-legend li')).toHaveCount(8);
  const id = await page.evaluate(() => (window as any).__contain3r.editor.ui.overlay.parts.find((q: any) => q.mark === '?' || q.mark === '!')?.id as string);
  await page.evaluate((x) => { const ed = (window as any).__contain3r.editor; ed.setUi({ overlay: { ...ed.ui.overlay, selected: [x] } }); }, id);
  expect(id).toBeTruthy();
  await page.click('#btn-space-here', { timeout: 10_000 });
  await expect(page.locator('#space-at')).toContainText('For:');
  await page.check('#space-level-2');
  await page.click('#btn-space-go');
  await expect(page.locator('#btn-space-go')).toHaveText('Look again', { timeout: 200_000 });
  const boxes = page.locator('#space-steps input');
  const [all, some] = [await boxes.count(), await page.locator('#space-steps input:checked').count()];
  expect(await page.getByText('(on this part)').count()).toBe(some);
  await page.getByRole('button', { name: 'Choose for the whole home' }).click();
  await expect(page.locator('#space-at')).toHaveCount(0);
  expect(await page.locator('#space-steps input:checked').count()).toBe(all);
});

test('Auto-Correct and improve: a problem is corrected first, the level says how far it goes, and the design waits for a yes', async ({ page }) => {
  test.setTimeout(300_000);
  await open(page, 'two-bedroom');
  await page.evaluate(async () => {
    const ed = (window as any).__contain3r.editor;
    const d = structuredClone(ed.store.doc);
    const es = Object.values(d.entities) as any[];
    const bed = es.find((e) => e.kind === 'furniture' && /^bed/.test(e.type));
    // a chair inside a bed: something plainly wrong
    d.entities.stray = { id: 'stray', kind: 'furniture', type: 'officeChair', levelId: bed.levelId, cx: bed.cx, cy: bed.cy, rot: 0 };
    await ed.openNewDesign(d, 'With a stray chair');
  });
  const doc = () => page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.entities));
  const before = await doc();
  await page.click('#btn-correct-improve');
  await expect(page.locator('#space-modal')).toBeVisible();
  await page.check('#space-level-3');
  for (const k of ['problems', 'places', 'steel']) await expect(page.locator(`#space-kind-${k}`)).toBeChecked();
  await page.check('#space-level-1');
  await expect(page.locator('#space-kind-steel')).not.toBeChecked();
  await expect(page.locator('#space-kind-problems')).toBeChecked();
  await page.click('#btn-space-go');
  await expect(page.locator('#btn-space-go')).toHaveText('Look again', { timeout: 200_000 });
  await expect(page.locator('#space-steps li').first()).toContainText('Problems corrected first');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/improve.png` });
  expect(await doc()).toBe(before);
  await page.click('#btn-space-try');
  await expect(page.locator('#space-modal')).toHaveCount(0);
  expect(await doc()).not.toBe(before);
  await page.evaluate(() => (window as any).__contain3r.editor.store.cancelTrial());
  expect(await doc()).toBe(before);
});

test('own distances: entered, kept with the design, and the colours are asked for again', async ({ page }) => {
  await open(page, 'family-four-bedroom');
  await page.locator('#space-use > summary').click();
  await page.click('#btn-space-map');
  await expect(page.locator('#space-legend li')).toHaveCount(8);
  await page.locator('#use-distances > summary').click();
  await page.check('#distance-bedSideMm-on');
  await page.fill('#distance-bedSideMm', '3\' 6"');
  await page.press('#distance-bedSideMm', 'Enter');
  await expect(page.locator('#use-distances > summary')).toContainText('1 of your own');
  expect(await page.evaluate(() => Math.round((window as any).__contain3r.editor.store.doc.useDistances.bedSideMm))).toBe(1067);
  await expect.poll(() => overlay(page)).toBe(0);
  if (process.env.SHOTS) await page.locator('#use-distances').screenshot({ path: `${process.env.SHOTS}/distances.png` });
  await page.click('#btn-distances-usual');
  await expect(page.locator('#use-distances > summary')).toContainText('values of the program');
});

test('a red area leads to its correction, and floor too narrow to use to a better use of it', async ({ page }) => {
  await open(page, 'courtyard-six');
  // a second sofa in the place of the first one
  await page.evaluate(() => { const ed = (window as any).__contain3r.editor; const d = structuredClone(ed.store.doc); const s: any = Object.values(d.entities).find((e: any) => e.type === 'sofa'); d.entities.twice = { ...s, id: 'twice' }; ed.store.load(d); });
  await page.locator('#space-use > summary').click();
  await page.click('#btn-space-map');
  await expect(page.locator('#space-legend li')).toHaveCount(8);
  const pick = (find: string) => page.evaluate((x) => { const ed = (window as any).__contain3r.editor; const p = ed.ui.overlay.parts.find((q: any) => q.id.includes(x)); ed.setUi({ overlay: { ...ed.ui.overlay, selected: [p.id] } }); return p.id as string; }, find);
  await pick('/corner/');
  await expect(page.locator('#btn-space-here')).toBeVisible();
  await expect(page.locator('#btn-space-finding')).toHaveCount(0);
  const id = (await pick('finding/')).replace('finding/', '');
  await expect(page.locator('#btn-space-here')).toHaveCount(0);
  await page.click('#btn-space-finding');
  const line = page.locator(`[data-finding="${id}"]`);
  await expect(line).toBeInViewport({ timeout: 60_000 });
  await expect(line.locator('[data-do="correct"]')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/space-finding.png` });
});
