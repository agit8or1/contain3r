/**
 * Insulation design in the browser (construction estimating milestone 5): preset B on two 40′
 * high cubes side by side, the shared wall finished only, warnings, finished interior, undo; the
 * takeoff's interior comes from the design. Also: report writers load on demand (DOCX, XLSX).
 */
import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
/* eslint-disable @typescript-eslint/no-explicit-any */

const URL = '/apps/web/dist/index.html';

async function openPair(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({
      label: 'test pair',
      recipe: (d: any) => {
        const L = d.levels[0].id;
        d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0, label: 'North' };
        d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0, label: 'South' };
      },
    });
  });
  await page.click('#rtab-qty');
}

test('insulation: preset B, shared wall finished only, warnings, finished sizes, unconditioned, undo', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openPair(page);
  const sec = page.locator('#insulation');
  await expect(sec).toContainText('never insulated twice');
  await page.click('#btn-insulation-b');

  // the shared long wall has area in its own class, finished only
  const shared = sec.locator('[data-surface="shared-wall"]');
  await expect(shared.locator('select')).toHaveValue('finish');
  await expect(shared.locator('[data-role="area"]')).not.toHaveText(/^0/);
  // the takeoff's interior is the design: closed-cell spray foam and gypsum board
  await expect(page.locator('#takeoff2-table tr[data-item="insulation.spray-foam"]')).toBeVisible();
  await expect(page.locator('#takeoff2-table tr[data-item="drywall.gypsum-board"]')).toBeVisible();
  // R-values are not invented: nominal R unknown until entered
  await expect(sec.locator('[data-surface="exterior-wall"] [data-role="nominal-r"]')).toHaveText('R ?');
  await expect(sec.locator('#insulation-warnings li[data-code="energy-targets"]')).toBeVisible();
  await expect(sec.locator('#insulation-warnings li[data-code="missing-thermal-barrier"]')).toHaveCount(0);

  // the thermal barrier switched off: foam needs one (a warning on each surface using the system:
  // exterior walls and roof); undo restores it
  const main = sec.locator('details[data-system="main"]');
  await main.locator('summary').click();
  await main.locator('[data-layer="thermal-barrier"] input[type="checkbox"]').first().uncheck();
  await expect(sec.locator('#insulation-warnings li[data-code="missing-thermal-barrier"]')).toHaveCount(2);
  await page.click('#btn-undo'); // (Ctrl+Z is left to a focused checkbox)
  await expect(sec.locator('#insulation-warnings li[data-code="missing-thermal-barrier"]')).toHaveCount(0);

  // rated R per inch entered: nominal R = 6.5 × 51 / 25.4 = 13.05
  await main.locator('[data-layer="spray-foam-closed"] input[aria-label="Rated R per inch"]').fill('6.5');
  await main.locator('[data-layer="spray-foam-closed"] input[aria-label="Rated R per inch"]').blur();
  await expect(sec.locator('[data-surface="exterior-wall"] [data-role="nominal-r"]')).toHaveText('R 13.05');

  // finished interior: preset B takes 102 mm off each wall; A keeps more floor
  await expect(sec.locator('#insulation-usable')).toContainText('lost to the build-up');
  const rows = sec.locator('#insulation-compare tbody tr');
  await expect(rows).toHaveCount(2);

  // South unconditioned: no interior lines for it, North's wall to it is its own class
  await sec.locator('tr[data-container="b"] input[type="checkbox"]').uncheck();
  await expect(sec.locator('[data-surface="unconditioned-wall"] [data-role="area"]')).not.toHaveText(/^0/);
  const south = await page.evaluate(() => (window as any).__contain3r.editor.getSnapshot().derived.takeoff2.records.filter((r: any) => r.subject.id === 'b' && r.slot === 'container.interior').length);
  expect(south).toBe(0);

  // removed: the old default interior comes back
  await page.click('#btn-insulation-remove');
  await expect(page.locator('#btn-insulation-b')).toBeVisible();
  expect(errors).toEqual([]);
});

test('report writers load on demand: bill of materials as DOCX and XLSX', async ({ page }) => {
  await openPair(page);
  const before = await page.evaluate(() => !!(window as any).__contain3rReports);
  expect(before).toBe(false);
  await page.selectOption('#report-kind', 'bom');
  for (const [id, part] of [
    ['#btn-report-docx', 'word/document.xml'],
    ['#btn-report-xlsx', 'xl/workbook.xml'],
  ] as const) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click(id)]);
    const bytes = await (await dl.createReadStream()).toArray();
    const files = unzipSync(new Uint8Array(Buffer.concat(bytes)));
    expect(Object.keys(files)).toContain(part);
  }
});

test('nothing fastened to the steel: looked at first, applied as one step, undone; the supports are then missing', async ({ page }) => {
  await openPair(page);
  await page.click('#btn-insulation-a');
  const box = page.locator('#shell-attachments');
  await expect(box).toHaveAttribute('data-state', 'failed');
  await page.click('#btn-shell-preview');
  await expect(page.locator('#shell-preview')).toContainText('0 after');
  // looking changes nothing
  await page.click('#btn-shell-cancel');
  await expect(box).toHaveAttribute('data-state', 'failed');
  await page.click('#btn-shell-preview');
  await page.click('#btn-shell-apply');
  await expect(box).toHaveAttribute('data-state', 'unverified');
  await expect(box).toContainText('Its support is not designed yet');
  await expect(page.locator('#btn-shell-preview')).toHaveCount(0);
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  await expect(box).toHaveAttribute('data-state', 'failed');
});

test('ways to hold the walls: compared on request, chosen as one step, undone', async ({ page }) => {
  await openPair(page);
  await page.click('#btn-insulation-a');
  await page.click('#btn-ways');
  const rows = page.locator('#wall-ways tbody tr');
  await expect(rows).toHaveCount(6);
  await expect(page.locator('#wall-ways [data-way="own-frame"]')).toContainText('at least');
  const before = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.insulation));
  await page.getByRole('button', { name: 'Use: Own frame, 2×4 on edge' }).click();
  await expect(page.locator('#shell-attachments')).toHaveAttribute('data-state', 'unverified');
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.insulation))).toBe(before);
});

test('an exception for the steel: failed until every field is filled in, then documented, and taken back', async ({ page }) => {
  await openPair(page);
  await page.click('#btn-insulation-a');
  const all = page.locator('#shell-attachments [data-exception]');
  await expect(all.first()).toBeVisible();
  const n = await page.locator('#shell-attachments li[data-state="failed"]').count();
  const part = all.first();
  await part.locator('summary').click();
  await expect(part.locator('[data-act="save"]')).toBeDisabled();
  await part.locator('[data-field="location"]').fill('North wall, beside the panel');
  await part.locator('[data-field="reason"]').fill('Panel board');
  await part.locator('[data-act="save"]').click();
  await expect(page.locator('#shell-attachments')).toContainText('The exception for it lacks');
  await expect(page.locator('#shell-attachments li[data-state="failed"]')).toHaveCount(n);
  const again = all.first();
  await again.locator('[data-field="sealing"]').fill('Sealant and gasket');
  await again.locator('[data-field="corrosion"]').fill('Zinc primer');
  await again.locator('[data-field="reviewedBy"]').fill('Test, 2026-12-30');
  await again.locator('[data-act="save"]').click();
  await expect(page.locator('#shell-attachments li[data-state="failed"]')).toHaveCount(n - 1);
  await page.locator('#shell-attachments li[data-state="verified"] [data-act="remove"]').click();
  await expect(page.locator('#shell-attachments li[data-state="failed"]')).toHaveCount(n);
});

test('boxes that do not fit in a shallow wall: seen, moved to a raceway, and put back', async ({ page }) => {
  await openPair(page);
  await page.evaluate(() => {
    (window as any).__contain3r.editor.store.execute({
      label: 'outlet',
      recipe: (d: any) => {
        d.entities.o = { id: 'o', kind: 'device', levelId: d.levels[0].id, type: 'outlet', cx: 0, cy: -1130, rot: 180, circuit: 'A' };
      },
    });
  });
  await page.click('#btn-insulation-a');
  await page.fill('#insulation-box-depth', '2.5');
  await page.locator('#insulation-box-depth').blur();
  await page.click('#btn-services');
  await expect(page.locator('#services-sum')).toContainText('Boxes: 1 do not fit');
  await page.click('#btn-raceway');
  await page.click('#btn-services');
  await expect(page.locator('#services-sum')).toContainText('Boxes: 0 do not fit, 1 not verified');
  await expect(page.locator('#services')).toContainText('Raceway on 1 wall');
  await page.click('#btn-raceway-off');
  await page.click('#btn-services');
  await expect(page.locator('#services-sum')).toContainText('Boxes: 1 do not fit');
});

test('insulation all round, and the causes behind a layer that is not settled', async ({ page }) => {
  await openPair(page);
  await page.click('#btn-insulation-b');
  const warm = page.locator('#thermal-boundary');
  const before = await warm.getAttribute('data-closed');
  await expect(warm.locator('tbody tr')).not.toHaveCount(0);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({ label: 'floor off', recipe: (d: any) => { delete d.insulation.surfaces.floor; } });
  });
  await expect(warm).toHaveAttribute('data-closed', 'false');
  await expect(warm).toContainText('cannot be called energy optimized');
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  await expect(warm).toHaveAttribute('data-closed', before!);
  const causes = page.locator('#envelope-causes');
  await causes.locator('summary').click();
  await expect(causes.locator('li').first()).toBeVisible();
  await page.locator('#shell-attachments').screenshot({ path: 'test-results/envelope.png' });
});
