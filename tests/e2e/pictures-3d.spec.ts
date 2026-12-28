/**
 * Pictures of the home in 3D, against stored ones (directive section 17): made by Render at a fixed size, so the
 * window does not matter, and without its surroundings, so that only the building counts. Kept as a grid of how
 * light each part is: edges and noise do not matter, a wall, roof or window that is gone does. After a change that is meant:
 *   UPDATE_PICTURES=1 npx playwright test tests/e2e/pictures-3d.spec.ts
 * and look at test-results/pictures-3d before committing tests/fixtures/picture-3d.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const STORE = 'tests/fixtures/picture-3d.json';
const OUT = 'test-results/pictures-3d';
const [COLS, ROWS] = [96, 64];
/** a part counts as changed from here, of 255 */
const CELL = 12;
/** share of the building that may differ */
const MAY = 0.005;
const cells = (g: string) => [...Buffer.from(g, 'base64')];
const apart = (a: string, b: string) => {
  const [x, y] = [cells(a), cells(b)];
  const built = x.filter((v, i) => v > 0 || y[i]! > 0).length;
  return x.length !== y.length ? 1 : x.filter((v, i) => Math.abs(v - y[i]!) > CELL).length / Math.max(1, built);
};

/** the usual view and the front, each as a grid and a picture */
async function shots(page: Page): Promise<{ grid: string; png: string }[]> {
  await page.click('#btn-render');
  await expect(page.locator('#render-modal')).toBeVisible();
  await page.selectOption('#shot-size', 'custom');
  await page.fill('#shot-w', '480');
  await page.fill('#shot-h', '320');
  await page.selectOption('#shot-style', 'presentation');
  await page.selectOption('#shot-detail', 'medium');
  await page.selectOption('#shot-samples', '8');
  await page.check('#shot-front');
  await page.check('#shot-clear');
  await page.click('#shot-run');
  await expect(page.locator('.shot')).toHaveCount(2, { timeout: 200_000 });
  return page.locator('.shot img').evaluateAll(
    async (all, [cols, rows]) => {
      const out: { grid: string; png: string }[] = [];
      for (const i of all as HTMLImageElement[]) {
        await i.decode();
        const c = document.createElement('canvas');
        [c.width, c.height] = [i.naturalWidth, i.naturalHeight];
        const g = c.getContext('2d')!;
        g.drawImage(i, 0, 0);
        const px = g.getImageData(0, 0, c.width, c.height).data;
        const sum = new Float64Array(cols! * rows!);
        const n = new Float64Array(cols! * rows!);
        for (let y = 0; y < c.height; y++)
          for (let x = 0; x < c.width; x++) {
            const cell = Math.floor((y * rows!) / c.height) * cols! + Math.floor((x * cols!) / c.width);
            const k = (y * c.width + x) * 4;
            sum[cell]! += (((px[k]! + px[k + 1]! + px[k + 2]!) / 3) * px[k + 3]!) / 255;
            n[cell]!++;
          }
        out.push({ grid: btoa(String.fromCharCode(...sum.map((s, j) => Math.round(s / n[j]!)))), png: c.toDataURL('image/png').split(',')[1]! });
      }
      return out;
    },
    [COLS, ROWS] as const,
  );
}
const open = (page: Page, without: string | null) =>
  page.evaluate((type) => {
    const ed = (window as any).__contain3r.editor;
    const d = structuredClone(ed.store.doc);
    if (type) for (const [id, e] of Object.entries<any>(d.entities)) if (e.kind === 'opening' && e.type === type) delete d.entities[id];
    return ed.openNewDesign(d, 'Opened');
  }, without);

test('the home in 3D looks as it did, and a home without its windows does not', async ({ page }) => {
  test.setTimeout(480_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-file-menu');
  await page.click('#menu-samples');
  await page.click('#sample-townhouse');
  await expect(page.locator('#samples-modal')).toHaveCount(0);
  const now = await shots(page);
  mkdirSync(OUT, { recursive: true });
  now.forEach((x, i) => writeFileSync(`${OUT}/view-${i + 1}.png`, Buffer.from(x.png, 'base64')));
  for (const x of now) expect(new Set(cells(x.grid)).size, 'something is drawn').toBeGreaterThan(20);
  if (process.env.UPDATE_PICTURES) writeFileSync(STORE, JSON.stringify(Object.fromEntries(now.map((x, i) => [`townhouse ${i + 1}`, x.grid])), null, 1) + '\n');
  const was = JSON.parse(readFileSync(STORE, 'utf8')) as Record<string, string>;
  now.forEach((x, i) => expect.soft(apart(x.grid, was[`townhouse ${i + 1}`]!), `view ${i + 1} (${OUT}/view-${i + 1}.png)`).toBeLessThan(MAY));
  console.log(`the same home: ${now.map((x, i) => apart(x.grid, was[`townhouse ${i + 1}`]!).toFixed(4)).join(', ')}`);
  await page.keyboard.press('Escape');
  await expect(page.locator('#render-modal')).toHaveCount(0);
  await open(page, 'window');
  const bare = await shots(page);
  bare.forEach((x, i) => writeFileSync(`${OUT}/bare-${i + 1}.png`, Buffer.from(x.png, 'base64')));
  const far = bare.map((x, i) => apart(x.grid, was[`townhouse ${i + 1}`]!));
  console.log(`without windows: ${far.map((f) => f.toFixed(4)).join(', ')}`);
  expect(Math.max(...far)).toBeGreaterThan(MAY * 2);
});
