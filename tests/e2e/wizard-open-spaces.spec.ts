/** Large open spaces in the design wizard (owner request 2026-12-22). */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('a large living room and a home theater are chosen, named in the plan and built', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await page.selectOption('#wizard-living', '3');
  await page.selectOption('#wizard-theater', '2');
  await expect(page.locator('#wizard-plan')).toContainText('large living room, one open space (24′ × 40′)');
  await expect(page.locator('#wizard-plan')).toContainText('Home theater');
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0);
  const labels = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.entities).map((e: any) => e.label ?? ''));
  expect(labels.filter((l: string) => l.includes('Large living room'))).toHaveLength(2);
  expect(labels.filter((l: string) => l.includes('Home theater'))).toHaveLength(2);
  // tiny homes have no such choice
  await page.click('#btn-wizard');
  await page.selectOption('#wizard-type', 'tiny');
  await expect(page.locator('#wizard-open-spaces')).toHaveCount(0);
});
