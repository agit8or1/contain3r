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
import { strFromU8, unzipSync } from 'fflate';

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
  // the top bar shows a visible "Set up server" button before the first administrator exists
  await page.goto('/apps/web/dist/index.html');
  await page.waitForFunction(() => (window as any).__contain3r?.plan);
  await expect(page.locator('#btn-account')).toHaveAttribute('data-state', 'setup');
  await expect(page.locator('#btn-account')).toContainText('Set up server');
  await page.click('#btn-account');
  await expect(page.locator('#server-modal')).toBeVisible();
  // from the local machine no setup token is asked for
  await expect(page.locator('#server-signin')).toContainText('no accounts exist yet');
  await expect(page.locator('#srv-token')).toHaveCount(0);
  await page.fill('#srv-name', 'Test Admin');
  await page.fill('#srv-email', ADMIN.email);
  await page.fill('#srv-password', ADMIN.password);
  await page.click('#srv-submit');
  await expect(page.locator('#server-account')).toContainText('Test Admin');
  await expect(page.locator('#server-tab-status')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#btn-account')).toHaveAttribute('data-state', 'user');
  await expect(page.locator('#btn-account')).toContainText('Test Admin');
  await page.click('#btn-account');
  // the About dialog now reports the backend and schema
  await page.keyboard.press('Escape');
  await page.click('#app-version');
  await expect(page.locator('#about-backend')).toContainText('(ok)');
  await expect(page.locator('#about-schema')).toContainText('migration 7');
});

// the administrator's session is reused across tests: sign-in is rate limited per address (10 a minute)
let adminCookies: Awaited<ReturnType<ReturnType<Page['context']>['cookies']>> = [];
async function signIn(page: Page) {
  if (adminCookies.length) await page.context().addCookies(adminCookies);
  await openServer(page);
  await expect(page.locator('#server-signin, #server-account')).toBeVisible();
  if (await page.locator('#server-signin').isVisible()) {
    await page.fill('#srv-email', ADMIN.email);
    await page.fill('#srv-password', ADMIN.password);
    await page.click('#srv-submit');
  }
  await expect(page.locator('#server-account')).toBeVisible();
  adminCookies = await page.context().cookies();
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
  // a soil report attached under Building site is stored with the project, and comes back as it was
  await page.keyboard.press('Escape');
  await page.click('#rtab-qty');
  await page.locator('#site-conditions [data-group=ground] summary').click();
  const soil = page.locator('[data-condition=soil]');
  await soil.locator('input').first().fill('Sand');
  await soil.locator('input').first().blur();
  const report = Buffer.from('%PDF-1.4 a synthetic soil report');
  await soil.getByLabel('Soil: attach a file').setInputFiles({ name: 'soil report.pdf', mimeType: 'application/pdf', buffer: report });
  await expect(soil.getByLabel('Soil: file')).toContainText('stored with the project');
  const [file] = await Promise.all([page.waitForEvent('download'), soil.getByRole('button', { name: 'Download soil report.pdf' }).click()]);
  expect(file.suggestedFilename()).toBe('soil report.pdf');
  expect(readFileSync(await file.path())).toEqual(report);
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
  await page.getByLabel('Unit', { exact: true }).selectOption('in');
  await page.click('#catalog-search');
  await expect(page.locator('#catalog-results')).toContainText('SD-7280-E2E');
  await expect(page.locator('#catalog-results')).toContainText('rough-opening-width: 72 in');
});

/** Call the API from the signed-in page (same session cookie and CSRF token as the UI). */
async function call(page: Page, method: string, path: string, body?: unknown): Promise<any> {
  return page.evaluate(
    async ([m, p, b]) => {
      const me = await (await fetch('/api/auth/me')).json();
      const r = await fetch(`/api/${p}`, { method: m as string, headers: { 'content-type': 'application/json', 'x-csrf-token': me.csrf }, body: b === undefined ? undefined : JSON.stringify(b) });
      return r.json();
    },
    [method, path, body] as const,
  );
}

test('pricing: link a product to suppliers, record a quote and an observed price, import a checked price file, read history, compare side by side', async ({ page }) => {
  await signIn(page);
  // two SYNTHETIC products (entered as if from data sheets) and two suppliers
  const product = (model: string, width: number) => ({
    product: {
      category: 'windows/single-hung',
      manufacturer: 'Synthetic Windows Co (test)',
      name: `Synthetic window ${model}`,
      model,
      specs: [{ key: 'rough-opening-width', value: width, unit: 'in', verification: { level: 'user', source: { kind: 'user', ref: 'synthetic data sheet' } } }],
      verification: { level: 'user', source: { kind: 'user', ref: 'synthetic data sheet' } },
      synthetic: true,
    },
  });
  const a = await call(page, 'POST', 'products', product('SW-3648-E2E', 36));
  const b = await call(page, 'POST', 'products', product('SW-2436-E2E', 24));
  expect(a.id && b.id).toBeTruthy();
  for (const name of ['Synthetic Supply A (test)', 'Synthetic Supply B (test)']) await call(page, 'POST', 'suppliers', { name, kind: 'distributor' });

  // link product A to supplier A from the product detail
  await page.click('#server-tab-catalog');
  await page.fill('#catalog-term', 'SW-3648-E2E');
  await page.click('#catalog-search');
  await page.locator('#catalog-results tr', { hasText: 'SW-3648-E2E' }).locator('button.linklike').click();
  const detail = page.locator('#product-detail');
  await expect(detail).toContainText('No supplier offers linked. No price.');
  await detail.getByLabel('Supplier', { exact: true }).selectOption({ label: 'Synthetic Supply A (test)' });
  await detail.locator('#offer-sku').fill('SWA-3648');
  await detail.locator('#offer-link-submit').click();
  const offerRow = detail.locator('#product-offers tr', { hasText: 'Synthetic Supply A' });
  await expect(offerRow).toContainText('No price');

  // a quote needs its valid-until date; then it shows with basis, date and reference
  await offerRow.getByRole('button', { name: /Prices/ }).click();
  await detail.locator('[data-action=record-price]').click();
  const form = detail.locator('.record-price');
  await form.getByLabel(/Price per ea/).fill('312.40');
  await form.getByLabel('Quote number or reference').fill('Synthetic quote Q-77');
  await form.getByLabel(/Valid until/).fill('2099-01-31');
  await form.locator('[data-action=save-price]').click();
  await expect(offerRow).toContainText('$312.40');
  await expect(offerRow).toContainText('Dated supplier quote');
  await expect(offerRow).toContainText('Synthetic quote Q-77');
  await expect(offerRow).toContainText('expires 2099-01-31');

  // a newer quote supersedes it; the history keeps both
  await detail.locator('[data-action=record-price]').click();
  await form.getByLabel(/Price per ea/).fill('abc');
  await form.getByLabel('Quote number or reference').fill('Synthetic quote Q-78');
  await form.getByLabel(/Valid until/).fill('2099-02-28');
  await form.locator('[data-action=save-price]').click();
  await expect(form).toContainText('Enter the price as an amount');
  await form.getByLabel(/Price per ea/).fill('299.00');
  await form.locator('[data-action=save-price]').click();
  await expect(offerRow).toContainText('$299.00');
  const hist = detail.locator('.price-history');
  await expect(hist.locator('tbody tr')).toHaveCount(2);
  await expect(hist.locator('tbody tr').first()).toContainText('current');
  await expect(hist.locator('tbody tr').nth(1)).toContainText('superseded');

  // a price seen in a store applies only to its ZIP code
  await detail.locator('[data-action=record-price]').click();
  await form.getByLabel('What is it?').selectOption('user');
  await form.getByLabel(/Price per ea/).fill('289.99');
  await form.getByLabel('Where you saw it').fill('Synthetic store shelf tag');
  await form.getByLabel('ZIP (optional)').fill('32202');
  await form.locator('[data-action=save-price]').click();
  await expect(hist.locator('tbody tr')).toHaveCount(3);
  await expect(hist.locator('tbody tr', { hasText: 'Synthetic store shelf tag' })).toContainText('User-entered price · ZIP 32202');
  // at 32202 both prices are current: the quote is used (first in the default price-source order)
  await detail.locator('#product-zip').fill('32202');
  await expect(offerRow).toContainText('$299.00');
  await expect(offerRow).toContainText('used: Current approved supplier quotation (priority 1) · 1 other current price not used');
  // the administrator ranks user-entered prices first: the store price is used, at its ZIP only
  const { settings } = await call(page, 'GET', 'datasources/settings');
  await call(page, 'PUT', 'datasources/settings', { ...settings, priorities: ['user', ...settings.priorities.filter((k: string) => k !== 'user')] });
  await detail.locator('#product-zip').fill('');
  await detail.locator('#product-zip').fill('32202');
  await expect(offerRow).toContainText('$289.99');
  await expect(offerRow).toContainText('ZIP 32202');
  await expect(offerRow).toContainText('used: User-entered price (priority 1)');
  await detail.locator('#product-zip').fill('99501');
  await expect(offerRow).toContainText('$299.00');
  await expect(offerRow).not.toContainText('ZIP 32202');
  await expect(offerRow).toContainText('(priority 2)');
  await call(page, 'PUT', 'datasources/settings', settings);
  await detail.locator('#product-zip').fill('');
  await expect(offerRow).toContainText('$299.00');

  // product B: linked to supplier B by SKU, priced from a price file with a column mapping
  await call(page, 'POST', `products/${b.id}/offers`, { supplierId: (await call(page, 'GET', 'suppliers')).find((s: any) => s.name.startsWith('Synthetic Supply B')).id, supplierSku: 'SWB-2436', sellUnit: { unit: 'ea' } });
  await page.click('#server-tab-suppliers');
  await page.locator('#supplier-table tr', { hasText: 'Synthetic Supply B' }).click();
  await expect(page.locator('#supplier-offers')).toContainText('SWB-2436');
  await expect(page.locator('#supplier-offers')).toContainText('No price');
  await page.fill('#price-file-text', 'Item #,Net Price,Effective\nSWB-2436,187.25,2026-12-01\nNOT-LINKED,10.00,2026-12-01\n');
  await expect(page.locator('#price-map-sku')).toHaveValue('Item #');
  await page.selectOption('#price-map-price', 'Net Price');
  await page.selectOption('#price-map-effectiveDate', 'Effective');
  await page.fill('#price-file-source', 'Synthetic Supply B price sheet Dec 2026');
  await expect(page.locator('#price-file-import')).toBeDisabled();
  await page.click('#price-file-check');
  await expect(page.locator('#price-file-result')).toContainText('2 rows: 1 will be priced, 1 rejected');
  await expect(page.locator('#price-file-result')).toContainText('NOT-LINKED is not linked');
  await page.click('#price-file-import');
  await expect(page.locator('#price-file')).toContainText('Imported: 1 of 2 rows priced');
  await expect(page.locator('#supplier-offers')).toContainText('$187.25');
  await expect(page.locator('#supplier-offers')).toContainText('Imported catalog price');
  await expect(page.locator('#import-history')).toContainText('Synthetic Supply B price sheet Dec 2026');

  // side-by-side comparison: specs, every supplier's price or "not sold here", the lowest per sell unit
  await page.click('#server-tab-catalog');
  await page.fill('#catalog-term', 'Synthetic window');
  await page.click('#catalog-search');
  await page.getByLabel('Compare Synthetic Windows Co (test) SW-3648-E2E').check();
  await page.getByLabel('Compare Synthetic Windows Co (test) SW-2436-E2E').check();
  await page.click('#compare-open');
  const cmp = page.locator('#compare');
  await expect(cmp.locator('tr', { hasText: 'rough-opening-width' })).toContainText('36 in');
  await expect(cmp.locator('tr', { hasText: 'rough-opening-width' })).toContainText('24 in');
  await expect(cmp.locator('tr[data-supplier]', { hasText: 'Synthetic Supply A' })).toContainText('$299.00');
  await expect(cmp.locator('tr[data-supplier]', { hasText: 'Synthetic Supply A' })).toContainText('not sold here');
  await expect(cmp.locator('.compare-lowest .lowest')).toContainText('$187.25');
  await expect(cmp.locator('.compare-lowest .lowest')).toContainText('Imported catalog price · 2026-12-01 · Synthetic Supply B price sheet Dec 2026');
  // every price on the screen carries its basis, date and source (ROADMAP P1 acceptance)
  const priced = await cmp.locator('td').filter({ has: page.locator('b', { hasText: /^\$\d/ }) }).all();
  expect(priced).toHaveLength(4); // two supplier cells and two lowest-price cells
  for (const cell of priced) await expect(cell).toContainText(/ · \d{4}-\d{2}-\d{2} · /);
});

test('products and prices: takeoff quantities matched to catalog products, approved into the design, priced only when approved', async ({ page }) => {
  await signIn(page);
  // a SYNTHETIC gypsum board sold by the sheet (one sheet covers 32 sf) with a user-entered price
  const sheet = { unit: 'ea', coverage: { value: 32, unit: 'sf' }, verification: { level: 'user', source: { kind: 'user', ref: 'synthetic: 4x8 sheet = 32 sf' } } };
  const board = await call(page, 'POST', 'products', {
    product: { category: 'envelope/drywall', manufacturer: 'Synthetic Gypsum (test)', name: 'Synthetic 1/2 in board E2E', model: 'SG-E2E', verification: { level: 'user', source: { kind: 'user', ref: 'synthetic' } }, synthetic: true },
  });
  const sup = await call(page, 'POST', 'suppliers', { name: 'Synthetic Board Supply (test)', kind: 'retail', website: 'https://board.example.test' });
  await call(page, 'POST', `suppliers/${sup.id}/locations`, { name: 'Board Supply Jacksonville (test)', address: '1 Test St', zip: '32202' });
  const offer = await call(page, 'POST', `products/${board.id}/offers`, { supplierId: sup.id, supplierSku: 'SG-E2E-1', url: 'https://board.example.test/p/sg-e2e-1', sellUnit: sheet });
  await call(page, 'POST', `offers/${offer.id}/prices`, { basis: 'user', packPriceCents: 1300, observedAt: '2026-12-14T10:00:00Z', reference: 'Synthetic shelf tag' });
  // the administrator records the supplier's delivery terms and a sales tax rate (both synthetic)
  await page.click('#server-tab-suppliers');
  await page.locator('#supplier-table tr', { hasText: 'Synthetic Board Supply' }).click();
  await expect(page.locator('#delivery-terms-text')).toContainText('No delivery terms recorded');
  await page.click('#dt-edit');
  await page.fill('#dt-fee', '50');
  await page.fill('#dt-lead', '2');
  await page.click('#dt-save');
  await expect(page.locator('[role=alert]', { hasText: 'Say where the terms come from' })).toBeVisible();
  await page.fill('#dt-ref', 'Synthetic counter conversation');
  await page.click('#dt-save');
  await expect(page.locator('#delivery-terms-text')).toContainText('$50.00 delivery, 2 days lead time, delivery not taxed — noted: Synthetic counter conversation');
  const { settings } = await call(page, 'GET', 'datasources/settings');
  await call(page, 'PUT', 'datasources/settings', { ...settings, tax: { ratePercent: 7.5, note: 'synthetic test rate' } });
  await page.keyboard.press('Escape');
  // AI price check (ADR 0024): the provider is SYNTHETIC (stubbed here; the API side is covered by
  // apps/api/test/ai-pricing.test.ts). No AI service is contacted.
  const aiSent: any[] = [];
  await page.route('**/api/ai/status', (r) => r.fulfill({ json: { available: true, reason: null, freeOnly: false, providers: [{ key: 'ollama', name: 'Ollama (synthetic)', paid: false, model: 'synthetic-local', local: true }] } }));
  await page.route('**/api/ai/price-review', async (r) => {
    aiSent.push(r.request().postDataJSON());
    await r.fulfill({
      json: {
        ok: true, provider: { key: 'ollama', name: 'Ollama (synthetic)' }, model: 'synthetic-local', at: '2026-12-18T12:00:00Z', lines: 1, dropped: 1,
        notice: 'AI-suggested, not verified.',
        findings: [{ itemKey: 'drywall.gypsum-board', kind: 'stale-price', note: 'Synthetic: board prices move; this one is a few days old.', checkWhat: 'The current shelf price.', url: 'https://board.example.test/p/sg-e2e-1', level: 'ai-suggested', source: { kind: 'ai', ref: 'synthetic' }, page: { ok: false, message: 'The page could not be read.' } }],
      },
    });
  });

  // one 20 ft container: 632 sf of gypsum board after waste (golden G01)
  await page.locator('#pal-20std').focus();
  await page.keyboard.press('Enter');
  await page.click('#rtab-qty');
  await page.click('#btn-matching-run');
  const row = page.locator('#matching-table tr[data-item="drywall.gypsum-board"]');
  // 632 / 32 = 19.75 → 20 sheets × $13.00 = $260.00
  await expect(row).toHaveAttribute('data-status', 'suggested');
  await expect(row).toContainText('Synthetic 1/2 in board E2E');
  await expect(row).toContainText('20 × ea = 640 sf, 8 sf over'); // 20 × 32 sf
  await expect(row).toContainText('$260.00');
  await expect(row).toContainText('User-entered price, priority');
  await expect(page.locator('#matching-summary')).toContainText('Approved products: No price'); // suggestions are not counted

  await row.locator('[data-action=approve]').click();
  await expect(row).toHaveAttribute('data-status', 'approved');
  await expect(page.locator('#matching-summary')).toContainText('Approved products: $260.00');
  // delivered: $260.00 + $50.00 delivery + 7.5 % tax on $260.00 ($19.50; delivery not taxed) = $329.50
  const del = page.locator('#matching-delivered');
  await expect(del).toContainText('Delivered cost: $329.50');
  await expect(del).toContainText('delivery $50.00');
  await expect(del).toContainText('2 days lead time');
  await page.check('#matching-pickup');
  await expect(del).toContainText('Delivered cost: $279.50'); // pickup: no delivery charge
  await page.uncheck('#matching-pickup');
  // a second supplier: $12.00 a sheet, no delivery terms on record
  await expect(page.locator('#order-plans-none')).toBeVisible();
  const sup2 = await call(page, 'POST', 'suppliers', { name: 'Synthetic Far Supply (test)', kind: 'retail' });
  const offer2 = await call(page, 'POST', `products/${board.id}/offers`, { supplierId: sup2.id, supplierSku: 'FAR-1', sellUnit: sheet });
  await call(page, 'POST', `offers/${offer2.id}/prices`, { basis: 'user', packPriceCents: 1200, observedAt: '2026-12-14T10:00:00Z', reference: 'Synthetic far tag' });
  await page.click('#btn-matching-run');
  const far = page.locator(`[data-plan="one:${sup2.id}"]`);
  await expect(far).toContainText('no delivery quote on record'); // open, not free
  await page.check('#matching-pickup');
  await expect(far).toContainText('$21.50 less than approved'); // 279.50 − 240.00 × 1.075 = 258.00
  await far.locator('button').click();
  await expect.poll(() => page.evaluate(() => (window as any).__contain3r.editor.store.doc.materials['drywall.gypsum-board'].offerId)).toBe(offer2.id);
  await expect(del).toContainText('Delivered cost: $258.00');
  await page.evaluate(() => (window as any).__contain3r.editor.store.undo());
  await page.uncheck('#matching-pickup');
  await page.click('#btn-matching-run');
  await expect(del).toContainText('Delivered cost: $329.50');
  const mat = await page.evaluate(() => (window as any).__contain3r.editor.store.doc.materials);
  expect(mat['drywall.gypsum-board']).toMatchObject({ productId: board.id, offerId: offer.id, supplierName: 'Synthetic Board Supply (test)' });
  // freeze the estimate, then a newer price arrives: the check shows the change against the frozen estimate
  await page.click('#btn-estimate-freeze');
  await expect(page.locator('#matching-info')).toContainText('Estimate frozen: 1 approved lines, $260.00');
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.doc.frozenEstimate.totalCents)).toBe(26000);
  await call(page, 'POST', `offers/${offer.id}/prices`, { basis: 'user', packPriceCents: 1400, observedAt: '2026-12-15T09:00:00Z', reference: 'Synthetic shelf tag, later' });
  await page.click('#btn-matching-run');
  // 20 × $14.00 = $280.00: +$20.00
  await expect(page.locator('#estimate-compare')).toContainText('+$20.00');
  await expect(page.locator('#estimate-compare')).toContainText('$260.00 → $280.00');
  await expect(page.locator('#estimate-compare')).toContainText('1 up');
  await expect(row.locator('[data-change=up]')).toContainText('price up +$20.00');
  // a cancelled check changes nothing
  await page.route('**/api/matching', async (r) => {
    await new Promise((f) => setTimeout(f, 800));
    await r.fallback();
  });
  await page.click('#btn-matching-run');
  await page.click('#btn-matching-cancel');
  await expect(page.locator('#matching-info')).toContainText('Cancelled');
  await expect(page.locator('#matching-summary')).toContainText('Approved products: $280.00');
  await page.unroute('**/api/matching');

  // AI price check: nothing is sent before consent; findings are labelled AI-suggested and change nothing
  const matBefore = await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.materials));
  await expect(page.locator('#btn-ai-check')).toBeDisabled();
  await expect(page.locator('#ai-consent-label')).toContainText('Ollama (synthetic)');
  await expect(page.locator('#ai-consent-label')).toContainText('It runs on your own server.');
  await page.check('#ai-consent');
  await page.click('#btn-ai-check');
  await expect(page.locator('#ai-notice')).toContainText('AI-suggested — not verified.');
  const f = page.locator('#ai-findings tr[data-item="drywall.gypsum-board"]');
  await expect(f).toContainText('Price may be out of date');
  await expect(f).toContainText('AI-suggested');
  await expect(f.locator('[data-role=page]')).toContainText('not read: The page could not be read.');
  await expect(page.locator('#ai-dropped')).toContainText('1 suggestion was left out');
  expect(aiSent).toHaveLength(1);
  expect(aiSent[0].consent).toBe(true);
  const sentBoard = aiSent[0].lines.find((l: any) => l.itemKey === 'drywall.gypsum-board');
  expect(sentBoard).toMatchObject({ supplier: 'Synthetic Board Supply (test)', packPriceCents: 1400 });
  expect(JSON.stringify(aiSent[0])).not.toContain('admin@example.test');
  await expect(page.locator('#ai-consent')).not.toBeChecked(); // consent is asked again for the next check
  expect(await page.evaluate(() => JSON.stringify((window as any).__contain3r.editor.store.doc.materials))).toBe(matBefore);
  await f.locator('[data-role=import]').click();
  await expect(f.locator('#url-import-url')).toHaveValue('https://board.example.test/p/sg-e2e-1');
  await f.locator('[data-role=import]').click();

  // reports from the same snapshot: every format downloads, the approved line is priced, nothing unpriced becomes $0
  const report = async (id: string) => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click(id)]);
    return { name: dl.suggestedFilename(), bytes: readFileSync((await dl.path())!) };
  };
  await page.selectOption('#report-kind', 'bom');
  const xlsx = await report('#btn-report-xlsx');
  expect(xlsx.name).toMatch(/-bom-r\d+\.xlsx$/);
  const sheets = unzipSync(new Uint8Array(xlsx.bytes));
  const bomSheet = strFromU8(sheets['xl/worksheets/sheet2.xml']!);
  expect(bomSheet).toContain('Gypsum board');
  expect(bomSheet).toContain('<v>280</v>'); // 20 × $14.00
  expect(bomSheet).toContain('No price');
  const docx = strFromU8(unzipSync(new Uint8Array((await report('#btn-report-docx')).bytes))['word/document.xml']!);
  expect(docx).toContain('$280.00');
  expect(docx).toContain('Synthetic Board Supply (test)');
  const pdf = await report('#btn-report-pdf');
  expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.bytes.length).toBeGreaterThan(3_000);
  await page.uncheck('#report-prices');
  const csv = await report('#btn-report-csv');
  expect(csv.name).toMatch(/-rfq-r\d+\.csv$/);
  const csvText = csv.bytes.toString('utf8');
  expect(csvText).toContain('Gypsum board');
  expect(csvText).not.toMatch(/\$|280\.00|Unit price|Extended/);
  expect(csvText).not.toMatch(/\d\.\d{3}/); // quantities rounded to 2 decimals
  await page.check('#report-prices');

  // shopping list per supplier: website, branch, link, tick boxes; RFQ: no prices
  await page.selectOption('#report-kind', 'list');
  await expect(page.locator('#report-supplier option')).toHaveText(['all (1)', 'Synthetic Board Supply (test) (1)']);
  await page.selectOption('#report-supplier', { label: 'Synthetic Board Supply (test) (1)' });
  const list = await report('#btn-report-docx');
  expect(list.name).toMatch(/-shopping-list-Synthetic-Board-Supply-test-r\d+\.docx$/);
  const listXml = strFromU8(unzipSync(new Uint8Array(list.bytes))['word/document.xml']!);
  for (const t of ['Shopping list — Synthetic Board Supply (test)', 'Website: https://board.example.test', 'Branch: Board Supply Jacksonville (test), 1 Test St, 32202', '20 × ea', '$280.00', 'https://board.example.test/p/sg-e2e-1', '☐'])
    expect(listXml).toContain(t);
  const listPdf = await report('#btn-report-pdf');
  expect(listPdf.bytes.subarray(0, 5).toString()).toBe('%PDF-');
  await page.selectOption('#report-kind', 'rfq');
  const rfqX = strFromU8(unzipSync(new Uint8Array((await report('#btn-report-xlsx')).bytes))['xl/worksheets/sheet2.xml']!);
  expect(rfqX).toContain('Please quote the items below for delivery. ');
  expect(rfqX).toContain('Your unit price');
  expect(rfqX).not.toMatch(/\$|<v>280<\/v>|<v>14<\/v>/);

  // complete project report: cover, contents, a vector plan sheet per level at its paper size, the same priced line
  await page.selectOption('#report-kind', 'project');
  await expect(page.locator('#btn-report-csv')).toHaveCount(0);
  const proj = await report('#btn-report-pdf');
  expect(proj.name).toMatch(/-project-report-r\d+\.pdf$/);
  const projPdf = proj.bytes.toString('latin1');
  for (const t of ['/Title (Contents)', '/Title (Project summary)', '/Title (Design checks)', '/Title (Drawing sheets)', '/Title (Finish schedule)', '/Title (Bill of materials)'])
    expect(projPdf).toContain(t);
  expect(projPdf).toMatch(/\/MediaBox \[0 0 1224\.?0* 792\.?0*\]/); // ANSI B plan sheet (11 × 17 in)
  expect(projPdf).toMatch(/\/MediaBox \[0 0 792\.?0* 612\.?0*\]/); // Letter landscape text pages
  const projDocx = unzipSync(new Uint8Array((await report('#btn-report-docx')).bytes));
  const projXml = strFromU8(projDocx['word/document.xml']!);
  for (const t of ['Project report', 'TOC \\o', 'Design checks', 'Drawing sheets', 'Finish schedule', 'Painted container steel', 'Site ground', '$280.00', 'not a permit approval'])
    expect(projXml).toContain(t);
  expect(projDocx['word/media/figure1.png']!.subarray(1, 4)).toEqual(new Uint8Array([0x50, 0x4e, 0x47])); // PNG plan sheet
  // sections can be left out
  await page.uncheck('#report-part-drawings');
  const noDrawings = strFromU8(unzipSync(new Uint8Array((await report('#btn-report-docx')).bytes))['word/document.xml']!);
  expect(noDrawings).not.toContain('Drawing sheets');
  await page.check('#report-part-drawings');
  await page.selectOption('#report-kind', 'bom');
  await expect(page.locator('#report-last')).toContainText('lines');

  // a requirement the board's data does not show: the approval is flagged, never swapped
  await row.locator('[data-action=edit-requirement]').click();
  const editor = row.locator('[data-role=requirement-editor]');
  await editor.locator('[data-action=add-range]').click();
  await editor.getByLabel('Specification').selectOption({ label: 'Thickness' });
  await editor.getByLabel('Minimum').fill('0.625');
  await editor.getByLabel('Reason').fill('Type X at the unit separation (synthetic)');
  await editor.locator('[data-action=save-requirement]').click();
  await expect(row.locator('[data-role=requirement]')).toContainText('Must meet: Thickness ≥ 0.625 in — Type X at the unit separation (synthetic)');
  await expect(row).toHaveAttribute('data-status', 'approved-problem');
  await expect(row).toContainText('is not verified against the requirements: thickness not stated by any source');
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.doc.materialRequirements['drywall.gypsum-board'].ranges)).toEqual([{ key: 'thickness', min: 0.625, unit: 'in' }]);
  await row.locator('[data-action=edit-requirement]').click();
  await row.locator('[data-action=remove-requirement]').click();
  await expect(row).toHaveAttribute('data-status', 'approved');

  // check only the selected item (syncing its providers first): one item is sent, the other rows are kept
  await call(page, 'POST', `offers/${offer.id}/prices`, { basis: 'user', packPriceCents: 1500, observedAt: '2026-12-16T09:00:00Z', reference: 'Synthetic shelf tag, latest' });
  const sent: number[] = [];
  await page.route('**/api/matching', async (r) => {
    sent.push(r.request().postDataJSON().items.length);
    await r.fallback();
  });
  const rowsBefore = await page.locator('#matching-table tbody tr').count();
  await expect(page.locator('#btn-matching-check-selected')).toBeDisabled();
  await row.locator('[data-action=select]').check();
  await page.check('#matching-sync-first');
  await page.click('#btn-matching-check-selected');
  await expect(page.locator('#matching-sync-note')).toContainText('2 suppliers have no integration');
  await expect(page.locator('#matching-info')).toContainText('Checked 1 item again');
  await expect(row.locator('[data-role=checked-at]')).toContainText('checked again');
  await expect(page.locator('#matching-summary')).toContainText('Approved products: $300.00'); // 20 × $15.00
  expect(sent).toEqual([1]);
  expect(await page.locator('#matching-table tbody tr').count()).toBe(rowsBefore);
  await page.unroute('**/api/matching');

  // availability per line: the supplier reports 5 sheets for the 20 needed (15 short)
  await call(page, 'POST', `offers/${offer.id}/prices`, {
    basis: 'user',
    packPriceCents: 1500,
    observedAt: new Date(Date.now() - 60_000).toISOString(),
    reference: 'Synthetic shelf tag, stock count',
    availability: { status: 'limited', qty: 5 },
  });
  await page.click('#btn-matching-check-selected');
  await expect(row.locator('[data-role=availability]')).toHaveAttribute('data-level', 'problem');
  await expect(row.locator('[data-role=availability]')).toContainText('Limited stock: 5 available for 20 needed (15 short)');
  await expect(page.locator('#matching-stock')).toContainText('0 available, 1 out of stock or short');
  await expect(page.locator('#matching-summary')).toContainText('Approved products: $300.00'); // unchanged
  await page.check('#matching-stock-only');
  await expect(page.locator('#matching-table tbody tr')).toHaveCount(1);
  await page.uncheck('#matching-stock-only');

  // labour, measurement and engineering items are listed only on request
  await expect(page.locator('#matching-table tr[data-status=not-matchable]')).toHaveCount(0);
  await page.check('#matching-show-all');
  expect(await page.locator('#matching-table tr[data-status=not-matchable]').count()).toBeGreaterThan(0);

  // undo removes the approval like any other edit
  await row.locator('[data-action=unapprove]').click();
  await expect(page.locator('#matching-summary')).toContainText('Approved products: No price');
  expect(await page.evaluate(() => (window as any).__contain3r.editor.store.doc.materials)).toBeUndefined();
  await expect(page.locator('#estimate-compare')).toContainText('1 no longer approved');
  await call(page, 'PUT', 'datasources/settings', settings);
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

test('data sources: wizard, overview, provider screens with honest status, write-only keys, paid provider kept off, URL import refusal, product search', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await page.keyboard.press('Escape');
  await page.click('#btn-file-menu');
  await page.click('#menu-data-sources');
  const ds = page.locator('#data-sources-modal');
  // first visit: the setup wizard with the development default location; configure later
  await expect(ds.locator('#ds-wizard')).toBeVisible();
  await expect(ds.locator('#wiz-zip')).toHaveValue('32246');
  await ds.locator('#wiz-later').click();
  await expect(ds.locator('#ds-wizard')).toHaveCount(0);
  // overview dashboard
  for (const id of ['#ds-total', '#ds-priced', '#ds-missing', '#ds-stale', '#ds-connected', '#ds-failed', '#ds-last', '#ds-requests', '#ds-expenses']) await expect(ds.locator(id)).toBeVisible();
  await expect(ds.locator('#ds-provider-summary')).toContainText('Free-data-only mode is ON');
  await expect(ds.locator('#ds-zip')).toHaveValue('32246');
  // product databases: ENERGY STAR is working and connects after accepting its terms (no request made)
  await ds.locator('#ds-tab-product-database').click();
  await expect(ds.locator('tr[data-provider="nfrc-cpd"]')).toContainText('Reference only');
  // which sources need no API key or account
  await expect(ds.locator('tr[data-provider="energystar"]')).toContainText('No key needed');
  await expect(ds.locator('tr[data-provider="ahri-directory"]')).toContainText('Account or contract');
  await ds.locator('#ds-filter-nokey').check();
  await expect(ds.locator('tr[data-provider="ahri-directory"]')).toHaveCount(0);
  expect(await ds.locator('#ds-provider-list tbody tr').count()).toBeGreaterThan(0);
  await expect(ds.locator('#ds-provider-list tbody tr:not([data-key-need="none"])')).toHaveCount(0);
  await ds.locator('#ds-filter-nokey').uncheck();
  await ds.locator('#ds-open-energystar').click();
  await expect(ds.locator('#ds-impl')).toHaveText('Working');
  await expect(ds.locator('#ds-key-need')).toHaveText('No key needed');
  await expect(ds.locator('#ds-steps')).toContainText('Developer settings');
  await expect(ds.locator('#ds-connect-btn')).toBeDisabled();
  await ds.locator('#ds-accept-terms').check();
  await ds.locator('#ds-connect-btn').click();
  await expect(ds.locator('#ds-state')).toContainText('Enabled');
  await expect(ds.locator('#ds-state')).toContainText('public-free');
  // retail: Lowe's is not presented as working
  await ds.locator('#ds-tab-retail').click();
  await expect(ds.locator('tr[data-provider="lowes-developer-hub"]')).toContainText('No access available');
  await ds.locator('#ds-open-lowes-developer-hub').click();
  await expect(ds.locator('#ds-connect-btn')).toHaveCount(0);
  await expect(ds.locator('#ds-provider input[type=password]')).toHaveCount(0);
  // pricing: SearchAPI is built but stays off; its key is write-only
  await ds.locator('#ds-tab-pricing').click();
  await ds.locator('#ds-open-searchapi-home-depot').click();
  await expect(ds.locator('#ds-impl')).toHaveText('Built, awaiting credentials');
  await ds.locator('#ds-accept-terms').check();
  await ds.locator('#ds-connect-btn').click();
  await expect(ds.locator('#ds-state')).toContainText('Disabled');
  await expect(ds.locator('#ds-state')).toContainText('private-admin');
  await expect(ds.locator('#ds-access-class option[value="public-free"]')).toBeDisabled();
  await ds.locator('#cred-apiKey').fill('synthetic-e2e-key-value'); // gitleaks:allow synthetic test value
  await ds.locator('#ds-cred-save').click();
  await expect(ds.locator('label[for="cred-apiKey"]')).toContainText('saved');
  await expect(ds.locator('#cred-apiKey')).toHaveValue('');
  const list = await call(page, 'GET', 'datasources/providers');
  expect(JSON.stringify(list)).not.toContain('synthetic-e2e-key-value');
  // the test does not spend: free-data-only refuses before any request
  await ds.locator('#ds-test').click();
  await expect(ds.locator('#ds-provider [role=alert]')).toContainText(/Free-data-only|budget|disabled/);
  // usage: free-data-only on; emergency stop works
  await ds.locator('#ds-tab-usage').click();
  await expect(ds.locator('#ds-free-only')).toBeChecked();
  await ds.locator('#ds-disable-paid').click();
  await expect(ds.locator('#ds-usage-tab')).toContainText('All paid services disabled');
  // import center: private addresses are refused
  await ds.locator('#ds-tab-import').click();
  await ds.locator('#url-import-url').fill('http://127.0.0.1:8790/api/health');
  await ds.locator('#url-import-fetch').click();
  await expect(ds.locator('#url-import [role=alert]')).toContainText(/private|loopback|Port/);
  await page.keyboard.press('Escape');
  // product search: every source reports its own outcome; the paid provider is not used
  await page.click('#btn-file-menu');
  await page.click('#menu-product-search');
  const ps = page.locator('#product-search-modal');
  await ps.locator('#ps-q').fill('Synthetic window');
  await ps.locator('#ps-go').click();
  await expect(ps.locator('#ps-sources')).toContainText('Local catalog', { timeout: 30_000 }); // includes a live ENERGY STAR request
  await expect(ps.locator('#ps-sources')).toContainText('SearchAPI.io: skipped — Disabled'); // shown to administrators only; members never see it (datasources.test.ts)
  await expect(ps.locator('#ps-results tr[data-source="local"]').first()).toBeVisible();
});

test('supplier directory: the administrator adds well-known suppliers by name and website; their detail offers a search on their own site', async ({ page }) => {
  await signIn(page);
  await page.click('#server-tab-suppliers');
  const dir = page.locator('#supplier-directory');
  await dir.getByRole('button', { name: /Add from the supplier directory/ }).click();
  await dir.locator('tr[data-key="homedepot"] input[type=checkbox]').check();
  await dir.locator('tr[data-key="ferguson"] input[type=checkbox]').check();
  await page.click('#supplier-directory-add');
  await expect(dir).toContainText('Added 2 suppliers');
  await expect(page.locator('#supplier-table')).toContainText('The Home Depot');
  await expect(page.locator('#supplier-table')).toContainText('Ferguson');
  // added ones leave the directory list
  await expect(dir.locator('tr[data-key="homedepot"]')).toHaveCount(0);
  await page.locator('#supplier-table').getByRole('button', { name: 'The Home Depot', exact: true }).click();
  const search = page.locator('#supplier-site-search');
  await search.getByLabel('Search The Home Depot').fill('R-13 insulation');
  // record what would open instead of leaving the machine
  await page.evaluate(() => {
    (window as any).__opened = [];
    window.open = ((u: string, t: string, f: string) => void (window as any).__opened.push([u, t, f])) as any;
  });
  await search.getByRole('button').click();
  expect(await page.evaluate(() => (window as any).__opened)).toEqual([['https://www.homedepot.com/s/R-13%20insulation', '_blank', 'noopener,noreferrer']]);
});

test('users and sharing: the administrator adds a person, shares a project; they choose a password and find it under Shared with me', async ({ page, browser }) => {
  await signIn(page);
  // a project of the administrator's own
  await page.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({ label: 'rename', recipe: (d: any) => void (d.name = 'Synthetic Shared House') });
  });
  await page.click('#server-tab-projects');
  await page.click('#server-save');
  await expect(page.locator('#server-list')).toContainText('Synthetic Shared House');

  await page.click('#server-tab-users');
  const add = page.locator('#user-add');
  await add.getByLabel('Name').fill('Synthetic Colleague');
  await add.getByLabel('Email').fill('colleague@example.test');
  const temp = await add.getByLabel('Temporary password').inputValue();
  expect(temp).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);
  await page.click('#user-add-submit');
  await expect(page.locator('#server-users .note.info')).toContainText(temp);
  const row = page.locator('#users-table tr[data-email="colleague@example.test"]');
  await expect(row).toContainText('temporary password');

  // share as designer
  await page.click('#server-tab-projects');
  const mine = page.locator('#server-list tr[data-project="Synthetic Shared House"]');
  await mine.getByRole('button', { name: 'Sharing' }).click();
  await page.locator('#share-add').getByLabel('Share with (email)').fill('nobody@example.test');
  await page.locator('#share-add').getByRole('button', { name: 'Share' }).click();
  await expect(page.locator('#server-sharing .note.bad')).toContainText('No active account');
  await page.locator('#share-add').getByLabel('Share with (email)').fill('colleague@example.test');
  await page.locator('#share-add').getByLabel('Their role').selectOption('designer');
  await page.locator('#share-add').getByRole('button', { name: 'Share' }).click();
  await expect(page.locator('#server-sharing tr[data-email="colleague@example.test"]')).toBeVisible();
  await expect(mine).toContainText('2 people');

  // the colleague, in another browser
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await p2.route('**/version.json*', async (r) => {
    const res = await r.fetch();
    await r.fulfill({ json: { ...(await res.json()), backend: { url: '/api/' } } });
  });
  await p2.route('**/*', (r) => (/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.request().url()) ? r.fallback() : r.abort()));
  await openServer(p2);
  await p2.fill('#srv-email', 'colleague@example.test');
  await p2.fill('#srv-password', temp);
  await p2.click('#srv-submit');
  await expect(p2.locator('#password-required')).toBeVisible();
  // other tabs ask for the password first too
  await p2.click('#server-tab-projects');
  await expect(p2.locator('#password-required')).toBeVisible();
  await expect(p2.locator('#server-projects')).toHaveCount(0);
  await p2.fill('#pw-current', temp);
  await p2.fill('#pw-next', 'colleague own passphrase');
  await p2.fill('#pw-again', 'colleague own passphrase');
  await p2.click('#pw-submit');
  await expect(p2.locator('#server-projects')).toBeVisible();
  await expect(p2.locator('#server-tab-users')).toHaveCount(0); // members do not manage accounts
  const shared = p2.locator('#server-shared tr[data-project="Synthetic Shared House"]');
  await expect(shared).toContainText('Test Admin');
  await expect(shared).toContainText('designer');
  await expect(p2.locator('#server-list')).toContainText('You have no projects on the server yet');
  await shared.getByRole('button', { name: 'Open' }).click();
  await expect(p2.locator('#server-msg')).toContainText('Opened “Synthetic Shared House”');
  // a designer can save a revision of the shared project
  await p2.evaluate(() => {
    const ed = (window as any).__contain3r.editor;
    ed.store.execute({ label: 'rename', recipe: (d: any) => void (d.name = 'Synthetic Shared House, edited') });
  });
  await p2.click('#server-save');
  await expect(p2.locator('#server-msg')).toContainText('Saved as revision 2');
  await ctx.close();

  // back as administrator: the account is active and the project shows the new revision
  await page.click('#server-tab-users');
  await expect(row).toContainText('active');
  await expect(row).toContainText('1'); // one project
  await page.click('#server-tab-projects');
  await expect(page.locator('#server-list tr', { hasText: 'Synthetic Shared House, edited' })).toBeVisible();
});
