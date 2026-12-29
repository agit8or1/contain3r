/** The finished PDF is opened again and compared with the design (directive 2026-12-27, phase 33). */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { BUILD_PLAN_PARTS } from '../../packages/reports/src/buildplans';
import { inspectPdf, type PdfPoint } from '../../packages/reports/src/pdf-inspect';
import { readPdf, type PdfFile } from '../../packages/reports/src/pdf-read';

/* eslint-disable @typescript-eslint/no-explicit-any */
async function plans(page: Page, metric: boolean, sample = 'garden-studio', name = /^Garden studio/) {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate((id) => (window as any).__contain3r.editor.openSample(id), sample);
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.name)).toMatch(name);
  if (metric) {
    await page.click('#btn-settings');
    await page.click('#set-metric');
    await page.keyboard.press('Escape');
  }
  await page.click('#btn-file-menu');
  await page.click('#menu-build-plans');
  await page.click('#btn-build-plans');
  const got = page.waitForEvent('download', { timeout: 480_000 });
  await page.click('#btn-precheck-export', { timeout: 60_000 });
  const bytes = new Uint8Array(readFileSync((await (await got).path())!));
  const doc = await page.evaluate(() => JSON.parse(JSON.stringify((window as any).__contain3r.editor.store.doc)));
  const revision = await page.evaluate(() => (window as any).__contain3r.editor.derived.takeoff2.designRevision);
  return { bytes, doc, revision };
}
const PARTS = Object.keys(BUILD_PLAN_PARTS);

test('the plans are found right, and every kind of damage is noticed', async ({ page }) => {
  test.setTimeout(600_000);
  const { bytes, doc, revision } = await plans(page, false);
  const look = page.locator('#pdf-look');
  await expect(look).toHaveAttribute('data-wrong', '0', { timeout: 30_000 });
  await expect(look).toContainText('all right');
  await look.locator('summary').click();
  await expect(look.locator('[data-result="right"]')).toHaveCount(27);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pdf-look.png` });
  const list = page.waitForEvent('download');
  await page.click('#btn-pdf-look-save');
  expect(readFileSync((await (await list).path())!, 'utf8')).toContain('RIGHT: Dimensions measured on the paper agree with the scale');

  const file = await readPdf(bytes);
  const wrong = (f: PdfFile, d = doc, r = revision) => inspectPdf(f, d, { revision: r, parts: PARTS }).points.filter((p) => p.result === 'wrong').map((p) => p.id);
  expect(wrong(file)).toEqual([]);
  const damaged = (change: (f: PdfFile) => void) => {
    const f = structuredClone(file);
    change(f);
    return wrong(f);
  };
  const plan = file.pages.findIndex((p) => p.words.some((w) => w.text === 'A-101'));
  const word = (f: PdfFile, re: RegExp, from = plan) => f.pages[from]!.words.find((w) => re.test(w.text))!;
  const cases: [PdfPoint['id'], (f: PdfFile) => void][] = [
    ['pages', (f) => f.pages.pop()],
    ['letters', (f) => (f.pages[2]!.unread = 3)],
    ['fits', (f) => (word(f, /^D1$/).x = -20)],
    ['overlap', (f) => Object.assign(word(f, /^D1$/), { x: word(f, /^W1$/).x, y: word(f, /^W1$/).y })],
    ['twice', (f) => f.pages[plan]!.words.push({ ...word(f, /^D1$/) })],
    // a cell of a table that runs into the next one
    ['overlap', (f) => { const p = f.pages.find((q) => q.words.some((w) => w.text === 'Mark') && q.width < 800)!; const a = p.words.find((w) => w.text === 'Mark')!; const next = p.words.filter((w) => Math.abs(w.y - a.y) < 1 && w.x > a.x).sort((x, y) => x.x - y.x)[0]!; a.width = next.x + next.width - a.x; }],
    ['empty', (f) => Object.assign(f.pages[4]!, { words: [], images: 0 })],
    ['words', (f) => (word(f, /^D1$/).text = 'undefined')],
    ['contents', (f) => f.pages.splice(3, 0, f.pages.splice(plan, 1)[0]!)],
    ['sheets', (f) => (word(f, /^A-101$/).text = 'A-201')],
    ['revision', (f) => (word(f, /Revision/).text = 'Date  2026-12-28   Revision 99')],
    ['units', (f) => (word(f, /^D1$/).text = '2.438 m')],
    ['scale', (f) => (word(f, /^20'-0"$|^19'-10/).text = `21'-0"`)],
    ['containers', (f) => (f.pages[0]!.words.find((w) => /^1 on/.test(w.text))!.text = '2 on 1 floor')],
    ['openings', (f) => (word(f, /^D1$/).text = '')],
    ['fixtures', (f) => f.pages.forEach((p) => p.words.forEach((w) => w.text === 'P1' && (w.text = '')))],
    ['equipment', (f) => (f.pages.flatMap((p) => p.words.filter((w, i) => /^\d+$/.test(w.text) && p.words[i + 1]?.text === '120 V'))[0]!.text = '77')],
    ['schedules', (f) => (word(f, /^W1$/).text = 'W9')],
    ['sums', (f) => (f.pages.flatMap((p) => p.words.filter((w, i) => /^\$[\d,]+\.\d\d$/.test(w.text) && /^(counted on|measured on|worked out from|assumed, not)/.test(p.words[i + 1]?.text ?? '')))[0]!.text = '$1.00')],
    ['cost', (f) => f.pages.forEach((p) => p.words.forEach((w) => (w.text = w.text.replace(/^\$(\d+,\d{3}\.\d\d)$/, '$1$1'))))],
    // how the paper is used
    ['use', (f) => { const p = f.pages[plan]!; const body = (y: number) => y > 130; p.words = p.words.filter((w) => !body(w.y)); p.lines = p.lines.filter((l) => !body(Math.min(l.y1, l.y2)) || Math.abs(l.x1 - l.x2) > p.width * 0.9 || Math.abs(l.y1 - l.y2) > p.height * 0.7); p.lines.push({ x1: 300, y1: 300, x2: 400, y2: 300 }); }],
    ['inside', (f) => { const p = f.pages[plan]!; p.lines.push({ x1: p.width / 2, y1: p.height / 2, x2: p.width - 5, y2: p.height / 2 }); }],
    ['small', (f) => (word(f, /^D1$/).size = 3)],
    ['alike', (f) => { const again = structuredClone(f.pages[plan]!); for (const w of again.words) if (w.text === 'A-101') w.text = 'A-109'; f.pages.push(again); }],
    // the plan itself called an enlarged part of another one at the same scale
    ['enlarged', (f) => { const p = structuredClone(f.pages[plan]!); for (const w of p.words) { if (w.text === 'A-101') w.text = 'A-501'; if (/^Floor plan/.test(w.text)) w.text = `Enlarged f${w.text.slice(1)}`; } f.pages.push(p); }],
    ['pictures', (f) => { const p = f.pages.find((q) => q.pictures.length)!; p.pictures = [{ x: 40, y: 40, w: 200, h: 150 }]; }],
    ['spare', (f) => { const n = f.pages.findIndex((q, i) => i > 4 && q.width < 800 && !q.images); const p = f.pages[n]!; p.words = p.words.filter((w) => w.y < 34 || w.y > p.height - 90); }],
  ];
  for (const [id, change] of cases) expect(damaged(change), id).toContain(id);
  // the same file for a design that was changed since
  expect(wrong(file, { ...doc, entities: Object.fromEntries(Object.entries(doc.entities).filter(([, e]: any) => e.kind !== 'wall')) }).length).toBeGreaterThan(0);
  // a file that is cut off is not read as if it were whole
  await expect(readPdf(bytes.slice(0, bytes.length - 3000))).rejects.toThrow(/cut off|damaged/);
});

test('metric plans are measured as well', async ({ page }) => {
  test.setTimeout(600_000);
  const { bytes, doc, revision } = await plans(page, true);
  const r = inspectPdf(await readPdf(bytes), doc, { revision, parts: PARTS });
  expect(r.points.filter((p) => p.result === 'wrong')).toEqual([]);
  await expect(page.locator('#pdf-look')).toHaveAttribute('data-wrong', '0', { timeout: 30_000 });
  expect(r.measured).toBeGreaterThan(20);
});

test('a two-storey home with every part of the set', async ({ page }) => {
  test.setTimeout(600_000);
  const { bytes, doc, revision } = await plans(page, false, 'townhouse', /townhouse/i);
  const r = inspectPdf(await readPdf(bytes), doc, { revision, parts: PARTS });
  expect(r.points.filter((p) => p.result !== 'right')).toEqual([]);
  await expect(page.locator('#pdf-look')).toHaveAttribute('data-wrong', '0', { timeout: 30_000 });
});
