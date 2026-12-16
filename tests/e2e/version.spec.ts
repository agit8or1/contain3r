/**
 * Version and build tracking in the browser: the status-bar version, the About dialog
 * (versions, changelog, development status, limitations), detection of a newer deployment,
 * and a reload that never discards unsaved work. version.json is served by a route here,
 * the same shape scripts/deploy.mjs writes. Offline.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const URL = '/apps/web/dist/index.html';
const ROOT = resolve(__dirname, '../..');
const release = JSON.parse(readFileSync(resolve(ROOT, 'release.json'), 'utf8'));
const loadedApp = JSON.parse(readFileSync(resolve(ROOT, 'apps/web/dist/build-info.json'), 'utf8')).app as string;

function deployment(build: number, app: string, history: unknown[] = []) {
  return {
    name: 'Contain3r',
    version: release.version,
    channel: 'development',
    phase: release.phase,
    build,
    commit: 'abc1234',
    dirty: false,
    deployedAt: '2026-12-13T12:00:00.000Z',
    app,
    styles: 'app.X.css',
    frontend: release.version,
    history,
  };
}

let served: unknown = null;
test.beforeEach(async ({ page }) => {
  served = null;
  const external: string[] = [];
  const errors: string[] = [];
  (page as any)._external = external;
  (page as any)._errors = errors;
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (/\/version\.json/.test(u))
      return served ? r.fulfill({ json: served, headers: { 'cache-control': 'no-store' } }) : r.fulfill({ json: {} });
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

async function open(page: Page, url = URL) {
  await page.goto(url);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
}
const addContainer = (page: Page) =>
  page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    const L = ed.store.activeLevelId;
    ed.store.execute({
      label: 'add',
      recipe: (d: any) => {
        const id = 'upd' + Object.keys(d.entities).length;
        d.entities[id] = {
          id,
          levelId: L,
          kind: 'container',
          spec: '40hc',
          cx: 0,
          cy: 30000 + Object.keys(d.entities).length * 3000,
          rot: 0,
        };
      },
    });
  });
const count = (page: Page) =>
  page.evaluate(() => Object.keys((window as any).__contain3r.editor.store.doc.entities).length);

test('without a deployment (static copy without version.json) the status bar shows a local build', async ({ page }) => {
  await open(page);
  await expect(page.locator('#app-version')).toHaveText(`Contain3r v${release.version} | local build`);
});

test('a deployed build shows version, build number and commit; About lists versions, changes, status and limitations', async ({
  page,
}) => {
  served = deployment(127, loadedApp, [
    {
      build: 126,
      version: release.version,
      commit: 'def5678',
      dirty: false,
      deployedAt: '2026-12-12T10:00:00.000Z',
      app: 'app.OLD.js',
    },
  ]);
  await open(page);
  await expect(page.locator('#app-version')).toHaveText(`Contain3r v${release.version} | Build 127 | abc1234`);
  await expect(page.locator('#update-banner')).toHaveCount(0);
  await page.locator('#app-version').click();
  await expect(page.locator('#about-build')).toContainText('127 · commit abc1234');
  await expect(page.locator('#about-backend')).toContainText('Not connected');
  await page.locator('#about-tab-changes').click();
  await expect(page.locator('#about-changelog h3').first()).toBeVisible();
  // the status page shows exactly what scripts/project-info.mjs computes from the registry
  const { computeStatus } = await import('../../scripts/project-info.mjs' as string);
  const st = computeStatus(JSON.parse(readFileSync(resolve(ROOT, 'docs/status/acceptance.json'), 'utf8')), {
    root: ROOT,
  });
  await page.locator('#about-tab-status').click();
  await expect(page.locator('#status-overall')).toHaveText(`${st.overall.percent}%`);
  await expect(page.locator('.status-table tr.area-row')).toHaveCount(st.areas.length);
  await expect(page.locator('#status-tested')).toHaveText(`${st.overall.testedPercent}%`);
  await expect(page.locator('#status-release')).toHaveText(`${st.release.percent}%`);
  await page.locator('#status-backend').click();
  await expect(page.locator('.criteria li').first()).toBeVisible();
  await page.locator('#about-tab-limitations').click();
  await expect(page.locator('#about-limitations li').first()).toBeVisible();
  await page.locator('#about-tab-updates').click();
  await expect(page.locator('#about-updates')).toContainText('latest deployed build (127)');
  await expect(page.locator('#about-updates table')).toContainText('def5678');
});

test('a newer deployment is offered; "Save and reload" saves the unsaved change first and reloads into the new build', async ({
  page,
}) => {
  served = deployment(127, loadedApp);
  await open(page);
  await expect(page.locator('#app-version')).toContainText('Build 127');
  served = deployment(128, 'app.NEWER.js', [
    {
      build: 127,
      version: release.version,
      commit: 'abc1234',
      dirty: false,
      deployedAt: '2026-12-13T12:00:00.000Z',
      app: loadedApp,
    },
  ]);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('#update-banner')).toContainText('build 128 is available');
  await expect(page.locator('#app-version .update-dot')).toHaveCount(1);
  const before = await count(page);
  await addContainer(page); // not yet saved (autosave is debounced)
  await Promise.all([page.waitForURL(/[?&]build=128/), page.locator('#update-reload').click()]);
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  expect(await count(page)).toBe(before + 1);
  // the reloaded page runs the script that build 127 shipped, so it names itself from the history
  await expect(page.locator('#app-version')).toContainText('Build 127');
});

test('if the design cannot be saved, the page is not reloaded and the design stays open', async ({ page }) => {
  served = deployment(127, loadedApp);
  await open(page);
  served = deployment(128, 'app.NEWER.js');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('#update-banner')).toBeVisible();
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    (window as any).__marker = 'same page';
    ed.repo.save = () => Promise.reject(new Error('disk full'));
  });
  await addContainer(page);
  const n = await count(page);
  await page.locator('#update-reload').click();
  await expect(page.getByRole('dialog')).toContainText('Update postponed');
  expect(await page.evaluate(() => (window as any).__marker)).toBe('same page');
  expect(await count(page)).toBe(n);
});

test('status and changelog are not in the editor bundle; opened from disk, About still loads them', async ({ page }) => {
  const info = JSON.parse(readFileSync(resolve(ROOT, 'apps/web/dist/build-info.json'), 'utf8'));
  const bundle = readFileSync(resolve(ROOT, 'apps/web/dist', info.app), 'utf8');
  expect(bundle).not.toContain('"changelog"');
  expect(bundle).toContain(info.projectInfo);
  await page.goto('file://' + resolve(ROOT, 'apps/web/dist/index.html'));
  await page.waitForFunction(() => (window as any).__contain3r?.plan); // eslint-disable-line @typescript-eslint/no-explicit-any
  expect(await page.evaluate(() => typeof (window as any).__contain3rProjectInfo)).toBe('undefined'); // eslint-disable-line @typescript-eslint/no-explicit-any
  await page.locator('#app-version').click();
  await expect(page.locator('#about-build')).toBeVisible();
  await page.locator('#about-tab-changes').click();
  await expect(page.locator('#about-changelog h3').first()).toBeVisible();
  await page.locator('#about-tab-status').click();
  await expect(page.locator('#status-overall')).toHaveText(/\d+%/);
});
