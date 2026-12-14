/**
 * Acknowledgments & Project Origins on the About page: always visible, both copyright lines,
 * MIT License, external links open in a new tab with noopener noreferrer, no third-party logo,
 * accessible in both themes, readable on a phone. Offline: external links are checked, not opened.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';

async function openAbout(page: Page) {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#app-version');
  await page.locator('#about-tab-about').click();
}

for (const width of [1440, 390]) {
  test(`acknowledgment card is visible, complete and safe (${width}px, both themes)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openAbout(page);
    const card = page.locator('#about-acknowledgments');
    await expect(card).toBeVisible();
    await expect(card.locator('h3')).toHaveText('Acknowledgments & Project Origins');
    for (const t of [
      'originally developed by Oasis Engineering',
      'We sincerely appreciate Oasis Engineering',
      'independently maintained project',
      'Dewey Straughn',
      'Copyright © 2025 Oasis Engineering',
      'Copyright © 2026 Dewey Straughn',
      'MIT License',
      'not affiliated with or endorsed by Oasis Engineering',
    ])
      await expect(card).toContainText(t);
    const links = card.locator('a');
    const hrefs = await links.evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
    expect(new Set(hrefs)).toEqual(new Set(['https://github.com/oasiseng/container_home_layout_tool', 'https://oasisengineering.com/', 'https://github.com/agit8or1/contain3r']));
    for (const a of await links.all()) {
      await expect(a).toHaveAttribute('target', '_blank');
      await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    }
    await expect(card.locator('img, svg')).toHaveCount(0); // no third-party logo
    // fits the dialog without horizontal scrolling
    expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    // the card comes before the version table
    expect(await page.evaluate(() => {
      const c = document.getElementById('about-acknowledgments')!;
      const v = document.getElementById('about-versions')!;
      return !!(c.compareDocumentPosition(v) & Node.DOCUMENT_POSITION_FOLLOWING);
    })).toBe(true);
    for (const theme of ['dark', 'light'] as const) {
      await page.evaluate((t) => (window as any).__contain3r.editor.setSettings({ theme: t }), theme);
      await expect(card).toBeVisible();
      const r = await new AxeBuilder({ page }).include('#about-acknowledgments').analyze();
      expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${theme}: ${v.id}: ${v.nodes[0]?.failureSummary}`)).toEqual([]);
      await page.screenshot({ path: `test-results/about-ack-${width}-${theme}.png` });
    }
  });
}
