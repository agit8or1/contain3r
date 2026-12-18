/**
 * File → Sample designs: every sample opens as a new project, and the demonstration home can be
 * walked into from its front door in the 3D view. Offline: any request leaving the machine fails.
 */
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';

test.beforeEach(async ({ page }) => {
  const external: string[] = [];
  const errors: string[] = [];
  (page as any)._external = external;
  (page as any)._errors = errors;
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (/^(http:\/\/127\.0\.0\.1|file:|data:|blob:)/.test(u)) return r.continue();
    external.push(u);
    return r.abort();
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
});
test.afterEach(async ({ page }) => {
  expect((page as any)._external, 'no requests may leave the machine').toEqual([]);
  expect((page as any)._errors, 'no page errors').toEqual([]);
});

const doc = (page: Page) =>
  page.evaluate(() => JSON.parse(JSON.stringify((window as any).__contain3r.editor.store.doc)));

async function openSample(page: Page, id: string) {
  await page.click('#btn-file-menu');
  await page.click('#menu-samples');
  await expect(page.locator('#samples-modal')).toBeVisible();
  await page.click(`#sample-${id}`);
  await expect(page.locator('#samples-modal')).toHaveCount(0);
}

test('every sample design opens from the File menu as its own new project', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await expect(page.locator('#samples-modal')).toHaveCount(0);
  await page.click('#btn-file-menu');
  await page.click('#menu-samples');
  const buttons = await page
    .locator('#samples-modal button[id^="sample-"]')
    .evaluateAll((bs) => bs.map((b) => b.id.slice('sample-'.length)));
  expect(buttons.length).toBeGreaterThanOrEqual(25);
  await page.keyboard.press('Escape');
  const seen = new Set<string>();
  for (const id of buttons) {
    await openSample(page, id);
    const d = await doc(page);
    expect(Object.values(d.entities).some((e: any) => e.kind === 'container')).toBe(true);
    expect(seen.has(d.id), 'each sample opens as a new project').toBe(false);
    seen.add(d.id);
  }
  // they are all kept as projects in this browser
  await page.click('#btn-file-menu');
  await page.click('#menu-projects');
  await expect(page.locator('.projects-table tbody tr')).toHaveCount(buttons.length + 1);
});

test('demonstration home: walk from the front door into the kitchen, then up the stairs', async ({ page }) => {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await openSample(page, 'demonstration-home');
  expect((await doc(page)).name).toBe('Demonstration home');
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  await page.click('#btn-walk');
  const pos = () => page.evaluate(() => ({ ...(window as any).__contain3r3d.walker }));
  let p = await pos();
  // starts outside the front door (a's N face, x = 600), on the ground, facing it
  expect(p.feet).toBe(0);
  expect(p.z).toBeLessThan(-1219 - 500);
  expect(Math.abs(p.x - 600)).toBeLessThan(1);
  const walkFor = (seconds: number, yaw?: number) =>
    page.evaluate(
      ([secs, y]) => {
        const vp = (window as any).__contain3r3d;
        if (y !== null) {
          vp.yaw = y;
          vp.look(0, 0);
        }
        let t = performance.now();
        vp.walkLast = t;
        vp.walkKeys.add('w');
        for (let i = 0; i < secs! * 60; i++) vp.physicsFrame((t += 1000 / 60));
        vp.walkKeys.delete('w');
        for (let i = 0; i < 60; i++) vp.physicsFrame((t += 1000 / 60));
        vp.walkLast = 0;
        vp.renderNow();
      },
      [seconds, yaw ?? null] as const,
    );
  await walkFor(3);
  p = await pos();
  expect(p.z, 'the closed front door stops the walker').toBeLessThan(-1219);
  await page.keyboard.press('e');
  await walkFor(1.2);
  p = await pos();
  expect(p.z, JSON.stringify(p)).toBeGreaterThan(-1000);
  expect(p.feet).toBe(148);
  // the dining table stands south of the door and the open leaf beside it: step to the aisle
  // between the table and the kitchen, then
  // walk south into the living box b (joined, no wall between)
  await page.evaluate(() => {
    const vp = (window as any).__contain3r3d;
    vp.setNav('walk', 0, { x: 300, y: 0 });
  });
  await walkFor(1.5, Math.PI);
  p = await pos();
  expect(p.z, JSON.stringify(p)).toBeGreaterThan(1300);
  // to the foot of the stair (x 0, rising west) and up it to the upper floor
  await page.evaluate(() => {
    const vp = (window as any).__contain3r3d;
    vp.setNav('walk', 0, { x: 900, y: 3090 });
    vp.renderNow();
  });
  await walkFor(5, Math.PI / 2);
  p = await pos();
  expect(p.feet, JSON.stringify(p)).toBe(2896 + 148);
});

test('samples are offered on an empty plan and from the Samples button', async ({ page }) => {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  // a fresh browser starts with an empty design: the start card offers samples
  await expect(page.locator('#start-card')).toBeVisible();
  await page.click('#start-sample-garden-studio');
  await expect.poll(async () => (await doc(page)).name).toMatch(/^Garden studio/);
  await expect(page.locator('#start-card')).toHaveCount(0);
  // the top-bar button opens the full list
  await page.click('#btn-samples');
  await expect(page.locator('#samples-modal')).toBeVisible();
  // filter by storeys: one storey and two-or-more split the list between them
  const count = () => page.locator('#samples-modal button[id^="sample-"]').count();
  const all = await count();
  await page.click('#samples-filter-one');
  const one = await count();
  await expect(page.locator('#samples-modal .sample-facts').first()).toHaveText(/^One storey/);
  await page.click('#samples-filter-multi');
  const multi = await count();
  await expect(page.locator('#samples-modal .sample-facts').first()).toHaveText(/^\d storeys/);
  expect(multi).toBeGreaterThanOrEqual(8);
  expect(one + multi).toBe(all);
  await page.click('#samples-filter-all');
  expect(await count()).toBe(all);
  await page.keyboard.press('Escape');
  // a new empty design shows the card again; closing it hides it for that design
  await page.click('#btn-file-menu');
  await page.click('#menu-new');
  await expect(page.locator('#start-card')).toBeVisible();
  await page.click('#start-all-samples');
  await expect(page.locator('#samples-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.click('#start-card-close');
  await expect(page.locator('#start-card')).toHaveCount(0);
});
