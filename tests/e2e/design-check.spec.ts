/**
 * Checking and correcting a design (directive 2026-12-27, phases 1–3): the reference pinwheel home of build 71.
 * Every button does its work, a correction is on trial until it is applied, and undo takes it back.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { pdfText } from '../support/pdf';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';
const HOME = JSON.parse(readFileSync('packages/reports/test/fixtures/reference-pinwheel.json', 'utf8'));
test.beforeEach(async ({ page }) => {
  const bad: string[] = [];
  (page as any)._bad = bad;
  page.on('pageerror', (e) => bad.push(e.message));
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
});
test.afterEach(({ page }) => expect((page as any)._bad, 'no page errors').toEqual([]));

const entities = (page: Page) => page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.entities));
const overlay = (page: Page) => page.evaluate(() => ((window as any).__contain3r.editor.ui.overlay?.parts ?? []).map((p: any) => p.id as string));
async function open(page: Page, d: unknown = HOME) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate((x) => (window as any).__contain3r.editor.openNewDesign(x, 'Opened'), d);
  await page.locator('#rtab-checks').click();
  await page.locator('#btn-check').click();
  await expect(page.locator('#design-check [data-finding]').first()).toBeVisible({ timeout: 30_000 });
}
const side = (page: Page) => page.locator('#design-check [data-rule="fixture.toilet-side"]').filter({ hasText: 'Bathroom 1' });

test('one finding: show, try, next, cancel, apply, undo', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  const before = await entities(page);
  await expect(side(page)).toContainText('0\'-10 3/16"');
  await side(page).locator('[data-do="details"]').click();
  await expect(side(page).locator('.find-details')).toContainText('Not compared by a person');

  await side(page).locator('[data-do="show"]').click();
  await expect.poll(() => overlay(page)).toHaveLength(2);
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.selection.size)).toBe(1);
  await expect(page.locator('#design-check')).toBeVisible();

  await side(page).locator('[data-do="correct"]').click();
  const trial = page.locator('#correct-trial');
  await expect(trial).toBeVisible({ timeout: 40_000 });
  await expect(trial.locator('[data-role="measure"]')).toContainText('0\'-10 3/16"');
  expect((await overlay(page)).some((p: string) => p.startsWith('was-'))).toBe(true);
  expect((await overlay(page)).some((p: string) => p.startsWith('new-'))).toBe(true);
  // on trial: nothing of it is saved
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.committedDoc.entities))).toBe(before);

  // the plan as it is and as it would be, with what differs marked in both, and every kind of change named
  await page.locator('#correct-both summary').click();
  await expect(page.locator('#correct-original .mark').first()).toBeVisible();
  await expect(page.locator('#correct-proposed .mark').first()).toBeVisible();
  // the same two in 3D, drawn when asked for: two pictures that are not the same
  await expect(page.locator('#correct-3d img')).toHaveCount(0);
  await page.locator('#btn-correct-3d').click();
  await expect(page.locator('#correct-3d img')).toHaveCount(2, { timeout: 60_000 });
  const in3d = await page.locator('#correct-3d img').evaluateAll((l) => l.map((x) => (x as HTMLImageElement).src));
  expect(in3d[0]!.length).toBeGreaterThan(5000);
  if (process.env.SHOTS) in3d.forEach((x, i) => writeFileSync(`${process.env.SHOTS}/correct-3d-${i}.jpg`, Buffer.from(x.split(',')[1]!, 'base64')));
  expect(in3d[0] === in3d[1], 'the two pictures are the same').toBe(false);
  await page.locator('#correct-changes summary').click();
  await expect(page.locator('#correct-changes [data-group]')).toHaveCount(5);
  await expect(page.locator('#correct-changes [data-group="walls"]')).toContainText('No change');
  await page.locator('#correct-dependents summary').click();
  await expect(page.locator('#correct-dependents [data-system="clearance"]')).toContainText('checked again', { ignoreCase: true });
  if (process.env.SHOTS) await page.locator('#correct-trial').screenshot({ path: `${process.env.SHOTS}/dependents.png` });
  if (process.env.SHOTS) await trial.screenshot({ path: `${process.env.SHOTS}/correct-both.png` });

  const first = await trial.locator('h3').textContent();
  await page.locator('#btn-correct-next').click();
  await expect(trial.locator('h3')).not.toHaveText(first!, { timeout: 20_000 });
  await page.locator('#btn-correct-cancel').click();
  await expect(trial).toBeHidden();
  expect(await entities(page)).toBe(before);
  expect(await overlay(page)).toEqual([]);

  await side(page).locator('[data-do="correct"]').click();
  await expect(trial).toBeVisible({ timeout: 40_000 });
  await page.locator('#btn-correct-apply').click();
  await expect(page.locator('#correct-said')).toContainText('Applied and checked again', { timeout: 30_000 });
  await expect(page.locator('#correct-said')).toContainText('as it was is kept');
  await expect(side(page)).toHaveCount(0);
  await expect(page.locator('#check-history')).toContainText('1');
  await page.locator('#btn-correct-undo').click();
  await expect(side(page)).toHaveCount(1, { timeout: 30_000 });
  expect(await entities(page)).toBe(before);
});

test('Auto-Correct All: leave one out, apply as one step, saved with the project', async ({ page }) => {
  await open(page);
  const before = await entities(page);
  await page.locator('#btn-correct-all').click();
  const steps = page.locator('#correct-steps > li');
  await expect(steps.first()).toBeVisible({ timeout: 60_000 });
  const n = await steps.count();
  expect(n).toBeGreaterThanOrEqual(3);
  await steps.filter({ hasText: 'range hood' }).or(steps.filter({ hasText: 'outlets, switches' })).last().locator('input').click();
  await expect(page.locator('#correct-steps [data-left-out]')).toHaveCount(1, { timeout: 60_000 });
  await page.locator('#correct-steps [data-left-out] input').click();
  await expect(steps).toHaveCount(n, { timeout: 60_000 });
  await expect(page.locator('#correct-trial [data-role="cost"]')).toContainText('$');
  await page.locator('#btn-correct-apply').click();
  await expect(page.locator('#correct-said')).toContainText('Applied and checked again', { timeout: 30_000 });
  await expect(page.locator('#design-check [data-severity="critical"]')).toHaveCount(0);
  // electric or gas is the owner's choice: the water heater waits for it, and range and dryer are noted as drawn for electric
  await expect(page.locator('#design-check [data-rule^="electrical"]:not([data-rule="electrical.no-circuit"], [data-rule="electrical.undecided"])')).toHaveCount(0);
  await expect(page.locator('#design-check [data-rule="electrical.no-circuit"]')).toHaveCount(1);
  await expect(page.locator('#design-check [data-rule="electrical.no-circuit"]')).toContainText('electric or gas is not chosen');
  // every fixture finds its place, and none is replaced by another: that would be the owner's choice
  await expect(page.locator('#design-check [data-rule^="fixture"]')).toHaveCount(0);
  const types = (json: string) => Object.values(JSON.parse(json) as Record<string, any>).filter((e) => e.kind === 'furniture' && e.type !== 'waterHeater').map((e) => `${e.id}:${e.type}`).sort();
  expect(types(await entities(page))).toEqual(types(before));
  const kept = await page.evaluate(() => {
    const d = (window as any).__contain3r.editor.store.doc;
    return { n: d.corrections.length, fans: Object.values(d.entities).filter((e: any) => e.type === 'exhaustFan').length };
  });
  expect(kept).toEqual({ n, fans: 2 });
  await page.locator('#btn-correct-undo').click();
  await expect.poll(() => entities(page)).toBe(before);
});

test('from Build plans, and nothing to correct is said', async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'build-plans' }));
  await page.locator('#btn-plans-correct-all').click();
  await expect(page.locator('#correct-trial')).toBeVisible({ timeout: 60_000 });
  await page.locator('#btn-correct-apply').click();
  await expect(page.locator('#correct-said')).toContainText('Applied', { timeout: 30_000 });
  // what is left is for the owner to choose: shown as such, and after a yes there is nothing more
  await page.locator('#btn-correct-all').click();
  await expect(page.locator('#correct-steps > li').first()).toContainText('Yours to decide', { timeout: 60_000 });
  await expect(page.locator('#correct-steps > li').filter({ hasNotText: 'Yours to decide' })).toHaveCount(0);
  await page.locator('#btn-correct-apply').click();
  await expect(page.locator('#correct-said')).toContainText('Applied', { timeout: 30_000 });
  await page.locator('#btn-correct-all').click();
  await expect(page.locator('#correct-said')).toContainText(/Nothing/, { timeout: 60_000 });
});

test('on a phone: Build plans opens the checks, and a correction on trial has its way back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(async (x) => {
    const ed = (window as any).__contain3r.editor;
    await ed.openNewDesign(x, 'Opened');
    ed.setUi({ modal: 'build-plans' });
  }, HOME);
  await page.locator('#btn-plans-review').click();
  const panel = page.locator('.app.show-right');
  await expect(panel).toBeVisible();
  await side(page).locator('[data-do="correct"]').click({ timeout: 40_000 });
  await expect(page.locator('#correct-trial')).toBeVisible({ timeout: 40_000 });
  await page.mouse.click(12, 400); // beside the drawer: a look at the plan
  await expect(panel).toHaveCount(0);
  await page.locator('#btn-correct-back').click();
  await expect(panel).toBeVisible();
  const before = await entities(page);
  await page.locator('#btn-correct-cancel').click();
  await expect(page.locator('#correct-strip')).toHaveCount(0);
  expect(await entities(page)).not.toBe(before);
});

test('before the plans are made: what is open is listed, with four ways on, and printed in the PDF', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  const plans = () => page.evaluate(() => (window as any).__contain3r.editor.setUi({ modal: 'build-plans' }));
  await plans();
  await page.locator('#btn-build-plans').click();
  const look = page.locator('#export-precheck');
  await expect(look).toContainText('will not work as drawn', { timeout: 40_000 });
  await expect(look.locator('[data-group="correctable"]')).toContainText(/: [1-9]/);
  for (const g of ['critical', 'systems', 'specs', 'engineering', 'costs']) await expect(look.locator(`[data-group="${g}"]`)).toBeVisible();
  await page.locator('#btn-precheck-cancel').click();
  await expect(page.locator('#btn-build-plans')).toBeEnabled();
  // review leads to the Checks tab
  await page.locator('#btn-build-plans').click();
  await page.locator('#btn-precheck-review').click({ timeout: 40_000 });
  await expect(page.locator('#design-check [data-finding]').first()).toBeVisible({ timeout: 40_000 });
  // correcting from here, then the plans say what was done
  await plans();
  await page.locator('#btn-build-plans').click();
  await page.locator('#btn-precheck-correct').click({ timeout: 40_000 });
  await page.locator('#btn-correct-apply').click({ timeout: 60_000 });
  await expect(page.locator('#correct-said')).toContainText('Applied', { timeout: 30_000 });
  await plans();
  for (const id of ['views', 'costs', 'electrical', 'hvac', 'plumbing']) if (await page.locator(`#build-plans-${id}`).count()) await page.locator(`#build-plans-${id}`).uncheck();
  await page.locator('#btn-build-plans').click();
  await expect(look).toContainText('nothing that will not work as drawn', { timeout: 40_000 });
  const dl = page.waitForEvent('download', { timeout: 90_000 });
  await page.locator('#btn-precheck-export').click();
  const text = await pdfText(readFileSync(await (await dl).path()));
  for (const t of ['Preliminary. Not approved', 'What is still open', 'Corrections made', 'Move the toilet', 'Bathroom 1']) expect(text, t).toContain(t);
});

test('the 2D plan names rooms as the build plans do', async ({ page }) => {
  await open(page);
  const names = await page.evaluate(() => [...(window as any).__contain3r.editor.derived.snapRooms.values()].map((r: any) => r.name) as string[]);
  expect(names).toEqual(expect.arrayContaining(['Great room', 'Primary bedroom', 'Bathroom 1', 'Laundry']));
  expect(names).not.toContain('Room');
  // and with the finished size, not the one inside the bare steel
  const bedroom = await page.evaluate(() => [...(window as any).__contain3r.editor.derived.roomLabels.values()].find((l: any) => l[0] === 'Primary bedroom'));
  expect(bedroom[2]).toContain(`7'-5 3/4"`);
});

test('walking routes: outdoor ways are found, drawn, and can be meant so', async ({ page }) => {
  await open(page, JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8')));
  const outdoors = page.locator('#design-check [data-rule="access.outdoors"]');
  await expect(outdoors).toContainText('Bathroom are reached from Great room only by going outdoors');
  await outdoors.locator('[data-do="show"]').click();
  await expect.poll(async () => (await overlay(page)).filter((p: string) => p.startsWith('route-out-kitchen')).length, { timeout: 20_000 }).toBeGreaterThan(0);

  await page.locator('#btn-routes').click();
  const routes = page.locator('#check-routes');
  await expect(routes).toContainText('Great room to the toilet', { timeout: 20_000 });
  await expect(routes.locator('li', { hasText: 'Great room to the toilet' })).toContainText('Outdoors');
  await expect(routes.locator('li', { hasText: 'Primary bedroom to the toilet' })).toContainText('Indoors');
  await expect(page.locator('#check-tight')).toHaveCount(0);
  // the way out of a bedroom says what else leads out of it
  await expect(routes.locator('li', { hasText: 'Primary bedroom to the way out' })).toContainText(/window as well|no other way out|door to the outside/);
  await page.locator('#btn-check-unmark').click();
  expect(await overlay(page)).toEqual([]);

  await outdoors.locator('[data-do="outdoor-routes"]').click();
  const meant = page.locator('#design-check [data-rule="access.outdoors-meant"]');
  await expect(meant).toHaveCount(1, { timeout: 30_000 });
  // for information only: its group starts closed
  if (!(await meant.isVisible())) await page.locator('#design-check details.find-group', { has: page.locator('[data-rule="access.outdoors-meant"]') }).locator('> summary').click();
  await expect(outdoors).toHaveCount(0);
  await meant.locator('[data-do="outdoor-routes"]').click();
  await expect(outdoors).toHaveCount(1, { timeout: 30_000 });
});

test('wiring: every circuit is listed with its cable and drawn in its colour; walking routes take its place', async ({ page }) => {
  await open(page, JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8')));
  await page.getByRole('tab', { name: 'Electrical' }).click();
  await page.click('#btn-electrical-layout');
  await page.locator('#btn-fire').click();
  await expect(page.locator('#check-fire li')).toHaveCount(17);
  await expect(page.locator('#check-fire')).toContainText('no code check and no approval');
  await page.locator('#btn-wiring').click();
  await expect(page.locator('#check-wiring')).toContainText('The electrician chooses the real routes', { timeout: 20_000 });
  const n = await page.locator('#check-wiring li').count();
  const drawn = (await overlay(page)).filter((p: string) => p.startsWith('wire-')).length;
  expect(n).toBeGreaterThan(5);
  expect(drawn).toBeGreaterThanOrEqual(n);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/wiring.png` });
  await page.locator('#btn-routes').click();
  await expect(page.locator('#check-routes')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#check-wiring')).toHaveCount(0);
});

test('the properties of an item say what the check found about it, until the design changes', async ({ page }) => {
  await open(page, JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8')));
  const toilet = await page.evaluate(() => (Object.values((window as any).__contain3r.editor.store.doc.entities) as any[]).find((e) => e.type === 'toilet').id);
  const select = () => page.evaluate((id) => { const ed = (window as any).__contain3r.editor; ed.store.setSelection([id]); }, toilet);
  await page.locator('#btn-check').click();
  await expect(page.locator('#design-check')).toContainText('toilet', { timeout: 30_000 });
  await select();
  await page.locator('#rtab-props').click();
  await expect(page.locator('#props-found')).toContainText(/toilet/i);
  if (process.env.SHOTS) await page.locator('#props-found').screenshot({ path: `${process.env.SHOTS}/found.png` });
  await page.locator('#prop-lock').check();
  await expect(page.locator('#props-found')).toContainText('has changed since it was checked');
});

test('walking routes: narrow doors on the way are listed and drawn', async ({ page }) => {
  const d = JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8'));
  for (const e of Object.values(d.entities) as any[]) if (e.kind === 'opening' && d.entities[e.hostId]?.kind === 'wall' && /door/i.test(e.type)) e.widthMm = 700;
  await open(page, d);
  await page.locator('#btn-routes').click();
  await expect(page.locator('#check-tight li').first()).toContainText(`Narrow 2'-3 9/16" wide`, { timeout: 20_000 });
  const tight = await page.locator('#check-tight li').count();
  expect((await overlay(page)).filter((p: string) => /^(narrow|swing)-/.test(p))).toHaveLength(tight);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});

test('Auto-Correct All: a doorway in steel waits for a yes; the design as it was is kept', async ({ page }) => {
  const d = JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8'));
  // the end of the study wing free, where a doorway could go
  for (const [id, e] of Object.entries<any>(d.entities)) if (e.kind === 'furniture' && e.cx > 3658 && e.cy > 3000 && e.cy < 6096) delete d.entities[id];
  await open(page, d);
  const before = await entities(page);
  const joins = () => page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).filter((e: any) => e.kind === 'join').length);
  const n = await joins();
  await page.locator('#btn-correct-all').click();
  const offers = page.locator('#correct-offers > li');
  await expect(offers.filter({ hasText: 'doorway' }).first()).toBeVisible({ timeout: 60_000 });
  await expect(offers.filter({ hasText: 'doorway' }).first()).toContainText('structural engineer');
  expect(await joins()).toBe(n);
  await expect(page.locator('#correct-trial [data-stays="professional"]')).toHaveCount(1);
  await offers.filter({ hasText: 'doorway' }).first().locator('input').click();
  await expect(page.locator('#correct-steps')).toContainText('Yours to decide: untick it', { timeout: 60_000 });
  expect(await joins()).toBe(n + 1);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.locator('#btn-correct-apply').click();
  await expect(page.locator('#correct-said')).toContainText('The design as it was is kept', { timeout: 30_000 });
  const kept = await page.evaluate(() => Object.values<any>((window as any).__contain3r.editor.store.doc.alternatives).map((x) => ({ name: x.name, entities: JSON.stringify(x.design.entities) })));
  expect(kept).toEqual([{ name: expect.stringMatching(/^Before Auto-Correct/), entities: before }]);
  await page.locator('#btn-correct-undo').click();
  await expect.poll(() => entities(page)).toBe(before);
});

test('Auto-Correct All: one yes to all choices, one of them left out again, nothing changed before Apply', async ({ page }) => {
  test.setTimeout(240_000);
  const d = JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8'));
  for (const [id, e] of Object.entries<any>(d.entities)) if (e.kind === 'furniture' && (e.type === 'fridge' || (e.cx > 3658 && e.cy > 3000 && e.cy < 6096))) delete d.entities[id];
  await open(page, d);
  const before = await entities(page);
  await page.locator('#btn-correct-all').click();
  await expect(page.locator('#btn-accept-all')).toBeVisible({ timeout: 60_000 });
  await page.locator('#btn-accept-all').click();
  const mine = page.locator('#correct-steps > li').filter({ hasText: 'Yours to decide' });
  await expect(mine.filter({ hasText: /fridge/i }).first()).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('#correct-offers')).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await mine.filter({ hasText: /Add a fridge/i }).first().locator('input').click();
  await expect(page.locator('#correct-trial')).toContainText('Left out: ', { timeout: 90_000 });
  await expect(page.locator('#correct-steps')).not.toContainText('Add a fridge');
  await page.locator('#correct-trial').getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(() => entities(page)).toBe(before);
});

test('what is known and what is not: eight answers, none better than what the program can see, each leads to its findings', async ({ page }) => {
  await open(page);
  await page.locator('#design-states > summary').click();
  const row = (area: string) => page.locator(`#area-states > li[data-area="${area}"]`);
  await expect(page.locator('#area-states > li')).toHaveCount(8);
  await expect(row('geometry')).toHaveAttribute('data-status', 'failed');
  for (const area of ['support', 'acoustics', 'regulatory', 'penetration']) await expect(row(area)).toHaveAttribute('data-status', /unverified|failed/);
  await row('livability').locator('details > summary').click();
  const go = row('livability').locator('[data-goto]').first();
  const id = await go.getAttribute('data-goto');
  await go.click();
  await expect(page.locator(`#design-check [data-finding="${id}"]`).first()).toBeInViewport();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});

test('what was asked for: written down, compared after a check, and a lack of it is listed', async ({ page }) => {
  await open(page, JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8')));
  const before = await entities(page);
  await page.locator('#btn-check').click();
  const box = page.locator('#asked-for');
  await box.locator('summary').click();
  await expect(box.locator('[data-need="bedrooms"] [data-role="has"]')).toHaveText('2', { timeout: 30_000 });
  await expect(box.locator('[data-need="garage"] [data-role="has"]')).toHaveText('cannot be told');
  await page.locator('#btn-asked-from-design').click();
  await expect(box.locator('[data-need="courtyard"] input')).toBeChecked();
  await box.locator('[data-need="bedrooms"] input').fill('3');
  await page.locator('#btn-check').click();
  await expect(page.locator('#design-check')).toContainText('Bedrooms: 3 asked for, 2 in the design', { timeout: 30_000 });
  expect(await entities(page)).toBe(before);
});

test('getting about: chosen in the panel, checked with the rest, and the plan stays as it is', async ({ page }) => {
  await open(page, JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8')));
  const before = await entities(page);
  await page.locator('#getting-about > summary').click();
  await page.locator('#access-level').selectOption('wheelchair');
  await expect(page.locator('#access-list')).toContainText('Turning circle: at least');
  await page.locator('#btn-check').click();
  await expect(page.locator('#design-check')).toContainText('Whether there is a way in without steps is not known', { timeout: 30_000 });
  await page.locator('#access-level').selectOption('custom');
  await expect(page.locator('#access-doorMm')).toBeVisible();
  await page.locator('#access-level').selectOption('none');
  // the size of the people: off until it is entered, and off again
  await page.locator('#people-size > summary').click();
  await page.locator('#body-tallMm-on').check();
  await expect(page.locator('#people-size > summary')).toContainText("up to 6'-0\" tall");
  await page.locator('#body-tallMm').fill('6\' 9"');
  await page.locator('#body-tallMm').press('Enter');
  await expect(page.locator('#people-size > summary')).toContainText("6'-9");
  if (process.env.SHOTS) await page.locator('#people-size').screenshot({ path: `${process.env.SHOTS}/people.png` });
  await page.locator('#body-tallMm-on').uncheck();
  await expect(page.locator('#people-size > summary')).toContainText('not looked at');
  await page.locator('#btn-check').click();
  await expect(page.locator('#design-check')).not.toContainText('a way in without steps', { timeout: 30_000 });
  expect(await entities(page)).toBe(before);
});

test('a ramp: offered from the elevations entered, tried, accepted, drawn, and taken back in one step', async ({ page }) => {
  await open(page, JSON.parse(readFileSync('packages/reports/test/fixtures/ramp-home.json', 'utf8')));
  const before = await entities(page);
  const row = page.locator('#design-check [data-rule="accessible.entry"]');
  await expect(row).toContainText('The floor is 1\'-6" above the ground, and no ramp is drawn');
  await row.locator('[data-do="correct"]').click();
  await expect(page.locator('#correct-trial')).toContainText('Put a ramp 18\'-0" long', { timeout: 60_000 });
  await page.locator('#btn-correct-cancel').click();
  expect(await entities(page)).toBe(before);
  await row.locator('[data-do="correct"]').click();
  await page.locator('#btn-correct-apply').click({ timeout: 60_000 });
  await expect(page.locator('#design-check [data-rule="accessible.ramp"]')).toContainText('For the designer of the ramp', { timeout: 30_000 });
  await expect(row).toHaveCount(0);
  const drawn = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).filter((e: any) => e.type === 'ramp' || e.type === 'deck').length);
  expect(drawn).toBe(2);
  if (process.env.SHOTS) {
    await page.keyboard.press('Escape');
    await page.screenshot({ path: `${process.env.SHOTS}/ramp-plan.png` });
    await page.click('#view-3d');
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${process.env.SHOTS}/ramp-3d.png` });
    await page.click('#view-2d');
  }
  await page.keyboard.press('Control+z');
  await expect.poll(async () => Object.keys(JSON.parse(await entities(page))).sort().join()).toBe(Object.keys(JSON.parse(before)).sort().join());
});

test('advice on living in the home: a kind is put aside for the project, and shown again', async ({ page }) => {
  await open(page, JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8')));
  await page.locator('#btn-check').click();
  await page.locator('[data-group="living"] > summary').click({ timeout: 30_000 });
  const advice = page.locator('#design-check', { hasText: 'No place is drawn for' });
  await expect(advice).toBeVisible();
  await page.locator('[data-group="living"] li', { hasText: 'No place is drawn for' }).locator('[data-do="quiet"]').click();
  await expect(page.locator('#advice-quiet')).toContainText('1 kind of advice put aside', { timeout: 30_000 });
  await expect(page.locator('#design-check')).not.toContainText('No place is drawn for');
  await page.locator('#advice-quiet button').click();
  await expect(page.locator('#advice-quiet')).toHaveCount(0);
  await expect(page.locator('#design-check')).toContainText('No place is drawn for', { timeout: 30_000 });
});

test('deliveries: what goes in, what does not, and never as proof', async ({ page }) => {
  await open(page, JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8')));
  const before = await entities(page);
  await page.locator('#btn-deliveries').click();
  const box = page.locator('#check-deliveries');
  await expect(box).toBeVisible({ timeout: 90_000 });
  await expect(box).toContainText('This is no proof that a delivery works');
  await expect(box.locator('li').first()).toBeAttached();
  await expect(box.locator('[data-delivery="fits"]')).toContainText('Fridge');
  expect(await entities(page)).toBe(before);
});

test('the list by place, with the marks of the plans, and what is resolved since', async ({ page }) => {
  await open(page);
  const shown = page.locator('#design-check [data-finding]');
  const all = await shown.count();
  const options = await page.locator('#check-place option').allTextContents();
  // every room by its number, every container by its mark
  expect(options.filter((o) => /^\d{3} /.test(o)).length).toBeGreaterThan(3);
  expect(options.filter((o) => /^C\d+ /.test(o)).length).toBeGreaterThan(3);
  expect(new Set(options).size).toBe(options.length);
  await page.selectOption('#check-place', { label: options.find((o) => /^\d{3} Bathroom 1$/.test(o))! });
  const here = await shown.count();
  expect(here).toBeGreaterThan(0);
  expect(here).toBeLessThan(all);
  for (const t of await shown.allTextContents()) expect(t).toContain('Bathroom 1');
  await page.selectOption('#check-group', 'room');
  await expect(page.locator('#design-check .find-group[data-group] > summary > b').first()).toHaveText(/^\d{3} /);
  await page.selectOption('#check-group', 'system');
  await expect(page.locator('#check-filters [data-filter="resolved"]')).toHaveCount(0);
  await side(page).locator('[data-do="correct"]').click();
  await page.locator('#btn-correct-apply').click({ timeout: 40_000 });
  const done = page.locator('#check-filters [data-filter="resolved"]');
  await expect(done).toBeVisible({ timeout: 40_000 });
  await done.click();
  await expect(page.locator('[data-resolved]').filter({ hasText: 'Bathroom 1' }).first()).toBeVisible();
  await expect(shown).toHaveCount(0);
  // undone and checked again it is a finding as before
  const id = await page.locator('[data-resolved]').filter({ hasText: 'Bathroom 1' }).first().getAttribute('data-resolved');
  await page.click('#btn-undo');
  await page.locator('#btn-check').click();
  // only what the corrected plan had and this one has not may still be listed: advice on the other place of the toilet
  await expect(page.locator(`[data-resolved="${id}"]`)).toHaveCount(0, { timeout: 40_000 });
  if (await done.count()) await page.locator('#check-filters [data-filter="all"]').click();
  await expect(side(page)).toBeVisible();
});

test('a cut wall offers shorter openings, tried and cancelled like any correction', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('family-four-bedroom'));
  const joins = () => page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).filter((e: any) => e.kind === 'join').map((e) => JSON.stringify(e)).sort());
  const before = await joins();
  await page.locator('#rtab-checks').click();
  await page.locator('#btn-check').click();
  const wall = page.locator('[data-rule="structure.cuts.wall"]').filter({ has: page.locator('[data-do="keep-steel"]') }).first();
  await expect(page.locator('#check-place')).toBeVisible({ timeout: 90_000 });
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  await expect(wall).toContainText(/C\d+ /);
  // a wall with no shorter opening that works says why and loses its button; another one has an option
  const buttons = page.locator('[data-rule="structure.cuts.wall"] [data-do="keep-steel"]');
  for (let left = await buttons.count(); ; left--) {
    expect(left, 'walls left to ask').toBeGreaterThan(0);
    const asked = page.locator(`[data-rule="structure.cuts.wall"]`).filter({ hasText: (await wall.innerText()).split('\n').find((t) => /long wall/.test(t))!.slice(0, 60) });
    await wall.locator('[data-do="keep-steel"]').click();
    await expect.poll(async () => (await page.locator('#correct-both').count()) > 0 || (await buttons.count()) < left, { timeout: 90_000 }).toBe(true);
    if (await page.locator('#correct-both').count()) break;
    await expect(asked.first()).toContainText(/Every way tried would cause a problem|is short already/);
  }
  await expect(page.locator('#correct-both')).toBeVisible();
  await page.locator('#correct-both summary').click();
  await expect(page.locator('#correct-proposed')).toBeVisible();
  await expect(page.locator('#rpanel-checks')).toContainText('an engineer designs the framing');
  await expect(page.locator('#correct-trial')).toContainText(/wide, was (the whole shared wall|\d+'-)/);
  await expect(page.locator('#correct-trial')).not.toContainText('Item added');
  // one opening is added, or one that is there made shorter
  expect((await joins()).filter((x) => !before.includes(x))).toHaveLength(1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/keep-steel.png` });
  await page.evaluate(() => (window as any).__contain3r.editor.store.cancelTrial());
  expect(await joins()).toEqual(before);
});

test('next steps for what is not corrected: the opening itself, the product, and a list for the engineer', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  const door = await page.evaluate(async () => {
    const { editor } = (window as any).__contain3r;
    await editor.openSample('two-bedroom');
    const es = Object.values(editor.store.doc.entities) as any[];
    const o = es.find((e) => e.kind === 'opening' && editor.store.doc.entities[e.hostId]?.kind === 'container' && e.type === 'window');
    const product = { productId: 'user-1', category: 'windows/fixed', manufacturer: 'Synthetic Windows', name: 'W1', roughOpeningMm: { width: 5000, height: 3000 } };
    editor.store.execute({ label: 'test', recipe: (d: any) => {
      d.entities[o.id].type = 'cutout';
      d.selections = { gone: { id: 'gone', entityId: 'nothing', product, selectedAt: '2026-12-28T00:00:00.000Z' } };
    } });
    return o.id;
  });
  await page.click('#rtab-checks');
  await page.click('#btn-check');
  await expect(page.locator('#btn-engineer-questions')).toBeVisible({ timeout: 60_000 });
  const saved = page.waitForEvent('download');
  await page.click('#btn-engineer-questions');
  expect((await saved).suggestedFilename()).toMatch(/questions-for-the-engineer\.txt$/);
  // the same finding, for who reads it
  const first = page.locator('[data-finding]').first();
  await first.locator('[data-do="details"]').click();
  await expect(first.locator('[data-role="for-reader"]')).not.toContainText('Rule ');
  await page.locator('#check-reader').selectOption('designer');
  await expect(first.locator('[data-role="for-reader"]')).toContainText('Rule ');
  await page.locator('#check-reader').selectOption('owner');
  // the product of a window that is gone
  await page.locator('[data-do="drop-product"]').first().click();
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.selections ?? null)).toBeNull();
  await expect(page.locator('[data-do="drop-product"]')).toHaveCount(0, { timeout: 60_000 });
  // the hole to the outdoors
  await page.locator('[data-do="action"]', { hasText: 'Redesign opening' }).first().click();
  expect(await page.evaluate(() => [...(window as any).__contain3r.editor.store.selection])).toEqual([door]);
  await expect(page.locator('#rtab-props')).toHaveAttribute('aria-selected', 'true');
});

test('building it: each step of the work on site, with who settles it', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => (window as any).__contain3r.editor.openSample('courtyard-six'));
  await page.click('#rtab-checks');
  await page.click('#btn-feasibility');
  const box = page.locator('#check-feasibility');
  await expect(box.locator('[data-step="yard"]')).toContainText('closed on all sides');
  await expect(box.locator('[data-step="crane"]')).toContainText('written lifting plan');
  await box.locator('[data-step="crane"] button').click();
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.selection.size)).toBe(1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/building.png` });
});

test('the building code is screened as provisional: what looks short is listed with its source, never as a result', async ({ page }) => {
  await open(page);
  const list = page.locator('#check-screening');
  await list.locator('summary').first().click();
  const n = await list.locator('[data-screened]').count();
  expect(n).toBeGreaterThan(0);
  await expect(list).toContainText('not a result and not a statement that the rest complies');
  await expect(list.locator('a').first()).toHaveAttribute('href', /^https:/);
  await list.getByRole('button', { name: 'Show' }).first().click();
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.selection.size)).toBeGreaterThan(0);
  if (process.env.SHOTS) await list.screenshot({ path: `${process.env.SHOTS}/screening.png` });
});

test('a toilet only across the yard: Auto-Correct All names one more shower room, and builds it only after a yes', async ({ page }) => {
  await open(page, JSON.parse(readFileSync('packages/reports/test/fixtures/bath-house.json', 'utf8')));
  const before = await entities(page);
  const toilets = () => page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).filter((e: any) => e.type === 'toilet').length);
  await page.locator('#btn-correct-all').click();
  const offer = page.locator('#correct-offers > li').filter({ hasText: 'Build a shower room in the' });
  await expect(offer).toBeVisible({ timeout: 60_000 });
  await expect(offer).toContainText('A plumber confirms the route');
  await expect(offer).toContainText('Bathrooms: 2, were 1');
  await expect(page.locator('#correct-steps')).not.toContainText('shower room');
  expect(await toilets()).toBe(1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bath-offer.png` });
  await offer.locator('input').click();
  await expect(page.locator('#correct-steps')).toContainText('Build a shower room', { timeout: 60_000 });
  await expect(page.locator('#correct-steps')).toContainText('Yours to decide: untick it');
  expect(await toilets()).toBe(2);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bath-built.png` });
  await page.locator('#btn-correct-cancel').click();
  await expect.poll(() => entities(page)).toBe(before);
});

test('advice with a way: a floor without a toilet gets one shower room, shown first', async ({ page }) => {
  const d = JSON.parse(readFileSync('packages/reports/test/fixtures/far-toilet.json', 'utf8'));
  await open(page, d);
  const before = await entities(page);
  await page.locator('#check-filters button').filter({ hasText: 'For information' }).click();
  const advice = page.locator('[data-rule="livable.toilet-far"]');
  await advice.locator('[data-do="advice-way"]').click();
  await expect(page.locator('#correct-trial')).toContainText('Build a shower room in the', { timeout: 60_000 });
  await page.locator('#btn-correct-cancel').click();
  await expect.poll(() => entities(page)).toBe(before);
});

test('the summary counts what is listed, and findings of one kind are folded with each part still at hand', async ({ page }) => {
  await open(page);
  const rows = page.locator('#design-check [data-finding]');
  const filter = (f: string) => page.locator(`#check-filters [data-filter="${f}"]`);
  const number = async (f: string) => ((await filter(f).count()) ? Number(/(\d+)$/.exec((await filter(f).innerText()).trim())![1]) : 0);
  const all = await number('all');
  expect(await rows.count()).toBe(all);

  // every kind of severity: its number is what it lists, and together they are everything
  let sum = 0;
  for (const s of ['critical', 'warning', 'missing', 'professional', 'info']) {
    const n = await number(s);
    sum += n;
    if (!n) continue;
    await filter(s).click();
    await expect(rows).toHaveCount(n);
    await expect(page.locator(`#design-check [data-finding][data-severity="${s}"]`)).toHaveCount(n);
  }
  expect(sum).toBe(all);
  const fixable = await number('fixable');
  expect(fixable).toBeGreaterThan(0);
  await filter('fixable').click();
  await expect(rows).toHaveCount(fixable);
  await expect(rows.locator('input[type="checkbox"]')).toHaveCount(fixable);
  await filter('all').click();
  await expect(rows).toHaveCount(all);

  // each group says how many it has
  for (const g of await page.locator('#design-check .find-group[data-group]').all()) expect(await g.locator('[data-finding]').count()).toBe(Number(await g.locator('> summary > .fine').innerText()));

  // what was looked at without a finding, and the rules that give no result, are counted apart
  const passed = page.locator('#check-passed');
  expect(await passed.locator('li').count()).toBe(Number(await passed.locator('> summary > .fine').innerText()));
  expect(await passed.locator('li').count()).toBeGreaterThan(0);
  const [, unverified, meets, none] = /(\d+) rules? gives? no result because nobody has compared (?:it|them) with the source yet; (\d+) met; (\d+) not applicable/.exec((await passed.textContent())!)!.map(Number);
  // no rule has been compared with its source by a person, so none may count as met
  expect(unverified).toBeGreaterThan(0);
  expect(meets).toBe(0);
  expect(none).toBeGreaterThanOrEqual(0);

  // more than three of one kind stand behind one line that says how many; opened, each has its own buttons
  const folds = page.locator('#design-check .find-same');
  expect(await folds.count()).toBeGreaterThan(0);
  for (const f of await folds.all()) {
    const n = Number(/: (\d+) places$/.exec((await f.locator('> summary').textContent())!.trim())![1]);
    expect(n).toBeGreaterThan(3);
    expect(await f.locator('[data-finding]').count()).toBe(n);
    expect(new Set(await f.locator('[data-finding]').evaluateAll((l) => l.map((x) => x.getAttribute('data-rule')))).size).toBe(1);
  }
  const group = page.locator('#design-check .find-group[data-group]').filter({ has: page.locator('.find-same') }).first();
  if (!(await group.evaluate((x) => (x as HTMLDetailsElement).open))) await group.locator('> summary').click();
  const fold = group.locator('.find-same').first();
  await expect(fold.locator('[data-finding]').first()).toBeHidden();
  await fold.locator('> summary').click();
  const last = fold.locator('[data-finding]').last();
  await expect(last).toBeVisible();
  await last.locator('[data-do="details"]').click();
  await expect(last.locator('.find-details')).toBeVisible();
});
