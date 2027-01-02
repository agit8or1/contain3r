/** The wizard offers a plan with room to turn where the chosen one has none (cost directive, section 32). */
import { expect, test } from '@playwright/test';
test('a wish for a wheelchair-friendly home leads to a plan that has the room', async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await page.click('#btn-wizard');
  const access = page.locator('#wizard-access');
  for (const d of await page.locator('#wizard-modal details:not([open]) > summary').all()) await d.click();
  await expect(page.locator('#wizard-easier')).toHaveCount(0);
  await access.selectOption('wheelchair');
  await expect(page.locator('#wizard-easier')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/easier.png` });
  await page.locator('#wizard-easier button').first().click();
  await expect(page.locator('#wizard-easier')).toHaveCount(0);
});
