/** Files for other programs (cost directive, section 74). */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('plans and model are downloaded for CAD and 3D programs', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.click('#start-sample-two-bedroom');
  await page.waitForFunction(() => (window as any).__contain3r?.plan && Object.keys((window as any).__contain3r.editor.store.doc.entities).length > 0);
  await page.click('#btn-file-menu');
  await page.click('#menu-export-other');
  await expect(page.locator('#export-files')).toBeVisible({ timeout: 20_000 });
  const get = async (kind: string) => {
    const wait = page.waitForEvent('download', { timeout: 60_000 });
    await page.click(`#export-${kind}`);
    const f = await wait;
    await expect(page.locator('#export-said')).toHaveText('The file was downloaded.');
    return { name: f.suggestedFilename(), bytes: readFileSync((await f.path())!) };
  };
  const dxf = await get('dxf');
  expect(dxf.name).toMatch(/\.dxf$/);
  expect(dxf.bytes.toString()).toContain('L1-WALLS');
  const glb = await get('glb');
  expect(glb.bytes.subarray(0, 4).toString()).toBe('glTF');
  expect(glb.bytes.readUInt32LE(8)).toBe(glb.bytes.length);
  expect((await get('obj')).bytes.subarray(0, 2).toString()).toBe('PK');
  await page.locator('#export-modal').screenshot({ path: 'test-results/export.png' });
  expect(errors).toEqual([]);
});
