/**
 * File → Sample designs: every sample opens as a new project, and the demonstration home can be
 * walked into from its front door in the 3D view. Offline: any request leaving the machine fails.
 */
import { expect, test, type Page } from '@playwright/test';
import { selectTool } from '../support/toolbar';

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
  await expect(page.locator('#samples-sort')).toBeVisible(); // the list loads on demand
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
  await expect(page.locator('#samples-sort')).toBeVisible(); // the list loads on demand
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

test('design wizard: from the start card, three bedrooms and two baths open as a new furnished project', async ({ page }) => {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  const scripts: string[] = [];
  page.on('request', (r) => r.url().includes('/wizard.') && scripts.push(r.url()));
  const before = (await doc(page)).id;
  await page.click('#start-wizard');
  await expect(page.locator('#wizard-modal')).toBeVisible();
  await expect(page.locator('#wizard-bedrooms')).toBeVisible();
  expect(scripts.length, 'the wizard loads on demand').toBe(1);
  await page.fill('#wizard-name', 'Wizard test home');
  await page.selectOption('#wizard-bedrooms', '3');
  await page.selectOption('#wizard-bathrooms', '2');
  await page.check('#wizard-study');
  await page.selectOption('#wizard-style', 'natural');
  // 3 bedrooms + 2 baths + study + laundry: 7 end rooms in 4 boxes, plus the front box
  await expect(page.locator('#wizard-plan')).toContainText('5 containers (one storey)');
  await expect(page.locator('#wizard-plan')).toContainText('1,600 sf');
  // choose how many containers: a number too small for the rooms is said, not changed silently
  await page.selectOption('#wizard-containers', '6');
  await expect(page.locator('#wizard-plan')).toContainText('6 containers (one storey)');
  await expect(page.locator('#wizard-plan')).toContainText('Family room');
  await page.selectOption('#wizard-bedrooms', '7');
  await expect(page.locator('#wizard-containers-misfit')).toContainText('6 containers cannot be used');
  await expect(page.locator('#btn-wizard-create')).toBeDisabled();
  await page.click('#btn-wizard-use-count');
  await expect(page.locator('#wizard-plan')).toContainText('7 containers (one storey)');
  await page.selectOption('#wizard-bedrooms', '3');
  await page.selectOption('#wizard-containers', '');
  await expect(page.locator('#wizard-plan')).toContainText('5 containers (one storey)');
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0);
  const d = await doc(page);
  expect(d.id).not.toBe(before);
  expect(d.name).toBe('Wizard test home');
  const es = Object.values(d.entities) as any[];
  expect(es.filter((e) => e.kind === 'container').length).toBe(5);
  expect(es.filter((e) => e.kind === 'furniture' && /^bed/.test(e.type)).length).toBe(3);
  expect(es.filter((e) => e.kind === 'furniture' && e.type === 'toilet').length).toBe(2);
  expect(es.some((e) => e.kind === 'furniture' && e.type === 'desk')).toBe(true);
  expect(es.find((e) => e.kind === 'container').finishes.exterior.id).toBe('timber-cladding');
  // kept as a project in this browser
  await page.click('#btn-file-menu');
  await page.click('#menu-projects');
  await expect(page.locator('.projects-table')).toContainText('Wizard test home');
});

test('design wizard: design types, from a tiny home to a home with a workshop', async ({ page }) => {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await page.selectOption('#wizard-type', 'tiny');
  await expect(page.locator('#wizard-layouts')).toBeHidden();
  await expect(page.locator('#wizard-bedrooms')).toBeHidden();
  await expect(page.locator('#wizard-plan')).toContainText('1 container (one storey)');
  await page.selectOption('#wizard-type', 'duplex');
  await expect(page.locator('#wizard-plan')).toContainText('6 containers');
  await page.selectOption('#wizard-type', 'workshop');
  await expect(page.locator('#wizard-plan')).toContainText('4 containers');
  await expect(page.locator('#wizard-plan')).toContainText('Workshop');
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0);
  const es = Object.values((await doc(page)).entities) as any[];
  expect(es.filter((e) => e.kind === 'container').length).toBe(4);
  expect(es.some((e) => e.type === 'doubleDoor')).toBe(true);
  // one floor: no floor buttons
  await expect(page.locator('#floor-buttons')).toHaveCount(0);
});

test('design wizard: a pinwheel with chosen kinds of rooms, and a layout too small for the rooms', async ({ page }) => {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await page.check('#wizard-layouts input[value="pinwheel"]', { force: true });
  await page.selectOption('#wizard-bedrooms', '2');
  await page.selectOption('#wizard-bathrooms', '2');
  await page.selectOption('#wizard-bedroom-2', 'twoTwins');
  await page.selectOption('#wizard-bathroom-1', 'spa');
  await page.selectOption('#wizard-bathroom-2', 'half');
  await expect(page.locator('#wizard-plan')).toContainText('Bedroom (two twins)');
  await expect(page.locator('#wizard-plan')).toContainText('Spa bathroom');
  // four halls, the great room and two containers of rooms (the spa leaves no place for the laundry in one)
  await expect(page.locator('#wizard-sketch svg rect.box')).toHaveCount(7);
  // rooms that do not fit an L on one storey: said, with a way out
  await page.check('#wizard-layouts input[value="l"]', { force: true });
  await page.selectOption('#wizard-bedrooms', '8');
  await expect(page.locator('#wizard-layout-misfit')).toBeVisible();
  await expect(page.locator('#btn-wizard-create')).toBeDisabled();
  await page.selectOption('#wizard-bedrooms', '2');
  await page.check('#wizard-layouts input[value="pinwheel"]', { force: true });
  await page.click('#btn-wizard-create');
  await expect(page.locator('#wizard-modal')).toHaveCount(0, { timeout: 20_000 });
  const es = Object.values((await doc(page)).entities) as any[];
  expect(new Set(es.filter((e) => e.kind === 'container').map((e) => e.rot))).toEqual(new Set([0, 90, 180, 270]));
  expect(es.filter((e) => e.type === 'bedTwin').length).toBe(2);
  expect(es.filter((e) => e.type === 'shower').length).toBe(1);
  expect(es.filter((e) => e.type === 'toilet').length).toBe(2);
});

test('design wizard: two storeys of 20′ standard containers, from the top bar, with landscaping', async ({ page }) => {
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-wizard');
  await expect(page.locator('#wizard-storeys')).toBeVisible();
  await page.selectOption('#wizard-storeys', '2');
  await page.selectOption('#wizard-length', '20');
  await page.uncheck('#wizard-highCube');
  await page.check('#wizard-landscaping');
  await page.selectOption('#wizard-bedrooms', '4');
  await expect(page.locator('#wizard-plan')).toContainText('(2 storeys)');
  await page.click('#btn-wizard-create');
  // furnishing and checking the largest homes takes seconds, more on a busy computer
  await expect(page.locator('#wizard-modal')).toHaveCount(0, { timeout: 20_000 });
  const d = await doc(page);
  const es = Object.values(d.entities) as any[];
  expect(d.levels.length).toBe(2);
  // a button for each floor on the plan, the upper one on top
  const floors = page.locator('#floor-buttons button');
  await expect(floors).toHaveText(['Upper', 'Ground']);
  await expect(floors.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await floors.nth(0).click();
  await expect(floors.nth(0)).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.activeLevelId)).toBe(d.levels[1].id);
  expect(es.filter((e) => e.kind === 'container').every((e) => e.spec === '20std')).toBe(true);
  expect(es.filter((e) => e.kind === 'outdoor' && e.type === 'stairsInterior').length).toBe(1);
  expect(es.some((e) => e.kind === 'outdoor' && e.type === 'walkway')).toBe(true);
  expect(es.filter((e) => e.kind === 'furniture' && /^bed/.test(e.type) && e.levelId === d.levels[1].id).length).toBe(4);
});

test('the File menu fits in a short window: it scrolls instead of running off the screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 520 });
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-file-menu');
  const box = await page.locator('.menu-list').boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(520);
  await page.locator('#menu-about').scrollIntoViewIfNeeded();
  await expect(page.locator('#menu-about')).toBeInViewport();
  await expect(page.locator('#menu-classic')).toHaveCount(0); // the classic studio is not offered here
  await expect(page.locator('#menu-wizard')).toBeVisible();
});

test('3D Floors menu: "Ground and below" hides the upper floor and lifts the ground roof, so ground furniture can be picked and items land on the floor pointed at', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await openSample(page, 'townhouse');
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  const lv = await page.evaluate(() => (window as any).__contain3r.editor.store.doc.levels.map((l: any) => l.id));
  // the upper floor active, as after working upstairs
  await page.evaluate((id) => (window as any).__contain3r.editor.store.setActiveLevel(id), lv[1]);
  await page.evaluate(() => {
    const vp = (window as any).__contain3r3d;
    vp.camera.position.set(0.5, 22, 6);
    vp.controls.target.set(0, 0, 0);
    vp.controls.update();
    vp.renderNow();
  });
  const sofa = await page.evaluate(() => (Object.values((window as any).__contain3r.editor.store.doc.entities) as any[]).find((e) => e.type === 'sofa').id as string);
  const pickAt = (id: string) =>
    page.evaluate((id) => {
      const ia = (window as any).__contain3r3di;
      const vp = (window as any).__contain3r3d;
      const p = ia.screenOf(id);
      const r = vp.canvas.getBoundingClientRect();
      return vp.pickAt(vp.ray(p.x - r.left, p.y - r.top))?.id ?? null;
    }, id);
  expect(await pickAt(sofa)).not.toBe(sofa); // the upper floor is in the way
  await selectTool(page, '#levels3d', `upToActive:${lv[0]}`);
  expect(await page.evaluate((id) => (window as any).__contain3r3d.design.isLevelVisible(id), lv[1])).toBe(false);
  expect(await pickAt(sofa)).toBe(sofa); // ground roof and ceiling lifted
  // a library item dropped there lands on the ground floor, under the pointer
  const p = await page.evaluate((id) => (window as any).__contain3r3di.screenOf(id), sofa);
  const before = await page.evaluate(() => Object.keys((window as any).__contain3r.editor.store.doc.entities));
  await page.click('#tab-furniture');
  await page.click('#pal-armchair');
  await page.mouse.click(p.x + 40, p.y);
  const d = await doc(page);
  expect(Object.keys(d.entities).length).toBe(before.length + 1);
  const chair = (Object.values(d.entities) as any[]).find((e) => e.type === 'armchair' && !before.includes(e.id));
  expect(chair.levelId).toBe(lv[0]);
  await selectTool(page, '#levels3d', 'all');
  expect(await page.evaluate((id) => (window as any).__contain3r3d.design.isLevelVisible(id), lv[1])).toBe(true);
});

test('in 3D a button hides each upper floor and shows it again, to look into the first floor from above', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  const open = async (sample: string) => {
    await page.click('#btn-file-menu');
    await page.click('#menu-samples');
    await page.click(`#sample-${sample}`);
    await expect(page.locator('#samples-modal')).toHaveCount(0);
  };
  await open('three-storey-terrace');
  await page.click('#view-3d');
  await page.waitForFunction(() => (window as any).__contain3r3d?.stats().objects > 0);
  const before = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.entities));
  const seen = () => page.evaluate(() => (window as any).__contain3r.editor.store.doc.levels.map((l: any) => (window as any).__contain3r3d.design.isLevelVisible(l.id)));
  const button = (n: number) => page.locator(`#floor-switches [data-level="${n}"]`);
  await expect(page.locator('#floor-switches [data-level]')).toHaveText(['Third: shown', 'Upper: shown']);
  // the floor of what is met first, straight down at the toilet of the first floor
  const top = () =>
    page.evaluate(() => {
      const vp = (window as any).__contain3r3d;
      const { levels, entities } = (window as any).__contain3r.editor.store.doc;
      const p = (window as any).__contain3r3di.screenOf((Object.values(entities) as any[]).find((e) => e.type === 'toilet' && e.levelId === levels[0].id).id);
      const r = vp.canvas.getBoundingClientRect();
      const hit = entities[vp.pickAt(vp.ray(p.x - r.left, p.y - r.top))?.id];
      return hit ? `${hit.type ?? hit.kind} ${levels.findIndex((l: any) => l.id === hit.levelId) + 1}` : null;
    });
  await page.click('#btn-from-above');
  // the camera turns there first, slowly on a busy computer
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r3d.cameraMoving), { timeout: 30_000 }).toBe(false);
  await expect.poll(top).toBe('container 3');
  await button(3).click();
  expect(await seen()).toEqual([true, true, false]);
  await expect(button(3)).toHaveAttribute('aria-pressed', 'false');
  await button(2).click();
  expect(await seen()).toEqual([true, false, false]);
  await expect.poll(top).toBe('toilet 1');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/floors-3d.png` });
  await button(2).click();
  expect(await seen()).toEqual([true, true, false]);
  await button(3).click();
  expect(await seen()).toEqual([true, true, true]);
  // from the top, the second floor takes the third along
  await button(2).click();
  expect(await seen()).toEqual([true, false, false]);
  await button(3).click();
  expect(await seen()).toEqual([true, true, true]);
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.entities))).toBe(before);
  // one floor: nothing to switch
  await open('garden-studio');
  await expect(page.locator('#floor-switches')).toHaveCount(0);
});
