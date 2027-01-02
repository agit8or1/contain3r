/**
 * Construction inspector in the browser (construction estimating directive §16): layers over the
 * plan and the 3D view, a part chosen by a click, and a materials item shown in the model.
 */
import { expect, test, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

const open = async (page: Page) => {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.editor);
  await page.click('#btn-wizard');
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0);
  await page.click('#rtab-qty');
};
const overlay = (page: Page) => page.evaluate(() => (window as any).__contain3r.editor.ui.overlay);

test('layers: presets, one layer, transparency, a part chosen on the plan with its materials; off when closed', async ({ page }) => {
  await open(page);
  const sec = page.locator('#construction-inspector');
  expect(await overlay(page)).toBeNull();
  await sec.locator('#inspect-on').check();
  await expect.poll(async () => (await overlay(page))?.parts.length).toBeGreaterThan(5);

  await sec.locator('[data-preset="interior"]').click();
  await expect(sec.locator('[data-preset="interior"]')).toHaveAttribute('aria-pressed', 'true');
  await sec.locator('#layer-options summary').click();
  await sec.locator('[data-layer="finishes"] input').uncheck();
  await expect.poll(async () => (await overlay(page)).parts.every((p: any) => p.id.startsWith('framing:'))).toBe(true);
  await sec.locator('#layer-opacity').fill('0.8');
  await expect.poll(async () => (await overlay(page)).opacity).toBe(0.8);

  // click the middle of an inner wall
  const at = await page.evaluate(() => {
    const w = (window as any).__contain3r;
    const p = w.editor.ui.overlay.parts[0];
    const v = w.plan.view;
    const r = document.querySelector('#plan')!.getBoundingClientRect();
    const b = p.boxes[0];
    return { id: p.id, x: r.left + v.width / 2 + v.panX + b.cx * v.scale, y: r.top + v.height / 2 + v.panY + b.cy * v.scale };
  });
  await page.mouse.click(at.x, at.y);
  await expect(sec.locator(`[data-part="${at.id}"]`)).toBeVisible();
  await expect(sec.locator('.layer-part [data-item]').first()).toBeVisible();
  await expect(sec.locator('[data-role="part-cost"]')).toContainText('Estimated installed cost');
  // the click chose the part, not the item in the design
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.selection.size)).toBe(0);

  await page.click('#rtab-props');
  await expect.poll(() => overlay(page)).toBeNull();
});

test('“Show in model” on a materials item highlights its parts, or its items when it has no layer', async ({ page }) => {
  await open(page);
  const row = (k: string) => page.locator(`#rpanel-qty tr[data-item="${k}"]`).first();
  await row('steel.removal-beam').locator('button').first().click();
  await page.locator('[data-role="show-item"]').first().click();
  await expect(page.locator('#inspect-on')).toBeChecked();
  await expect.poll(async () => (await overlay(page)).selected.length).toBeGreaterThan(0);
  expect((await overlay(page)).selected.every((s: string) => s.startsWith('beam:'))).toBe(true);
  await expect(page.locator('#construction-inspector [data-role="many"], #construction-inspector .layer-part').first()).toBeVisible();

  await row('fixture.toilet').locator('button').first().click();
  await page.locator('tr[data-item="fixture.toilet"] + tr [data-role="show-item"]').click();
  await expect
    .poll(() => page.evaluate(() => { const st = (window as any).__contain3r.editor.store; return [...st.selection].map((i) => st.doc.entities[i as string].type); }))
    .toEqual(['toilet']);
});

test('3D: a click chooses the part under the pointer, and the layers follow the floors', async ({ page }) => {
  await open(page);
  await page.locator('#inspect-on').check();
  await page.locator('[data-preset="compare"]').click();
  await page.evaluate(() => (window as any).__contain3r.editor.setUi({ view: '3d' }));
  // the 3D engine loads now: wait for the drawn model, then for the opening view to settle
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0, null, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  const box = (await page.locator('#view3d-canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  // software WebGL under parallel load: one drawn frame can keep the page busy for more than 5 s
  await expect.poll(async () => (await overlay(page)).selected.length, { timeout: 30_000 }).toBe(1);
  await expect(page.locator('#construction-inspector .layer-part')).toBeVisible();
});

test('water, air and power as layers, and the rooms in colors by cost, one at a time', async ({ page }) => {
  await open(page);
  const sec = page.locator('#construction-inspector');
  await sec.locator('#inspect-on').check();
  await sec.locator('[data-preset="services"]').click();
  await expect.poll(async () => [...new Set((await overlay(page)).parts.map((p: any) => p.id.split(':')[0]))].sort()).toEqual(['air', 'cable', 'cold', 'drain', 'hot']);
  await page.click('#view-3d');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/services-3d.png' });
  await sec.locator('#cost-colors-on').check();
  await expect(sec.locator('#inspect-on')).not.toBeChecked();
  await expect.poll(async () => (await overlay(page))?.parts.every((p: any) => p.id.startsWith('cost:'))).toBe(true);
  await expect(sec.locator('[data-cost-room]').first()).toContainText('$');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/cost-3d.png' });
  await sec.locator('#cost-colors-on').uncheck();
  await expect.poll(() => overlay(page)).toBeNull();
});
