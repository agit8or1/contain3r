/** The policy for fixing things to the containers (directive of 2026-12-31, section 6): chosen, compared, set trade by trade, undone. */
import { expect, test } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */

test('insulation: the policy for the steel is chosen, compared, set by trade and undone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.evaluate(() => {
    (window as any).__contain3r.editor.store.execute({
      label: 'test box',
      recipe: (d: any) => {
        const L = d.levels[0].id;
        d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0, label: 'North' };
        d.entities.t = { id: 't', kind: 'furniture', type: 'toilet', levelId: L, cx: 0, cy: 0, rot: 0 };
      },
    });
  });
  await page.click('#rtab-qty');
  await page.click('#btn-insulation-b');
  const sec = page.locator('#attachment-policy');
  const policy = sec.locator('select[aria-label="Policy for fixing to the containers"]');
  await expect(policy).toHaveValue('no-incidental');
  await expect(sec.locator('#policy-trades')).toHaveCount(0);

  await page.click('#btn-policy-compare');
  const failed = async (k: string) => Number(await sec.locator(`[data-policy-row="${k}"] td`).nth(1).textContent());
  expect(await failed('conventional')).toBeLessThan(await failed('strict'));

  await policy.selectOption('conventional');
  await expect(sec.locator('[data-trade="interior-framing"]')).toHaveAttribute('data-state', 'unverified');
  await policy.selectOption('custom');
  // one's own policy starts from the one before it
  const framing = sec.locator('select[aria-label="Interior framing: rule"]');
  await expect(framing).toHaveValue('allowed');
  await framing.selectOption('never');
  await expect(sec.locator('[data-trade="interior-framing"]')).toHaveAttribute('data-state', 'failed');

  const pipes = sec.locator('[data-support="plumbing-supports"]');
  await pipes.locator('select').selectOption('framing');
  await expect(sec.locator('[data-trade="plumbing-supports"]')).toHaveAttribute('data-state', 'unverified');
  await pipes.locator('input').fill('P-3');
  await pipes.locator('input').blur();
  await expect(sec.locator('[data-trade="plumbing-supports"]')).toHaveAttribute('data-state', 'verified');
  if (process.env.POLICY_SHOT) await sec.screenshot({ path: process.env.POLICY_SHOT });

  await page.click('#btn-policy-clear');
  await expect(policy).toHaveValue('no-incidental');
  await page.keyboard.press('Control+z');
  await expect(policy).toHaveValue('custom');
  expect(errors).toEqual([]);
});
