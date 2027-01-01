/** Network and security; solar, battery and backup power: entered by hand, kept, undone, and never made up. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('reach, panels and a battery: only what is entered is worked out', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#start-sample-two-bedroom');
  const doc = <T>(f: string) => page.evaluate((k) => (window as any).__contain3r.editor.store.doc[k], f) as Promise<T>;
  await expect.poll(() => doc('name')).toMatch(/bedroom/i);
  await page.evaluate(() => { const c = (window as any).__contain3r; const l = c.editor.store.doc.levels[0].id; c.editor.store.execute({ label: 'AP', recipe: (d: any) => { d.entities.ap = { id: 'ap', levelId: l, kind: 'device', type: 'accessPoint', cx: 0, cy: 0, rot: 0, heightMm: 0 }; } }); });
  await page.getByRole('tab', { name: 'Quantities' }).click();
  const box = page.locator('#systems');
  await box.scrollIntoViewIfNeeded();
  await expect(box.locator('#net-cover li').first()).toHaveAttribute('data-state', 'not-said');
  await box.locator('#net-open').fill("60'");
  await box.locator('#net-open').blur();
  await expect(box.locator('#net-cover li[data-state=expected]').first()).toBeVisible();
  const load = box.locator('#systems-load');
  if (await load.count()) {
    await load.locator('summary').click();
    await load.locator('#service-amps').fill('30');
    await load.locator('#service-amps').blur();
    await expect(load.locator('#load-result')).toBeVisible();
    await page.click('#btn-undo');
  }
  const power = box.locator('#systems-power');
  await power.locator('summary').first().click();
  await power.locator('#solar-mount').selectOption('roof');
  await expect(power.locator('#power-result')).toContainText('structural engineer');
  await power.locator('#solar-panels').fill('2.5');
  await power.locator('#solar-panels').blur();
  await expect(power.locator('#solar-panels-bad')).toBeVisible();
  expect((await doc<any>('power')).panels).toBeUndefined();
  await power.locator('#battery-kwh').fill('13.5');
  await power.locator('#battery-kwh').blur();
  await expect.poll(async () => (await doc<any>('power')).batteryWh).toBe(13500);
  if (process.env.SYSTEMS_SHOT) await page.screenshot({ path: process.env.SYSTEMS_SHOT });
  await page.click('#btn-undo');
  await expect.poll(async () => (await doc<any>('power')).batteryWh).toBeUndefined();
  expect(errors).toEqual([]);
});
