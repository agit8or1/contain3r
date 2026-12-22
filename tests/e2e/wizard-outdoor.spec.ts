/** Decks, porch, roof and yard in the design wizard (owner request 2026-12-22). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('porch, back deck, side deck, roof and yard are chosen with their sizes and built', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await page.selectOption('#wizard-porch', 'porch');
  await page.selectOption('#wizard-porch-width', '16');
  await page.selectOption('#wizard-porch-depth', '8');
  await expect(page.locator('#wizard-rear-width')).toHaveCount(0);
  await page.selectOption('#wizard-rear', 'patio');
  await page.selectOption('#wizard-rear-width', '30');
  await page.selectOption('#wizard-rear-depth', '12');
  await page.selectOption('#wizard-sideDeck', 'W');
  await page.selectOption('#wizard-side-width', '12');
  await page.selectOption('#wizard-roof', 'pitched');
  await page.check('#wizard-yard-trees');
  await page.selectOption('#wizard-fence', 'picket');
  await expect(page.locator('#wizard-decks')).toContainText('covered porch 16′ × 8′');
  await expect(page.locator('#wizard-decks')).toContainText('patio 30′ × 12′');
  await expect(page.locator('#wizard-decks')).toContainText('open deck 12′ × 6′');
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0);
  const types = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).filter((e: any) => e.kind === 'outdoor').map((e: any) => e.type).sort());
  expect(types).toEqual(['deck', 'fencePicket', 'patio', 'porch', 'roofFlat', 'roofPitched', 'shrub', 'treeConifer', 'treeShade'].sort());
  // a shaped home has a courtyard, and no pitched roof to choose
  await page.click('#btn-wizard');
  await page.locator('#wizard-layouts input[value=u]').check({ force: true });
  await expect(page.locator('#wizard-outdoor')).toContainText('In the courtyard');
  await expect(page.locator('#wizard-roof option')).toHaveCount(2);
});
