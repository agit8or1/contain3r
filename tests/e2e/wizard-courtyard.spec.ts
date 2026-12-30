/** The width of the courtyard in the design wizard (directive 2026-12-28, section 12). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('the courtyard is made as wide as chosen; layouts without one do not ask', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await expect(page.locator('#wizard-courtyard')).toHaveCount(0);
  await page.check('#wizard-layouts input[value="square"]', { force: true });
  await expect(page.locator('#wizard-courtyard')).toHaveValue('24');
  await expect(page.locator('#wizard-courtyard option')).toHaveCount(17);
  await page.selectOption('#wizard-courtyard', '16');
  await expect(page.locator('#wizard-courtyard-size')).toContainText('about 16′ × 40′');
  if (process.env.SHOTS) await page.locator('#wizard-modal').screenshot({ path: `${process.env.SHOTS}/wizard-courtyard.png` });
  // longer containers make a longer front: the least there is 21 ft
  await page.selectOption('#wizard-length', '45');
  await expect(page.locator('#wizard-courtyard')).toHaveValue('21');
  await page.selectOption('#wizard-length', '40');
  await expect(page.locator('#wizard-courtyard')).toHaveValue('16');
  await page.click('#btn-wizard-create');
  // this home is improved in several steps before it opens: about 10 s of work
  await expect(page.locator('#wizard-modal')).toHaveCount(0, { timeout: 40_000 });
  const gap = await page.evaluate(() => {
    const d = (window as any).__contain3r.editor.store.doc;
    const side = Object.values(d.entities).filter((e: any) => e.kind === 'container' && e.label === 'Hall' && e.levelId === d.levels[0].id && (e.rot === 90 || e.rot === 270)) as any[];
    const xs = side.map((e) => e.cx).sort((a, b) => a - b);
    return { halls: side.length, feet: (xs.at(-1) - xs[0] - 2438) / 304.8, wizard: d.intent.wizard.courtyard };
  });
  expect(gap.halls).toBe(2);
  expect(gap.feet).toBeCloseTo(16, 1);
  expect(gap.wizard).toBe(16);
});
