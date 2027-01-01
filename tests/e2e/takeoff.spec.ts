/**
 * Material takeoff v2 (T1) in the browser: item totals, the formula and sources behind each,
 * update on change, engineering placeholders and gaps, CSV export without prices. Offline.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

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

async function open(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
}
async function add(page: Page, palette: string) {
  await page.locator(`#${palette}`).focus();
  await page.keyboard.press('Enter');
}

test('sheet sizes: gypsum board laid out per surface for each stock size; least board recommended; imperial and metric', async ({ page }) => {
  await open(page);
  await add(page, 'pal-20std');
  await page.click('#rtab-qty');
  const table = page.locator('#sheet-sizes-table');
  // one 20 ft standard container (engine sheets.test): 4 × 8 → 19 sheets, 4 × 10 → 16 sheets; 4 × 8 buys least board
  await expect(table.locator('tr[data-size]')).toHaveCount(4);
  await expect(table.locator('tr[data-size="4x8"]')).toContainText('19');
  await expect(table.locator('tr[data-size="4x8"]')).toContainText('least board');
  await expect(table.locator('tr[data-size="4x10"] td').nth(1)).toHaveText('16');
  await expect(table.locator('tr[data-size="4x8"]')).toContainText('heuristic');
  // per-surface layout: two side walls, two end walls and the ceiling
  await expect(page.locator('#sheet-savings')).toContainText('Potential saving');
  await page.click('#sheet-sizes-detail');
  await expect(page.locator('#sheet-sizes-layout tbody tr')).toHaveCount(5);
  // cutting diagram of the first side wall in 4 × 8: five vertical sheets, numbered 1–5
  await page.locator('#sheet-sizes-layout tbody tr').first().locator('[data-role=diagram]').click();
  await expect(page.locator('#sheet-diagram rect[data-sheet]')).toHaveCount(5);
  await expect(page.locator('#sheet-diagram')).toContainText('5 sheets of 4 × 8 ft, hung vertically');
  await page.locator('#sheet-sizes-layout tbody tr').first().locator('[data-role=diagram]').click();
  await expect(page.locator('#sheet-diagram')).toHaveCount(0);
  // both systems on request; a metric design shows metric sizes
  await page.check('#sheet-sizes-all');
  await expect(table.locator('tr[data-size]')).toHaveCount(7);
  await page.uncheck('#sheet-sizes-all');
  await page.evaluate(() => (window as any).__contain3r.editor.store.setSelection([]));
  await page.click('#rtab-props');
  await page.selectOption('#prop-units', 'metric');
  await page.click('#rtab-qty');
  await expect(table.locator('tr[data-size]')).toHaveCount(3);
  await expect(table.locator('tr[data-size="1200x2400"]')).toBeVisible();
  // no prices: board only
  await expect(page.locator('#sheet-sizes')).not.toContainText('$');
});

test('how boards are cut: own limits go into the design, and unticking takes them out', async ({ page }) => {
  await open(page);
  await add(page, 'pal-20std');
  await page.click('#rtab-qty');
  const own = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.boardCutting ?? null);
  await page.locator('#board-cutting summary').click();
  await page.check('#cut-leastMm-on');
  expect(await own()).toEqual({ leastMm: 152.4 });
  await page.fill('#cut-leastMm', '10"');
  await page.locator('#cut-leastMm').press('Enter');
  await expect.poll(own).toEqual({ leastMm: 254 });
  await expect(page.locator('#board-cutting summary')).toContainText('1 of your own');
  await expect(page.locator('#sheet-sizes-table tr[data-size]')).toHaveCount(4);
  await page.uncheck('#cut-leastMm-on');
  await expect.poll(own).toBeNull();
});

test('offcuts on other walls and sheets at hand go into the design, and fewer sheets are to be bought', async ({ page }) => {
  await open(page);
  await add(page, 'pal-20std');
  await page.click('#rtab-qty');
  const own = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.boardCutting ?? null);
  await page.locator('#board-cutting summary').click();
  await page.check('#cut-share');
  await expect.poll(own).toEqual({ share: true });
  await page.fill('#cut-have-4x8', '3');
  await page.locator('#cut-have-4x8').blur();
  await expect.poll(own).toEqual({ share: true, have: { '4x8': 3 } });
  await expect(page.locator('#sheet-sizes-table tr[data-size="4x8"]')).toBeVisible();
  await page.uncheck('#cut-share');
  await page.fill('#cut-have-4x8', '0');
  await page.locator('#cut-have-4x8').blur();
  await expect.poll(own).toBeNull();
});

test('material takeoff: totals with formula and sources, updates on change, engineering and gaps, CSV without prices', async ({ page }) => {
  await open(page);
  await add(page, 'pal-20std');
  await page.click('#rtab-qty');
  const row = page.locator('#takeoff2-table tr[data-item="drywall.gypsum-board"]');
  // golden G01: 574.33 sf × 1.10 → 632 sf
  await expect(row).toContainText('632');
  await expect(page.locator('#takeoff2-table tr[data-item="container.20std"]')).toContainText('1');
  await expect(page.locator('#takeoff2-gaps')).toContainText('cannot be quantified');

  // the formula, inputs, waste source and source geometry behind the number
  await row.locator('button.linklike').click();
  const detail = page.locator('#takeoff2 li.to-rec').first();
  await expect(detail).toContainText('wallNet + ceiling');
  await expect(detail).toContainText('typical published interior, unverified');
  await expect(detail).toContainText('contain3r default — verify');
  await expect(detail).toContainText('container.interior-finish v2');

  // a second container: the item total sums before rounding (2 × 631.76 → 1264) and the change is highlighted
  await add(page, 'pal-20std');
  await expect(row).toContainText('1,264');
  await expect(row).toHaveClass(/to-changed/);
  await expect(page.locator('#takeoff2-changed')).toContainText('Last edit changed');

  // filtering by trade: board, screws, tape, compound
  await page.selectOption('#takeoff2-trade', 'drywall');
  await expect(page.locator('#takeoff2-table tbody tr[data-item]')).toHaveCount(4);
  await page.selectOption('#takeoff2-trade', 'all');

  // CSV: every record, formula and confidence, and no price column
  const dl = page.waitForEvent('download');
  await page.click('#btn-takeoff2-csv');
  const csv = readFileSync(await (await dl).path(), 'utf8');
  const lines = csv.trim().split('\r\n');
  const head = lines[0]!;
  expect(head).toContain('"formula"');
  expect(head).toContain('"confidence"');
  expect(head.toLowerCase()).not.toMatch(/price|cost|\$/);
  expect(lines.some((l) => l.includes('"drywall.gypsum-board"') && l.includes('"wallNet + ceiling"'))).toBe(true);
  expect(lines.some((l) => l.includes('"coating.exterior"') && l.includes('corrugation'))).toBe(true);
});

test('material takeoff: a wall removal lists its engineering checklist item', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    const lv = ed.store.doc.levels[0].id;
    const c = (id: string, cy: number) => ({ id, levelId: lv, kind: 'container', spec: '20std', cx: 0, cy, rot: 0 });
    ed.run({
      label: 'test setup',
      recipe: (d: any) => {
        d.entities.A = c('A', 0);
        d.entities.B = c('B', 2438);
        d.entities.J = { id: 'J', levelId: lv, kind: 'join', a: 'A', b: 'B', status: 'preliminary-engineering' };
      },
    });
  });
  await page.click('#rtab-qty');
  await expect(page.locator('#takeoff2-engineering')).toContainText('wall-removal reinforcement detail');
  // golden G20: (19.350 + 19.350) × 7.851 = 303.84 sf
  await expect(page.locator('#takeoff2-table tr[data-item="container.panel-removed"]')).toContainText('303.8');
});

test('takeoff settings: edit a waste factor, reset it, enter a missing specification, switch an assembly, per-item choice', async ({ page }) => {
  await open(page);
  await add(page, 'pal-20std');
  await page.click('#rtab-qty');
  const gyp = page.locator('#takeoff2-table tr[data-item="drywall.gypsum-board"] td.n');
  await expect(gyp).toHaveText(/632/);
  await expect(page.locator('#takeoff2-table tr[data-item="coating.exterior"]')).toContainText('missing quantity');
  await expect(page.locator('#takeoff2-table tr[data-item="coating.exterior"] .tag:not(.warn)')).toHaveCount(0);

  await page.locator('#btn-takeoff2-settings').click();
  await page.locator('#takeoff-settings [data-slot="container.interior"]').click();
  const w = page.locator('#ts-params tr[data-param="waste_drywall"] input');
  await w.fill('0.2');
  await w.press('Enter');
  await expect(page.locator('#ts-params tr[data-param="waste_drywall"]')).toContainText('Project value (default 0.1)');
  await expect(gyp).toHaveText(/690/); // ⌈574.33 × 1.2⌉
  await page.locator('#ts-params tr[data-param="waste_drywall"] [data-reset]').click();
  await expect(gyp).toHaveText(/632/);

  await page.locator('#takeoff-settings [data-slot="container.exterior"]').click();
  for (const k of ['corrugationFactor', 'roofFactor']) {
    const i = page.locator(`#ts-params tr[data-param="${k}"] input`);
    await i.fill('1.15');
    await i.press('Enter');
  }
  await expect(page.locator('#takeoff2-table tr[data-item="coating.exterior"]')).not.toContainText('missing quantity');

  await page.locator('#takeoff-settings [data-slot="container.interior"]').click();
  await page.locator('#ts-assembly').selectOption('container.interior-rigid-board');
  await expect(page.locator('#takeoff2-table tr[data-item="insulation.rigid-board"]')).toHaveCount(1);
  await expect(page.locator('#takeoff2-table tr[data-item="insulation.spray-foam"]')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // per item: back to spray foam for the selected container only
  await page.click('#rtab-props');
  await page.locator('#item-assemblies select[data-slot="container.interior"]').selectOption('container.interior-finish');
  await page.click('#rtab-qty');
  await expect(page.locator('#takeoff2-table tr[data-item="insulation.spray-foam"]')).toHaveCount(1);
  // undo restores the project choice
  await page.keyboard.press('Control+z');
  await page.click('#rtab-qty');
  await expect(page.locator('#takeoff2-table tr[data-item="insulation.spray-foam"]')).toHaveCount(0);
});

test('supplier links: an item links to searches on suppliers that carry its trade; nothing is requested until clicked', async ({ page }) => {
  await open(page);
  await add(page, 'pal-20std');
  await page.click('#rtab-qty');
  const row = page.locator('#takeoff2-table tr[data-item="drywall.gypsum-board"]');
  await row.locator('button.linklike').click();
  const links = page.locator('#takeoff2 .supplier-links[data-trade="drywall"] a');
  await expect(links.first()).toHaveText('The Home Depot');
  const label = (await row.locator('button.linklike').innerText()).replace(/^[▾▸]\s*/, '').replace(/\s*\([^)]*\)\s*$/, '').trim();
  await expect(links.first()).toHaveAttribute('href', `https://www.homedepot.com/s/${encodeURIComponent(label)}`);
  await expect(links.first()).toHaveAttribute('target', '_blank');
  await expect(links.first()).toHaveAttribute('rel', 'noopener noreferrer');
  const names = await links.allInnerTexts();
  expect(names).toEqual(expect.arrayContaining(["Lowe's", 'ABC Supply', 'QXO (formerly Beacon)'])); // insulation and drywall carriers
  expect(names).not.toContain('Graybar'); // electrical only
  await expect(page.locator('#takeoff2 .supplier-links').first()).toContainText('prices are not imported');
});

test('linear stock: baseboard cut from each stock length; least length bought; cut list per stick; no prices', async ({ page }) => {
  await open(page);
  await add(page, 'pal-20std');
  await page.click('#rtab-qty');
  // one 20 ft standard container: baseboard 2 × 5,898 + 2 × 2,352 mm = 16,500 mm (54.1 ft).
  // 14 ft: 2 whole sticks for the long walls' first parts, then 2,352 + 1,630.8 per stick → 4 sticks
  // (56 ft), the bound ⌈16,500 / 4,267.2⌉ = 4: proven. 16 ft also takes 4 but buys 64 ft.
  const row = page.locator('#linear-stock-table tr[data-item="trim.baseboard"]');
  await expect(row.locator('[data-role=best]')).toHaveText('14 ft');
  await expect(row.locator('td').nth(2)).toHaveText('4');
  await expect(row.locator('td').nth(3)).toHaveText('56 lf');
  await expect(row).toContainText('proven');
  await row.locator('[data-role=lengths]').click();
  await expect(page.locator('#linear-stock-detail [data-role=summary]')).toContainText('4 pieces, 54 lf as cut');
  await expect(page.locator('#linear-stock-lengths tr[data-stock="14ft"] td').nth(4)).toHaveText('2'); // splices
  const lengths = page.locator('#linear-stock-lengths tr[data-stock]');
  await expect(lengths).toHaveCount(5);
  await expect(page.locator('#linear-stock-lengths tr[data-stock="14ft"]')).toContainText('least bought');
  // the 14 ft cut list is shown first; 8 ft (also 56 ft bought, but 4 splices): 4 whole sticks for the long walls, 2,352 each alone, two 1,021.2 together → 7
  await expect(page.locator('#linear-cut-list[data-stock="14ft"] [data-role=stick]')).toHaveCount(4);
  await page.locator('#linear-stock-lengths tr[data-stock="8ft"] [data-role=cutlist]').click();
  await expect(page.locator('#linear-cut-list[data-stock="8ft"] [data-role=stick]')).toHaveCount(7);
  await expect(page.locator('#linear-cut-list')).toContainText('part 1 of 3');
  await expect(page.locator('#linear-stock')).not.toContainText('$');
});
