/** What the owner keeps: locks on any item, the project as it was before repairs, and extra room at toilets (directive 2026-12-27, phases 3.11, 20.9 and 8.13). */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
const R2 = JSON.parse(readFileSync('packages/reports/test/fixtures/courtyard-r2.json', 'utf8'));
const ready = (page: Page) => page.waitForFunction(() => (window as any).__contain3r?.plan);
test.beforeEach(async ({ page }) => {
  await page.goto('/apps/web/dist/index.html');
  await ready(page);
  await page.evaluate((x) => (window as any).__contain3r.editor.openNewDesign(x, 'Opened'), R2);
});

test('a chair can be locked: it is not deleted until it is unlocked', async ({ page }) => {
  const id = await page.evaluate(() => {
    const s = (window as any).__contain3r.editor.store;
    const e = (Object.values(s.doc.entities) as any[]).find((q) => q.kind === 'furniture');
    s.setSelection([e.id]);
    return e.id as string;
  });
  const there = () => page.evaluate((x) => (window as any).__contain3r.editor.store.doc.entities[x]?.locked ?? null, id);
  await page.locator('#prop-lock').check();
  expect(await there()).toBe(true);
  await page.locator('#act-delete').click();
  expect(await there()).toBe(true);
  await page.locator('#prop-lock').uncheck();
  await page.locator('#act-delete').click();
  expect(await page.evaluate((x) => x in (window as any).__contain3r.editor.store.doc.entities, id)).toBe(false);
});

test('a stored project opened with repairs is said, and as it was can still be saved to a file', async ({ page }) => {
  await page.evaluate(async () => {
    const ed = (window as any).__contain3r.editor;
    await ed.saver.flush();
    const db: IDBDatabase = await ed.repo.open();
    const text = JSON.stringify({ ...ed.store.doc, entities: { ...ed.store.doc.entities, odd: { kind: 'evil' } } });
    await new Promise<void>((res) => {
      const t = db.transaction('designs', 'readwrite');
      t.objectStore('designs').put(text, ed.store.doc.id);
      t.oncomplete = () => res();
    });
  });
  await page.reload();
  await ready(page);
  const said = page.getByRole('dialog');
  await expect(said).toContainText('Project opened with repairs');
  await expect(said).toContainText('The project as it was is kept');
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    const ed = (window as any).__contain3r.editor;
    await ed.refreshProjects();
    ed.setUi({ modal: 'projects', notice: null });
  });
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Before repairs' }).click();
  expect(readFileSync(await (await dl).path(), 'utf8')).toContain('"evil"');
});

test('the extra room at toilets is a choice of the owner’s', async ({ page }) => {
  await page.locator('#rtab-checks').click();
  await expect(page.locator('#correct-margin')).toHaveValue('');
  await page.selectOption('#correct-margin', '25');
  await expect(page.locator('#correct-margin option:checked')).toContainText('beyond the minimum');
  await page.locator('#btn-check').click();
  await page.locator('#btn-correct-all').click();
  await expect(page.locator('#correct-difference tbody tr').first()).toBeVisible({ timeout: 90_000 });
});
