/**
 * Owner request 2026-12-23: cut sections out of any wall, lay out heating and cooling, and check a design before
 * its plans are made: will it work, structure, building code. Offline: no request leaves the machine.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { pdfText } from '../support/pdf';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';
test.beforeEach(async ({ page }) => {
  const bad: string[] = [];
  (page as any)._bad = bad;
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (/^(http:\/\/127\.0\.0\.1|file:|data:|blob:)/.test(u)) return r.continue();
    bad.push(u);
    return r.abort();
  });
  page.on('pageerror', (e) => bad.push(e.message));
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
});
test.afterEach(({ page }) => expect((page as any)._bad, 'no page errors, no requests off the machine').toEqual([]));

const doc = (page: Page) => page.evaluate(() => (window as any).__contain3r.editor.store.doc as any);
const list = async (page: Page, kind: string) => Object.values((await doc(page)).entities).filter((e: any) => e.kind === kind) as any[];
const start = async (page: Page) => {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
};
/** a point of the plan (mm) on the screen */
const at = (page: Page, x: number, y: number) =>
  page.evaluate(([x, y]) => {
    const p = (window as any).__contain3r.plan;
    const v = p.view;
    const r = p.canvas.getBoundingClientRect();
    return { x: r.left + v.width / 2 + v.panX + x * v.scale, y: r.top + v.height / 2 + v.panY + y * v.scale };
  }, [x, y] as const);
const drag = async (page: Page, a: [number, number], b: [number, number]) => {
  const [p, q] = [await at(page, ...a), await at(page, ...b)];
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move((p.x + q.x) / 2, (p.y + q.y) / 2, { steps: 4 });
  await page.mouse.move(q.x, q.y, { steps: 4 });
  await page.mouse.up();
};

test('cut-outs: drag along an outside, a shared and an interior wall; one undo each', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    const L = ed.store.activeLevelId;
    ed.run({ label: 'Test design', recipe: (d: any) => {
      d.entities.a = { id: 'a', levelId: L, kind: 'container', spec: '40std', cx: 0, cy: 0, rot: 0 };
      d.entities.b = { id: 'b', levelId: L, kind: 'container', spec: '40std', cx: 0, cy: 2438, rot: 0 };
      d.entities.w = { id: 'w', levelId: L, kind: 'wall', type: 'interior', x1: 2000, y1: -1170, x2: 2000, y2: 1170, thicknessMm: 102 };
    } });
    const p = (window as any).__contain3r.plan;
    p.fit();
    p.draw();
  });
  await page.keyboard.press('x');
  await drag(page, [-4000, -1219], [-2000, -1219]);
  await expect.poll(async () => (await list(page, 'opening')).length).toBe(1);
  const [cut] = await list(page, 'opening');
  expect(cut).toMatchObject({ type: 'cutout', hostId: 'a', side: 'N', sillMm: 0 });
  expect(Math.abs(cut.widthMm - 2000)).toBeLessThan(170);
  if ((await page.evaluate(() => (window as any).__contain3r.editor.ui.tool.kind)) !== 'cut') await page.keyboard.press('x');
  await drag(page, [-4000, 1219], [0, 1219]);
  await expect.poll(async () => (await list(page, 'join')).length).toBe(1);
  if ((await page.evaluate(() => (window as any).__contain3r.editor.ui.tool.kind)) !== 'cut') await page.keyboard.press('x');
  await drag(page, [2000, -400], [2000, 500]);
  await expect.poll(async () => (await list(page, 'wall')).length, 'the wall is in two pieces').toBe(2);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/cut.png` });
  for (let i = 0; i < 3; i++) await page.click('#btn-undo');
  expect([(await list(page, 'opening')).length, (await list(page, 'join')).length, (await list(page, 'wall')).length]).toEqual([0, 0, 1]);
});

test('build plans: heating laid out, all three checks, a rule switched on by its reader, printed in the PDF', async ({ page }) => {
  // the 3D pictures take most of a minute without a graphics card, more beside other tests
  test.setTimeout(240_000);
  await start(page);
  await page.click('#start-sample-garden-studio');
  await expect.poll(async () => (await doc(page)).name).toMatch(/^Garden studio/);
  expect((await list(page, 'device')).filter((e) => e.type === 'miniSplit'), 'samples come with units').not.toHaveLength(0);
  await page.click('#btn-file-menu');
  await page.click('#menu-build-plans');
  await page.click('#btn-build-plans-hvac');
  await expect(page.locator('#build-plans-status')).toContainText('units placed');
  expect((await list(page, 'device')).filter((e) => e.type === 'panel'), 'the wiring stays').toHaveLength(1);
  await page.check('#check-structure');
  await page.check('#check-code');
  await page.fill('#check-code-date', '2026-12-30');
  await page.click('#btn-check-design');
  await expect(page.locator('#check-results-plan')).toContainText('Nothing found');
  await expect(page.locator('#check-results-plan li[data-status="fix"]')).toHaveCount(0);
  await expect(page.locator('#check-results-structure')).toContainText('Wind, flood, seismic and soil loads were not checked');
  const code = page.locator('#check-results-code');
  await expect(code).toContainText('8th Edition');
  await expect(code).toContainText('not plan review and not permit approval');
  await expect(code.locator('li[data-result="meets"], li[data-result="below"]')).toHaveCount(0);
  // a person compares one rule with its source: it gives a result, the others still do not
  const rule = code.locator('li[data-rule="ceiling"]');
  await expect(rule.getByRole('checkbox')).toBeDisabled();
  await page.fill('#check-results-code-reviewer', 'Synthetic Reviewer');
  await rule.getByRole('checkbox').check();
  await expect(rule).toHaveAttribute('data-result', 'meets');
  await expect(rule).toContainText('Compared by Synthetic Reviewer');
  await expect(code.locator('li[data-result="meets"]')).toHaveCount(1);
  if (process.env.SHOTS) for (const [i, id] of ['build-plans-checks', 'check-results-plan', 'check-results-structure', 'check-results-code'].entries()) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.SHOTS}/dialog${i}.png` });
  }
  const dl = page.waitForEvent('download');
  await page.click('#btn-build-plans');
  await page.click('#btn-precheck-export');
  const buf = readFileSync(await (await dl).path());
  if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/plans.pdf`, buf);
  const text = await pdfText(buf);
  for (const t of ['Estimated cost', 'Not in the total', 'Cost by item', 'Plan check', 'Structural check', 'Code check', '8th Edition', 'Synthetic', 'M-101', 'Ductless indoor']) expect(text.includes(t), t).toBe(true);
  expect(/undefined|NaN/.test(text)).toBe(false);
  // show an item in the plan
  await page.locator('#check-results-structure').getByRole('button', { name: 'Show' }).first().click();
  await expect(page.locator('#build-plans-modal')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.selection.size)).toBeGreaterThan(0);
});

test('what do I need to finish: areas, a way to each open point, approval kept apart', async ({ page }) => {
  await start(page);
  await page.click('#btn-samples');
  await page.click('#sample-demonstration-home');
  await page.waitForSelector('#samples-modal', { state: 'detached' });
  const before = await doc(page);
  await page.click('#btn-file-menu');
  await page.click('#menu-readiness');
  await expect(page.locator('#readiness-counts')).toContainText('Missing information');
  await expect(page.locator('#readiness [data-area]')).toHaveCount(16);
  await expect(page.locator('[data-area=professional] .ready-pct')).toHaveText(/^\s*0 of \d+\s*$/);
  await expect(page.locator('#document-class')).toContainText('design');
  // straight to where the foundation is entered
  await page.click('[data-area=foundation] .ready-row');
  await page.locator('[data-area=foundation] button', { hasText: 'Open' }).first().click();
  await expect(page.locator('#readiness-modal')).toHaveCount(0);
  await expect(page.locator('#foundation')).toBeInViewport();
  // and to the part a finding is about
  await page.click('#btn-file-menu');
  await page.click('#menu-readiness');
  await page.click('[data-area=structure] .ready-row');
  await page.locator('[data-area=structure] button', { hasText: 'Show' }).first().click();
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.selection.size)).toBeGreaterThan(0);
  // the building site: enter a value, then say where it comes from
  await page.click('#btn-file-menu');
  await page.click('#menu-readiness');
  await page.click('[data-area=site] .ready-row');
  await page.locator('[data-area=site] button', { hasText: 'Open' }).first().click();
  // who decides here: nothing is taken for Florida before the place says so
  const who = page.locator('#place-profile');
  await expect(who).toHaveAttribute('data-place', 'unknown');
  await who.locator('summary').click();
  await expect(who.locator('[data-row=windMph]')).toHaveAttribute('data-state', 'missing');
  await expect(who.locator('[data-row=products]')).toHaveCount(0);
  await page.locator('#site-conditions [data-group=ground] summary').click();
  const frost = page.locator('[data-condition=frostIn]');
  await frost.locator('input').first().fill('36');
  await frost.locator('input').first().blur();
  await frost.getByLabel('Frost depth: source').selectOption('official');
  expect((await doc(page)).conditions).toEqual({ frostIn: { value: 36, source: 'official' } });
  // the report itself, and the same one for a second entry
  await frost.getByLabel('Frost depth: attach a file').setInputFiles({ name: 'soil-report.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 a soil report') });
  await expect(frost).toContainText('Recorded by name, size and fingerprint');
  const soil = page.locator('[data-condition=soil]');
  await soil.locator('input').first().fill('Sand');
  await soil.locator('input').first().blur();
  await soil.getByLabel('Soil: file').selectOption({ label: 'soil-report.pdf (1 KB)' });
  const site = (await doc(page)).conditions;
  expect(site.frostIn).toMatchObject({ value: 36, source: 'official', file: { name: 'soil-report.pdf', bytes: 22 } });
  expect(site.soil.file).toEqual(site.frostIn.file);
  await soil.getByLabel('Soil: file').selectOption('');
  expect((await doc(page)).conditions.soil).toEqual({ value: 'Sand', source: 'own' });
  // looking changes nothing in the design
  expect((await doc(page)).entities).toEqual(before.entities);
});

test('electric or gas: chosen once, saved with the project, and the open point is gone', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#start-sample-garden-studio');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(/^Garden studio/);
  // the way to it: File, what do I need to finish, building site
  await page.click('#btn-file-menu');
  await page.click('#menu-readiness');
  await page.click('[data-area=site] .ready-row');
  await page.locator('[data-area=site] button', { hasText: 'Open' }).first().click();
  const water = page.locator('[data-energy=water] select').first();
  await water.scrollIntoViewIfNeeded();
  await expect(water).toHaveValue('');
  await water.selectOption('gas');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.energy)).toEqual({ water: 'gas' });
  await page.click('#btn-undo');
  await expect(water).toHaveValue('');
});
