/** The redesigned shell: measurements at the reference size, library cards, looks, and the Render workspace. */
/* eslint-disable @typescript-eslint/no-explicit-any -- reads the app's test hooks */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, sample?: string) {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  if (sample) {
    await page.click('#btn-samples');
    await page.click(`#sample-${sample}`);
    await expect(page.locator('#samples-modal')).toHaveCount(0);
  }
}
const box = async (page: Page, s: string) => {
  const b = (await page.locator(s).boundingBox())!;
  return [b.x, b.y, b.width, b.height].map(Math.round);
};
const doc = (page: Page) => page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc));

test('panels have the specified sizes at 1752 x 898', async ({ page }) => {
  await page.setViewportSize({ width: 1752, height: 898 });
  await open(page);
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d);
  expect(await box(page, '.topbar')).toEqual([0, 0, 1752, 56]);
  expect(await box(page, '#left-panel')).toEqual([0, 56, 287, 804]);
  expect(await box(page, '#main')).toEqual([287, 56, 1113, 804]);
  expect(await box(page, '#right-panel')).toEqual([1400, 56, 352, 804]);
  expect(await box(page, '.status')).toEqual([0, 860, 1752, 38]);
  const [x, y, w, h] = await box(page, '.view3d-toolbar');
  expect(y).toBe(64);
  expect(h).toBe(44);
  expect(Math.abs(x! + w! / 2 - (287 + 1113 / 2))).toBeLessThanOrEqual(2);
});

for (const [w, h] of [[1366, 768], [1536, 864], [1920, 1080], [2560, 1440], [3840, 2160]] as const)
  test(`no control is cut off or covered at ${w} x ${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page);
    await page.click('#view-3d');
    await page.waitForFunction(() => (window as any).__contain3r3d);
    const bad = await page.evaluate(() => {
      const out: string[] = [];
      if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls sideways');
      for (const b of document.querySelectorAll<HTMLElement>('.topbar button, .view3d-toolbar button, .status > *, #right-panel [role=tab], #left-panel [role=tab]')) {
        const r = b.getBoundingClientRect();
        if (!r.width) continue;
        const name = b.id || b.textContent!.trim();
        if (r.left < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`${name} outside the window`);
        if (b.scrollWidth > b.clientWidth + 1) out.push(`${name} text cut off`);
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (top && !b.contains(top) && !top.contains(b)) out.push(`${name} covered by ${top.id || top.className}`);
      }
      return out;
    });
    expect(bad).toEqual([]);
  });

test('library: pictures load, search, favourites and recently placed', async ({ page }) => {
  const missing: string[] = [];
  page.on('response', (r) => r.url().includes('/thumbs/') && r.status() !== 200 && missing.push(r.url()));
  await open(page);
  await expect.poll(() => page.locator('#pal-20hc img').evaluate((i: HTMLImageElement) => i.naturalWidth), { timeout: 20_000 }).toBe(224);
  await page.fill('#lib-search', 'sofa');
  await expect(page.locator('#pal-sofa')).toBeVisible();
  await expect(page.locator('#pal-20hc')).toHaveCount(0);
  await page.getByRole('button', { name: /^Add .* to favourites$/ }).first().click();
  await page.locator('#pal-sofa').focus();
  await page.keyboard.press('Enter');
  await page.fill('#lib-search', '');
  await page.click('#lib-fav');
  await expect(page.locator('.pal-item')).toHaveCount(1);
  await page.click('#lib-recent');
  await expect(page.locator('#pal-sofa')).toBeVisible();
  await page.click('#tab-containers');
  await expect(page.locator('#pal-20hc')).toBeVisible();
  // kept after a reload
  await page.reload();
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#lib-fav');
  await expect(page.locator('#pal-sofa')).toBeVisible();
  expect(missing).toEqual([]);
});

test('an exterior look goes on every container in one undo step', async ({ page }) => {
  await open(page, 'demonstration-home');
  const before = await doc(page);
  await page.evaluate(() => {
    const s = (window as any).__contain3r.editor.store;
    s.setSelection([(Object.values(s.doc.entities) as any[]).find((e) => e.kind === 'container').id]);
  });
  await page.selectOption('#finish-look', { label: 'Forest green' });
  await page.click('#finish-all');
  const colours = await page.evaluate(() => (Object.values((window as any).__contain3r.editor.store.doc.entities) as any[]).filter((e) => e.kind === 'container').map((e) => e.finishes?.exterior?.color));
  expect(new Set(colours)).toEqual(new Set(['#2f4a38']));
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  const strip = (s: string) => JSON.stringify(JSON.parse(s).entities);
  expect(strip(await doc(page))).toBe(strip(before));
});

/** width, height of a PNG */
const pngSize = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];

test('Render: pictures of the asked size from several views, clear background, saved; the design is untouched', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  // one container: the tests draw in software
  await page.locator('#pal-20hc').focus();
  await page.keyboard.press('Enter');
  const before = await doc(page);
  await page.click('#btn-render');
  await expect(page.locator('#render-modal')).toBeVisible();
  await page.selectOption('#shot-size', 'custom');
  await page.fill('#shot-w', '320');
  await page.fill('#shot-h', '200');
  // the lighter detail: tests draw in software
  await page.selectOption('#shot-style', 'presentation');
  await page.selectOption('#shot-detail', 'medium');
  await page.selectOption('#shot-samples', '8');
  await page.check('#shot-front');
  await page.check('#shot-clear');
  await page.click('#shot-run');
  await expect(page.locator('.shot')).toHaveCount(2, { timeout: 200_000 });
  await expect(page.locator('#shot-error')).toHaveCount(0);
  const seen = await page.locator('.shot img').first().evaluate(async (i: HTMLImageElement) => {
    await i.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [i.naturalWidth, i.naturalHeight];
    const g = c.getContext('2d')!;
    g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let clear = 0;
    let solid = 0;
    for (let k = 3; k < d.length; k += 4) {
      if (d[k]! < 5) clear++;
      else if (d[k]! > 250) solid++;
    }
    return { w: c.width, h: c.height, clear: clear / (d.length / 4), solid: solid / (d.length / 4) };
  });
  expect([seen.w, seen.h]).toEqual([320, 200]);
  expect(seen.clear).toBeGreaterThan(0.2);
  expect(seen.solid).toBeGreaterThan(0.05);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.shot button').first().click()]);
  expect(dl.suggestedFilename()).toMatch(/320x200\.png$/);
  expect(pngSize(readFileSync((await dl.path())!))).toEqual([320, 200]);
  expect(await doc(page)).toBe(before);
});

test('Render: cancel stops the work and leaves the dialog usable', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  // one container: the tests draw in software
  await page.locator('#pal-20hc').focus();
  await page.keyboard.press('Enter');
  await page.click('#btn-render');
  await page.selectOption('#shot-size', 'custom');
  await page.fill('#shot-w', '640');
  await page.fill('#shot-h', '360');
  await page.selectOption('#shot-style', 'presentation');
  await page.selectOption('#shot-detail', 'medium');
  await page.selectOption('#shot-samples', '256');
  await page.click('#shot-run');
  await expect(page.locator('#shot-progress')).toContainText('1 of 1', { timeout: 60_000 });
  await page.click('#shot-cancel');
  await expect(page.locator('#shot-run')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.shot')).toHaveCount(0);
  await expect(page.locator('#shot-error')).toHaveCount(0);
});
