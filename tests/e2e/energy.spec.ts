import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('heating in a year: figures entered, what is missing named, savings shown, one undo step each', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(async () => {
    const ed = (window as any).__contain3r.editor;
    await ed.openSample('two-bedroom');
    const d = structuredClone(ed.store.doc);
    d.insulation = {
      systems: { main: { id: 'main', name: 'Foam', layers: [{ id: 's', kind: 'container-steel', enabled: true }, { id: 'f', kind: 'spray-foam-closed', enabled: true, thicknessMm: 51, rPerInch: 6 }] } },
      surfaces: { 'exterior-wall': 'main', 'courtyard-wall': 'main', 'shared-wall': null, 'unconditioned-wall': 'main', roof: 'main', 'ceiling-shared': null, floor: null, 'floor-shared': null },
    };
    ed.store.load(d);
  });
  await page.click('#rtab-qty');
  const box = page.locator('#energy-use');
  await box.scrollIntoViewIfNeeded();
  await expect(page.locator('#energy-missing')).toContainText('U-factor');
  await expect(page.locator('#energy-year')).toHaveCount(0);
  for (const [id, v] of [['hdd', '1300'], ['cdd', '2600'], ['windowU', '0.3'], ['airChanges', '0.4'], ['heatCop', '3'], ['coolCop', '4'], ['priceKwh', '0.15']] as const) {
    const input = box.locator(`[data-figure="${id}"] input`);
    if (!(await input.isVisible())) await box.locator('summary').click();
    await input.fill(v);
    await input.blur();
  }
  await expect(page.locator('#energy-missing')).toHaveCount(0);
  await expect(page.locator('#energy-year')).toContainText(/Heating.*kWh of electricity, about \$/s);
  await expect(page.locator('#energy-ideas [data-idea="floor"]')).toContainText('pays back within 10 years');
  await expect(page.locator('#energy-all-sum')).toContainText('At least');
  await expect(page.locator('#energy-all [data-line="water"]')).toContainText('Hot water a day');
  if (process.env.SHOTS) await box.screenshot({ path: `${process.env.SHOTS}/energy.png` });
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  await expect(page.locator('#energy-missing')).toContainText('Price of electricity');
  await box.locator('summary').first().click();
  if (!(await page.locator('#energy-example-price').isVisible())) await box.locator('summary').first().click();
  await page.click('#energy-example-price');
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.energyFigures.priceKwh)).toBe(0.14);
});
