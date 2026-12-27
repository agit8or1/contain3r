/** Controls that live in a menu: "More 3D tools" above the 3D view, and Settings in the top bar. */
import { expect, type Page } from '@playwright/test';

const HOME: Record<string, string> = { '#btn-theme': '#btn-settings', '#btn-about': '#btn-settings' };
const menuOf = (sel: string) => HOME[sel] ?? '#btn-more';

async function open(page: Page, sel: string) {
  const l = page.locator(sel);
  if (!(await l.count())) await page.click(menuOf(sel));
  await expect(l).toBeVisible();
  return l;
}
async function shut(page: Page, sel: string) {
  const b = page.locator(menuOf(sel));
  if ((await b.count()) && (await b.getAttribute('aria-expanded')) === 'true') await b.click();
}
/** Click a control in its menu, as a person would: open the menu first. */
export async function clickTool(page: Page, sel: string) {
  await (await open(page, sel)).click();
  await shut(page, sel);
}
export async function selectTool(page: Page, sel: string, value: string) {
  await (await open(page, sel)).selectOption(value);
  await shut(page, sel);
}
export async function expectPressed(page: Page, sel: string, on: 'true' | 'false') {
  await expect(await open(page, sel)).toHaveAttribute('aria-pressed', on);
  await shut(page, sel);
}
/** Pick a look in the Presentation menu above the 3D view. */
export async function pickStyle(page: Page, id: string) {
  await page.click('#btn-style');
  await page.click(`#style-${id}`);
}
/** The look the 3D view is in. */
export async function expectStyle(page: Page, label: string) {
  await expect(page.locator('#btn-style')).toHaveText(label);
}
