/**
 * Server features in the browser against a real API and a fresh PostgreSQL database: first
 * administrator setup, uploading browser projects, saving revisions, history and restore,
 * supplier management with write-only encrypted credentials, catalog lookup ("Nothing found",
 * never invented), and the administrator's health and backup view. Skipped when the
 * development database server is not running. All data typed here is SYNTHETIC test input.
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';

/* eslint-disable @typescript-eslint/no-explicit-any */
const ROOT = resolve(__dirname, '../..');
const PW_FILE = join(homedir(), 'contain3r-data/secrets/db-app.pw');
const HAVE_DB = existsSync(PW_FILE);
const PORT = 8790;
let api: ChildProcess | null = null;
let home = '';
let dbName = '';
const password = () => readFileSync(PW_FILE, 'utf8').trim();
const pool = () => new pg.Pool({ host: '127.0.0.1', port: 5432, user: 'contain3r_app', password: password(), database: 'contain3r_test', max: 1 });

test.describe.configure({ mode: 'serial' });
test.skip(!HAVE_DB, 'PostgreSQL development server not configured');

test.beforeAll(async () => {
  test.setTimeout(120_000);
  execFileSync(process.execPath, [join(ROOT, 'scripts/build-api.mjs')], { cwd: ROOT, stdio: 'ignore' });
  dbName = `c3e2e_${Date.now().toString(36)}`;
  const p = pool();
  await p.query(`CREATE DATABASE ${dbName}`);
  await p.end();
  home = mkdtempSync(join(tmpdir(), 'c3e2e-'));
  writeFileSync(join(home, 'api.json'), JSON.stringify({ port: PORT, db: { database: dbName, passwordFile: PW_FILE } }));
  api = spawn(process.execPath, [join(ROOT, 'apps/api/dist/server.mjs'), 'serve'], { env: { ...process.env, CONTAIN3R_HOME: home }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    const ok = await fetch(`http://127.0.0.1:${PORT}/api/health`).then((r) => r.ok).catch(() => false);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('API did not start');
});
test.afterAll(async () => {
  api?.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 500));
  if (dbName) {
    const p = pool();
    await p.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await p.end();
  }
  if (home) rmSync(home, { recursive: true, force: true });
});

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  await page.route('**/version.json*', async (r) => {
    const res = await r.fetch();
    const j = await res.json();
    await r.fulfill({ json: { ...j, backend: { url: '/api/' } } });
  });
  await page.route('**/*', (r) => (/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.request().url()) ? r.fallback() : r.abort()));
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors, 'no page errors').toEqual([]));

async function openServer(page: Page) {
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await page.click('#btn-file-menu');
  await page.click('#menu-server');
  await expect(page.locator('#server-modal')).toBeVisible();
}

const ADMIN = { email: 'admin@example.test', password: 'synthetic admin passphrase' };

test('first start: the administrator is created with the setup token and signed in', async ({ page }) => {
  await openServer(page);
  await expect(page.locator('#server-signin')).toContainText('setup token');
  await page.fill('#srv-token', readFileSync(join(home, 'secrets/setup-token'), 'utf8').trim());
  await page.fill('#srv-name', 'Test Admin');
  await page.fill('#srv-email', ADMIN.email);
  await page.fill('#srv-password', ADMIN.password);
  await page.click('#srv-submit');
  await expect(page.locator('#server-account')).toContainText('Test Admin');
  await expect(page.locator('#server-tab-status')).toBeVisible();
  // the About dialog now reports the backend and schema
  await page.keyboard.press('Escape');
  await page.click('#app-version');
  await expect(page.locator('#about-backend')).toContainText('(ok)');
  await expect(page.locator('#about-schema')).toContainText('migration 2');
});

async function signIn(page: Page) {
  await openServer(page);
  await expect(page.locator('#server-signin, #server-account')).toBeVisible();
  if (await page.locator('#server-signin').isVisible()) {
    await page.fill('#srv-email', ADMIN.email);
    await page.fill('#srv-password', ADMIN.password);
    await page.click('#srv-submit');
  }
  await expect(page.locator('#server-account')).toBeVisible();
}

test('browser projects upload once; saves create revisions; restore brings an old version back without deleting anything', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({ label: 'rename', recipe: (d: any) => void (d.name = 'Synthetic Server House') });
  });
  await page.click('#server-tab-projects');
  await page.click('#server-upload-all');
  await expect(page.locator('#server-msg')).toContainText('uploaded');
  await page.click('#server-upload-all');
  await expect(page.locator('#server-msg')).toContainText('already on the server');
  await expect(page.locator('#server-list')).toContainText('Synthetic Server House');
  // change the design and save a revision
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    const L = ed.store.activeLevelId;
    ed.store.execute({ label: 'add', recipe: (d: any) => void (d.entities.SRV = { id: 'SRV', levelId: L, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 }) });
  });
  await page.click('#server-save');
  await expect(page.locator('#server-msg')).toContainText('revision 2');
  await page.click('#server-save');
  await expect(page.locator('#server-msg')).toContainText('already has this version');
  // history and restore of revision 1 (without the container)
  await page.locator('#server-list tr', { hasText: 'Synthetic Server House' }).getByRole('button', { name: 'History' }).click();
  await expect(page.locator('#server-history tr')).toHaveCount(2);
  await page.locator('#server-history tr', { hasText: 'browser-import' }).getByRole('button', { name: 'Restore' }).click();
  await expect(page.locator('#server-msg')).toContainText('Opened');
  expect(await page.evaluate(() => !!(window as any).__contain3r.editor.store.doc.entities.SRV)).toBe(false);
  await expect(page.locator('#server-list tr', { hasText: 'Synthetic Server House' })).toContainText('3');
});

test('suppliers: add, connect an integration with a write-only credential, see status; catalog never invents', async ({ page }) => {
  const bodies: string[] = [];
  page.on('response', async (r) => {
    if (r.url().includes('/api/')) bodies.push(await r.text().catch(() => ''));
  });
  await signIn(page);
  await page.click('#server-tab-suppliers');
  await page.getByLabel('Supplier name').fill('Synthetic Lumber (test)');
  await page.click('#supplier-add button[type=submit]');
  await page.locator('#supplier-table tr', { hasText: 'Synthetic Lumber' }).click();
  await page.locator('#supplier-detail select').selectOption('partner-api');
  await page.click('#integration-add');
  const integ = page.locator('.integration[data-adapter=partner-api]');
  await expect(integ).toContainText('disabled');
  await integ.getByLabel('Terms version').fill('Synthetic API terms v1');
  await integ.getByLabel('own-purchasing').check();
  await integ.locator('input[type=password]').first().fill('synthetic-SECRET-key');
  await integ.getByRole('button', { name: 'Save settings' }).click();
  await expect(integ).toContainText('(set)');
  await integ.getByRole('button', { name: 'Enable' }).click();
  await expect(integ).toContainText('enabled');
  await integ.getByRole('button', { name: 'Sync now' }).click();
  await expect(page.locator('#supplier-table tr', { hasText: 'Synthetic Lumber' })).toContainText('1 enabled');
  expect(bodies.join('\n')).not.toContain('synthetic-SECRET-key');
  await page.click('#server-tab-catalog');
  await page.fill('#catalog-term', 'nonexistent widget');
  await page.click('#catalog-search');
  await expect(page.locator('#catalog-results')).toContainText('not invented');
});

test('a door entered from its data sheet goes into the shared catalog; another opening chooses it from the catalog by fit', async ({ page }) => {
  await signIn(page);
  await page.keyboard.press('Escape');
  const units = await page.evaluate(() => (window as any).__contain3r.editor.store.doc.units);
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    const L = ed.store.activeLevelId;
    ed.store.execute({
      label: 'add',
      recipe: (d: any) => {
        d.entities.CC = { id: 'CC', levelId: L, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
        d.entities.D1 = { id: 'D1', levelId: L, kind: 'opening', type: 'slidingDoor', hostId: 'CC', side: 'S', offsetMm: 3000, widthMm: 1828.8, heightMm: 2032, sillMm: 0 };
        d.entities.D2 = { id: 'D2', levelId: L, kind: 'opening', type: 'slidingDoor', hostId: 'CC', side: 'S', offsetMm: 8000, widthMm: 1828.8, heightMm: 2032, sillMm: 0 };
      },
    });
    ed.store.setSelection(['D1']);
  });
  await page.click('#rtab-props');
  await page.click('#prod-enter');
  await page.selectOption('#prod-category', 'doors/sliding-patio');
  await page.fill('#prod-manufacturer', 'Synthetic Doors Co (test)');
  await page.fill('#prod-model', 'SD-7280-E2E');
  await page.fill('#prod-name', 'Synthetic slider');
  await page.fill('#prod-source', 'Synthetic data sheet, p. 2');
  await page.fill('#prod-w', units === 'metric' ? '1828.8' : '72');
  await page.fill('#prod-h', units === 'metric' ? '2032' : '80');
  await expect(page.locator('#prod-share')).toBeChecked();
  await page.click('#prod-save');
  await expect(page.locator('#prod-shared')).toContainText('Added to the shared catalog');
  const first = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.selections)[0] as any);
  expect(first.product.productId).toMatch(/^prd/);
  // the second opening chooses the same record from the catalog, listed as fitting
  await page.evaluate(() => (window as any).__contain3r.editor.store.setSelection(['D2']));
  await page.click('#prod-catalog');
  const row = page.locator('#catalog-picker .catalog-row', { hasText: 'SD-7280-E2E' });
  await expect(row).toContainText('fits');
  await row.getByRole('button', { name: 'Choose' }).click();
  await expect(page.locator('#prod-selected')).toContainText('SD-7280-E2E');
  await expect(page.locator('#prod-fit')).toContainText('Fits the opening');
  const sels = await page.evaluate(() => Object.values((window as any).__contain3r.editor.store.doc.selections) as any[]);
  expect(sels).toHaveLength(2);
  expect(new Set(sels.map((x) => x.product.productId)).size).toBe(1);
  expect(sels.find((x) => x.entityId === 'D2').product).toMatchObject({ level: 'user', roughOpening: { widthMm: 1828.8, heightMm: 2032 } });
  // and it is findable in the Catalog tab by rough-opening width in inches
  await page.click('#btn-file-menu');
  await page.click('#menu-server');
  await page.click('#server-tab-catalog');
  await page.selectOption('#catalog-category', 'doors/sliding-patio');
  await page.selectOption('#catalog-spec', 'rough-opening-width');
  await page.fill('#catalog-min', '71');
  await page.fill('#catalog-max', '73');
  await page.getByLabel('Unit').selectOption('in');
  await page.click('#catalog-search');
  await expect(page.locator('#catalog-results')).toContainText('SD-7280-E2E');
  await expect(page.locator('#catalog-results')).toContainText('rough-opening-width: 72 in');
});

test('administrator status: resources, warnings and a restore-tested backup', async ({ page }) => {
  await signIn(page);
  await page.click('#server-tab-status');
  await expect(page.locator('#server-status')).toContainText('CPUs');
  await page.click('#backup-now');
  await expect(async () => {
    await page.getByRole('button', { name: 'Refresh' }).click();
    await expect(page.locator('#backup-list')).toContainText('passed', { timeout: 2000 });
  }).toPass({ timeout: 30_000 });
});
