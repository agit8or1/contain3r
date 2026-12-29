/**
 * What an owner enters for the checks: a locked room, heights of rails and guards, the size of furniture as
 * delivered, ducts and beams overhead; and the cutting plan of new floor sheets. One home, offline.
 */
import { expect, test, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

const URL = '/apps/web/dist/index.html';
const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => void (SHOTS && (await page.screenshot({ path: `${SHOTS}/entered-${name}.png` })));
const doc = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__contain3r.editor.store.doc)));
let errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({
      label: 'test home',
      recipe: (d: any) => {
        const L = d.levels[0].id;
        const put = (e: any) => void (d.entities[e.id] = { levelId: L, rot: 0, ...e });
        put({ id: 'a', kind: 'container', spec: '40hc', cx: 0, cy: 0, label: 'Home' });
        put({ id: 'sofa', kind: 'furniture', type: 'sofa', cx: 0, cy: -500 });
        put({ id: 'deck', kind: 'outdoor', type: 'deck', cx: 0, cy: 2743, widthMm: 4000, depthMm: 3000 });
        put({ id: 'steps', kind: 'outdoor', type: 'stairs', cx: 7500, cy: 0, widthMm: 914, depthMm: 2500 });
        d.foundation = { system: 'piers', shareCorners: true, containers: {}, floor: { treatment: 'replace', sheetWidthIn: 48, sheetLengthIn: 96 } };
      },
    });
  });
});
test.afterEach(() => expect(errors).toEqual([]));

const pick = async (page: Page, id: string) => {
  await page.evaluate((x) => (window as any).__contain3r.editor.store.setSelection([x]), id);
  await page.click('#rtab-props');
};

test('a room is locked with its furniture and unlocked again', async ({ page }) => {
  await page.click('#rtab-spaces');
  const box = page.getByLabel('Lock room 1');
  await box.check();
  expect((await doc(page)).entities.sofa.locked).toBe(true);
  await shot(page, 'room');
  await box.uncheck();
  expect((await doc(page)).entities.sofa.locked).toBeFalsy();
});

test('guard and handrail heights are kept in the design; words are refused', async ({ page }) => {
  await pick(page, 'deck');
  await page.fill('#prop-rail', '36');
  await page.press('#prop-rail', 'Enter');
  await expect.poll(async () => (await doc(page)).entities.deck.guardMm).toBeCloseTo(914, 0);
  await shot(page, 'guard');
  await pick(page, 'steps');
  await page.fill('#prop-rail', 'high');
  await page.press('#prop-rail', 'Enter');
  await expect(page.locator('#prop-rail-error')).toContainText('Enter a height');
  await page.fill('#prop-rail', '34');
  await page.press('#prop-rail', 'Enter');
  await expect.poll(async () => (await doc(page)).entities.steps.railMm).toBeCloseTo(864, 0);
});

test('the size of a sofa as delivered is saved and removed', async ({ page }) => {
  await pick(page, 'sofa');
  await page.click('#packed summary');
  await page.click('#packed-save');
  await expect(page.locator('#packed-error')).toContainText('all three sizes');
  for (const [k, v] of [['widthMm', '90'], ['depthMm', '40'], ['heightMm', '35']]) await page.fill(`#packed-${k}`, v!);
  await page.click('#packed-save');
  await expect(page.locator('#packed-now')).toContainText('7\'-6"');
  await shot(page, 'packed');
  await page.click('#packed-remove');
  expect((await doc(page)).entities.sofa.packed).toBeUndefined();
});

test('ducts and beams overhead, and the cuts of new floor sheets', async ({ page }) => {
  await page.click('#rtab-qty');
  const duct = page.locator('#overhead input').first();
  await duct.fill('8');
  await duct.blur();
  await expect.poll(async () => Object.values((await doc(page)).overhead ?? {})[0]).toBeCloseTo(203, 0);
  await page.locator('#overhead').scrollIntoViewIfNeeded();
  await shot(page, 'overhead');
  const sheets = page.locator('#floor-sheets');
  await sheets.getByRole('button', { name: 'Show the cuts' }).first().click();
  await expect(page.locator('#sheet-diagram')).toContainText('sheets of');
  await page.locator('#sheet-diagram').scrollIntoViewIfNeeded();
  await shot(page, 'floor');
});
