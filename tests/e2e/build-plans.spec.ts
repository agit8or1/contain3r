/**
 * Owner requests 2026-12-22: samples sorted by containers, a 6-container home with a large kitchen and theater,
 * bathroom sizes, outlets and switches, and one PDF of the build plans. Offline: no request leaves the machine.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { pdfText } from '../support/pdf';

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

const doc = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__contain3r.editor.store.doc)));
const devices = async (page: Page) => Object.values((await doc(page)).entities).filter((e: any) => e.kind === 'device') as any[];
const start = async (page: Page) => {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
};

test('samples: sorted and grouped by containers, filtered and searched', async ({ page }) => {
  await start(page);
  await page.click('#btn-samples');
  await expect(page.locator('.sample-group').first()).toContainText('1 container');
  const counts = async () => (await page.locator('.sample-facts').allTextContents()).map((t) => Number(/(\d+) containers?/.exec(t)![1]));
  const up = await counts();
  expect(up).toEqual([...up].sort((a, b) => a - b));
  await page.selectOption('#samples-sort', 'boxesDown');
  const down = await counts();
  expect(down).toEqual([...down].sort((a, b) => b - a));
  await page.selectOption('#samples-size', { label: '5 or 6' });
  for (const n of await counts()) expect([5, 6]).toContain(n);
  await page.fill('#samples-find', 'theater kitchen');
  await expect(page.locator('#sample-kitchen-theater-six')).toBeVisible();
  await page.fill('#samples-find', 'no such home');
  await expect(page.locator('#samples-none')).toBeVisible();
  await page.fill('#samples-find', '');
  // the 6-container home with the large kitchen and theater opens, wired
  await page.click('#sample-kitchen-theater-six');
  await expect(page.locator('#samples-modal')).toHaveCount(0);
  const es = Object.values((await doc(page)).entities) as any[];
  expect(es.filter((e) => e.kind === 'container')).toHaveLength(6);
  // a row of three and an armchair at each side: a seat for everyone who sleeps here
  expect(es.filter((e) => e.type === 'theaterSeats').length).toBeGreaterThan(0);
  expect((await devices(page)).length).toBeGreaterThan(30);
});

test('design wizard: six containers with a large kitchen and theater, sized bathrooms, and what fits each layout', async ({ page }) => {
  await start(page);
  await page.click('#btn-wizard');
  await expect(page.locator('#wizard-fits-side')).toHaveText(/^\d+ to \d+$/);
  await page.selectOption('#wizard-kitchen', 'large');
  await page.selectOption('#wizard-theater', '2');
  await page.selectOption('#wizard-containers', '6');
  await page.selectOption('#wizard-bathroom-1', 'walkIn');
  await page.selectOption('#wizard-bathroom-1-size', 'large');
  await expect(page.locator('#wizard-plan')).toContainText('6 containers');
  await expect(page.locator('#wizard-plan')).toContainText('Large walk-in shower bathroom');
  // a number a layout cannot have: it says so and offers those that can
  await page.selectOption('#wizard-containers', { label: '12' });
  await page.check('#wizard-layouts input[value="pinwheel"]', { force: true });
  await expect(page.locator('#wizard-containers-misfit')).toContainText('Layouts that take 12');
  await page.click('#btn-wizard-layout-side');
  await expect(page.locator('#wizard-plan')).toContainText('12 containers');
  await page.selectOption('#wizard-containers', '6');
  await expect(page.locator('#wizard-foundation')).toHaveValue('');
  await page.selectOption('#wizard-foundation', 'slab');
  await page.uncheck('#wizard-sealing');
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0);
  const made = await doc(page);
  expect([made.foundation?.system, made.insulation?.surfaces['exterior-wall'], made.roofing?.system, made.weatherproofing]).toEqual(['slab', 'main', 'factory', undefined]);
  const es = Object.values(made.entities) as any[];
  expect(es.filter((e) => e.kind === 'container')).toHaveLength(6);
  expect(es.some((e) => e.type === 'island') && es.some((e) => e.type === 'theaterScreen') && es.some((e) => e.type === 'showerLarge')).toBe(true);
  expect((await devices(page)).some((e) => e.type === 'panel')).toBe(true);
});

test('electrical: laid out from the library, kept when edited, undone in one step', async ({ page }) => {
  await start(page);
  await page.click('#btn-wizard');
  await page.uncheck('#wizard-electrical');
  await page.uncheck('#wizard-hvac');
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0);
  expect(await devices(page)).toHaveLength(0);
  await page.getByRole('tab', { name: 'Electrical' }).click();
  await page.click('#btn-electrical-layout');
  await expect.poll(async () => (await devices(page)).length).toBeGreaterThan(20);
  const n = (await devices(page)).length;
  await page.click('#btn-electrical-layout');
  await page.waitForTimeout(300);
  expect((await devices(page)).length, 'again: replaced, not doubled').toBe(n);
  await page.click('#btn-undo');
  await page.click('#btn-undo');
  await expect.poll(async () => (await devices(page)).length).toBe(0);
});

test('build plans: one PDF with drawings, cut lists, electrical and plumbing', async ({ page }) => {
  // the 3D pictures take most of a minute without a graphics card, more beside other tests
  test.setTimeout(240_000);
  await start(page);
  await page.click('#start-sample-garden-studio');
  await expect.poll(async () => (await doc(page)).name).toMatch(/^Garden studio/);
  await page.click('#btn-file-menu');
  await page.click('#menu-build-plans');
  await expect(page.locator('#btn-build-plans-electrical')).toHaveText('Lay out electrical again');
  const dl = page.waitForEvent('download');
  await page.click('#btn-build-plans');
  await expect(page.locator('#export-precheck')).toContainText('nothing that will not work as drawn');
  await page.click('#btn-precheck-export');
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/build-plans-r\d+\.pdf$/);
  await expect(page.locator('#build-plans-status')).toContainText('drawings');
  const buf = readFileSync(await file.path());
  const text = await pdfText(buf);
  for (const t of ['Build plans', 'Preliminary. Not approved', 'Checked when exported', 'What is still open', 'Corrections made', 'Contents', 'Outside from the south-east, roof on', 'Roof off, ceilings on', 'Layout from straight above', 'Building elevations', 'North elevation', 'Section A', 'Fittings and valves', 'Container elevations', 'Electrical plan', 'Panel schedule', 'Plumbing plan', 'Cut lists', 'Bill of materials', 'A-101', 'E-101', 'P-101', 'licensed professionals']) expect(text, t).toContain(t);
  expect(text).not.toMatch(/undefined|NaN/);
  // every character is in the PDF's own font: none was replaced
  expect(text.split('\n').filter((l) => l.includes('?') && l !== 'Plan check: will it work as drawn?')).toEqual([]);
  expect(buf.toString('latin1')).toContain('/FontFile2');
  expect(text, 'every 3D view was drawn').not.toContain('could not be made');
  expect(buf.toString('latin1').match(/\/DCTDecode/g)?.length, 'the 3D views').toBeGreaterThanOrEqual(6);
  // the pages of pictures and the plans of a home this small: 17 × 11 in
  expect(buf.toString('latin1')).toMatch(/\/MediaBox \[0 0 1224\.?0* 792\.?0*\]/);
  if (process.env.SAVE_PDF) writeFileSync(process.env.SAVE_PDF, buf);
});

test('build plans: a set for one reader, no nearly empty page, contents that lead to the right pages', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await page.click('#start-sample-garden-studio');
  await expect.poll(async () => (await doc(page)).name).toMatch(/^Garden studio/);
  await page.click('#btn-file-menu');
  await page.click('#menu-build-plans');
  await expect(page.locator('#build-plans-profile')).toHaveValue('full');
  await page.selectOption('#build-plans-profile', 'engineering');
  await expect(page.locator('#build-plans-costs')).not.toBeChecked();
  await expect(page.locator('#build-plans-foundation')).toBeChecked();
  await page.uncheck('#build-plans-roof');
  await expect(page.locator('#build-plans-profile')).toHaveValue('custom');
  await page.selectOption('#build-plans-profile', 'engineering');
  const dl = page.waitForEvent('download');
  await page.click('#btn-build-plans');
  await page.click('#btn-precheck-export');
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await getDocument({ data: new Uint8Array(readFileSync(await (await dl).path())), useSystemFonts: false, verbosity: 0 }).promise;
  const pages: { letter: boolean; low: number; high: number; text: string }[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const p = await pdf.getPage(i);
    const it = (await p.getTextContent()).items.flatMap((t) => ('str' in t && t.str.trim() ? [{ s: t.str, y: t.transform[5] as number }] : []));
    const body = it.filter((t) => t.y > 40);
    pages.push({ letter: p.view[2] === 792, high: p.view[3]!, low: Math.min(...body.map((t) => t.y)), text: it.map((t) => t.s).join(' ') });
  }
  // the cover, the contents and the last page may end early; every other text page is used to a third at least
  const early = pages.map((p, i) => ({ ...p, i: i + 1 })).filter((p) => p.letter && p.i > 2 && p.i < pages.length && !p.text.startsWith('Contents') && p.low > p.high * 0.67);
  expect(early.map((p) => `${p.i}: ${p.text.slice(0, 60)}`)).toEqual([]);
  // every bookmark leads to the page that carries its name
  const marks = (await pdf.getOutline())!.flatMap((o) => [o, ...o.items]);
  expect(marks.length).toBeGreaterThan(20);
  for (const o of marks) {
    const at = (await pdf.getPageIndex((o.dest as any[])[0])) + 1;
    const name = o.title.split(/, scale| \(/)[0]!.split(' — ')[0]!;
    expect(pages[at - 1]!.text, `${o.title} on page ${at}`).toContain(name);
  }
});

test('lettering that does not fit: the set is made once more on larger sheets, and kept only when that is better', async ({ page }) => {
  test.setTimeout(240_000);
  // a browser without background work: the drawings are laid out on the page, where the test can stand in for it
  await page.addInitScript(() => Object.assign(window, { Worker: undefined }));
  await start(page);
  await page.click('#start-sample-garden-studio');
  await expect.poll(async () => (await doc(page)).name).toMatch(/^Garden studio/);
  await page.click('#btn-file-menu');
  await page.click('#menu-build-plans');
  for (const box of await page.locator('#build-plans-parts input:checked').all()) if ((await box.getAttribute('id')) !== 'build-plans-plans') await box.uncheck();
  // the report writers are there after the first check; from then on the inspection says what the test tells it
  await page.click('#btn-build-plans');
  await expect(page.locator('#btn-precheck-export')).toBeVisible();
  await page.evaluate(() => {
    const w = window as any;
    const real = w.__contain3rReports;
    w._papers = [];
    w._crowded = [];
    w.__contain3rReports = {
      ...real,
      // without the 3D pictures, which take a minute for each set where there is no graphics card
      JOBS: { ...real.JOBS, *plans(d: any, i: any): any {
        w._papers.push(i.paper ?? 'own choice');
        const set = yield* real.JOBS.plans(d, i);
        const refs = new Set(set.views.map((v: any) => v.ref));
        return { ...set, views: [], doc: { ...set.doc, sections: set.doc.sections.map((x: any) => (x.figures ? { ...x, figures: x.figures.filter((f: any) => !refs.has(f.ref)) } : x)) } };
      } },
      inspectPdf: (...a: any[]) => {
        const look = real.inspectPdf(...a);
        const n = w._crowded.shift() ?? 0;
        return { ...look, points: [...look.points.filter((p: any) => !(p.layout && p.result === 'wrong') && !p.reflow), ...Array.from({ length: n }, () => ({ id: 'overlap', what: 'Lettering', result: 'wrong', found: ['made up by the test'], layout: true }))] };
      },
    };
  });
  /** the plans, when the inspections find that many places in turn: the papers used and what is said */
  const plans = async (crowded: number[]) => {
    await page.evaluate((c) => Object.assign(window as any, { _papers: [], _crowded: c }), crowded);
    const dl = page.waitForEvent('download');
    if (!(await page.locator('#btn-precheck-export').isVisible())) await page.click('#btn-build-plans');
    await page.click('#btn-precheck-export');
    await dl;
    await expect(page.locator('#build-plans-status')).toContainText('drawings');
    return { papers: await page.evaluate(() => (window as any)._papers as string[]), said: await page.locator('#build-plans-status').innerText() };
  };
  const larger = /larger sheets were used/;
  const mended = await plans([2, 0]);
  expect(mended.papers).toEqual(['own choice', 'archD']);
  expect(mended.said).toMatch(larger);
  // no better on larger sheets: the first set is given
  const same = await plans([2, 2]);
  expect(same.papers).toEqual(['own choice', 'archD']);
  expect(same.said).not.toMatch(larger);
  // nothing wrong: made once
  expect((await plans([0])).papers).toEqual(['own choice']);
  // a paper the owner chose is never changed
  await page.selectOption('#build-plans-paper', { index: 1 });
  const chosen = await plans([2]);
  expect(chosen.papers).toHaveLength(1);
  expect(chosen.papers[0]).not.toBe('own choice');
  expect(chosen.said).not.toMatch(larger);
});

test('before the plans are made: missing information is answered in place, and the list follows', async ({ page }) => {
  test.setTimeout(150_000);
  await start(page);
  await page.click('#start-sample-garden-studio');
  await expect.poll(async () => (await doc(page)).name).toMatch(/^Garden studio/);
  await page.click('#btn-file-menu');
  await page.click('#menu-build-plans');
  await page.click('#btn-build-plans');
  const look = page.locator('#export-precheck');
  const answer = (rule: string) => look.locator(`[data-group="specs"] [data-answer="${rule}"]`);
  await expect(answer('structure.foundation.none')).toBeVisible({ timeout: 40_000 });
  // looked at first: nothing changes until it is used
  await answer('structure.foundation.none').locator('select').selectOption('piers');
  await expect(answer('structure.foundation.none').getByRole('status')).toContainText('This settles', { timeout: 20_000 });
  expect((await doc(page)).foundation).toBeUndefined();
  await answer('structure.foundation.none').getByRole('button', { name: 'Use this' }).click();
  await expect(answer('structure.foundation.none')).toHaveCount(0, { timeout: 20_000 });
  expect((await doc(page)).foundation.system).toBe('piers');
  for (const [rule, value] of [['roof.none', 'standing-seam'], ['envelope.insulation-none', 'A'], ['weather.none', 'start']] as const) {
    await answer(rule).locator('select').selectOption(value);
    await answer(rule).getByRole('button', { name: 'Use this' }).click({ timeout: 20_000 });
    await expect(answer(rule)).toHaveCount(0, { timeout: 20_000 });
  }
  expect((await doc(page)).roofing.system).toBe('standing-seam');
  // an entry of the building site
  const facing = answer('light.facing').locator('[data-condition="facingDeg"] input');
  await facing.fill('90');
  await facing.blur();
  await expect(answer('light.facing')).toHaveCount(0, { timeout: 20_000 });
  // what an engineer has to say stays open
  await expect(answer('structure.loads')).toBeVisible();
  await expect(page.locator('#btn-precheck-export')).toBeEnabled({ timeout: 20_000 });
  await page.locator('[data-group="engineering"] summary').click();
  const dl = page.waitForEvent('download');
  await page.click('#btn-precheck-questions');
  expect(readFileSync(await (await dl).path(), 'utf8')).toContain('Answer:');
  if (process.env.SHOT) await look.screenshot({ path: process.env.SHOT });
});
