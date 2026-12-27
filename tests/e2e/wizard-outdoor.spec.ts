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

test('balconies upstairs and a door onto the side deck, with posts and guards in 3D', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await expect(page.locator('#wizard-balcony')).toHaveCount(0); // one storey
  await page.selectOption('#wizard-storeys', '2');
  await page.selectOption('#wizard-porch', 'porch');
  await page.selectOption('#wizard-porch-width', '24');
  await page.selectOption('#wizard-porch-depth', '10');
  await page.selectOption('#wizard-balcony', 'both');
  await page.selectOption('#wizard-balcony-width', '16');
  await page.selectOption('#wizard-balcony-depth', '8');
  await page.selectOption('#wizard-sideDeck', 'E');
  await expect(page.locator('#wizard-sideDoor')).toBeChecked();
  await expect(page.locator('#wizard-balconies')).toContainText('upper floor 16′ × 8′, upper floor 16′ × 8′');
  await expect(page.locator('#wizard-outdoor-missing')).toHaveCount(0);
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0);
  const ids = await page.evaluate(() => Object.keys((window as any).__contain3r.editor.store.doc.entities).filter((k) => /^(balcony|door-out)-/.test(k)).sort());
  expect(ids).toEqual(['balcony-1', 'balcony-2', 'door-out-1', 'door-out-2', 'door-out-3']);
});
