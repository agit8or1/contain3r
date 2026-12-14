/**
 * Catalog search: spec ranges with unit conversion, fit to an opening, refusal of malformed
 * filters, and import of the newer ENERGY STAR datasets (recorded REAL responses replayed).
 * The door records below are SYNTHETIC test data (synthetic: true), never catalog content.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSync } from '../src/suppliers/sync.js';
import { addUser, Client, createEnv, DB_OK, type Env } from './support.js';

const d = describe.skipIf(!DB_OK);
const SOURCED = join(__dirname, '../../../packages/catalog/test/sourced');
const snap = (f: string) => JSON.parse(readFileSync(join(SOURCED, f), 'utf8'));
const SNAPS: Record<string, { rows: unknown[] }> = {
  'mgiu-hu4z': snap('energystar-dehumidifiers-2026-12-13.json'),
  '8dv7-nngq': snap('energystar-ventilating-fans-2026-12-13.json'),
  '2te3-nmxp': snap('energystar-ceiling-fans-2026-12-13.json'),
  'qaxz-ikcb': snap('energystar-storm-windows-2026-12-13.json'),
};
const recordedFetch = (async (url: string | URL) => {
  const id = /resource\/([a-z0-9-]+)\.json/.exec(String(url))?.[1] ?? '';
  return new Response(JSON.stringify(SNAPS[id]?.rows ?? []), { status: 200 });
}) as typeof fetch;

const ver = { level: 'user', source: { kind: 'user', ref: 'synthetic test data sheet' } };
const claim = (key: string, value: number, unit: string) => ({ key, value, unit, verification: ver });
const door = (model: string, w: number, h: number, unit: 'mm' | 'in') => ({
  category: 'doors/exterior-entry',
  manufacturer: 'Synthetic Doors Inc (test)',
  name: `Synthetic entry door ${model}`,
  model,
  specs: [claim('rough-opening-width', w, unit), claim('rough-opening-height', h, unit)],
  verification: ver,
  synthetic: true,
});

d('catalog search', () => {
  let env: Env;
  let c: Client;
  beforeAll(async () => {
    env = await createEnv();
    const u = await addUser(env.db, 'admin');
    c = await new Client(env.app).login(u.email, u.password);
    for (const p of [door('D-36', 38, 82, 'in'), door('D-32', 34, 82, 'in'), door('D-900', 920, 2100, 'mm'), door('D-1200', 1240, 2100, 'mm')]) {
      expect((await c.req('POST', '/api/products', { product: p })).statusCode).toBe(200);
    }
  });
  afterAll(() => env?.close());
  const get = async (qs: string) => c.req('GET', `/api/products?${qs}`);

  it('spec ranges compare across units (inches and millimetres)', async () => {
    const r = (await get('category=doors&spec=rough-opening-width:900..1000:mm')).json();
    // 38 in = 965.2 mm and 920 mm are in range; 34 in = 863.6 mm and 1240 mm are not
    expect(r.map((x: { model: string }) => x.model).sort()).toEqual(['D-36', 'D-900']);
    expect(r.find((x: { model: string }) => x.model === 'D-36').matched['rough-opening-width']).toEqual({ value: 965.2, unit: 'mm' });
    const both = (await get('category=doors&spec=rough-opening-width:..37:in&spec=rough-opening-height:2000..:mm')).json();
    // 34 in = 863.6 mm and 920 mm (36.2 in) are both under 37 in; both are at least 2000 mm tall
    expect(both.map((x: { model: string }) => x.model).sort()).toEqual(['D-32', 'D-900']);
  });

  it('fits=WxH returns products that fit the opening, exact fits first, and never ones that are too large', async () => {
    const r = (await get('category=doors&fits=922x2100')).json(); // D-900 (920 mm) is within tolerance
    const models = r.map((x: { model: string }) => x.model);
    expect(models).not.toContain('D-1200');
    expect(r.every((x: { fit: { status: string } }) => ['fits', 'opening-larger'].includes(x.fit.status))).toBe(true);
    expect(r[0]).toMatchObject({ model: 'D-900', fit: { status: 'fits' } });
    expect(r.slice(1).every((x: { fit: { status: string } }) => x.fit.status === 'opening-larger')).toBe(true);
  });

  it('malformed filters are refused with an explanation', async () => {
    for (const bad of ['spec=width:1..2', 'spec=nonsense:1..2', 'spec=width:..:mm', 'spec=material:1..2', 'spec=airflow-cfm:1..2:mm', 'fits=900by2100']) {
      const r = await get(bad);
      expect(r.statusCode, bad).toBe(400);
    }
  });

  it('imports real dehumidifier, fan and storm-window records and finds them by airflow, duct size and capacity', async () => {
    const es = (await c.req('POST', '/api/suppliers', { name: 'US EPA ENERGY STAR', kind: 'data-source' })).json().id;
    const i = (await c.req('POST', `/api/suppliers/${es}/integrations`, { adapter: 'energystar', settings: { datasets: ['dehumidifiers', 'ventilatingFans', 'ceilingFans', 'stormWindows'], limit: 10 } })).json();
    await c.req('PATCH', `/api/integrations/${i.id}`, { enabled: true, acceptTerms: { version: 'data.energystar.gov open data', permittedUses: ['catalog'] } });
    const r = await runSync(env.db, env.vault, i.id, { fetch: recordedFetch });
    expect(r.errors).toEqual([]);
    expect(r.productsSeen).toBe(23);
    const fans = (await get('category=hvac/ventilation&spec=airflow-cfm:100..&spec=duct-diameter:4..4:in')).json();
    expect(fans.map((x: { model: string }) => x.model).sort()).toEqual(['AK110LS', 'RB110', 'RN110']);
    const dry = (await get('category=appliances/dehumidifiers&spec=water-removal-pints-day:49.5..')).json();
    expect(dry.length).toBeGreaterThan(0);
    for (const x of dry) expect(x.matched['water-removal-pints-day'].value).toBeGreaterThanOrEqual(49.5);
    expect((await get('gtin=846042086905')).json()[0].model).toBe('H50D44W');
    expect((await get('category=windows/storm')).json()).toHaveLength(6);
  });

  it('large datasets are read in pages of 1000 with a per-dataset filter, up to the configured limit', async () => {
    const urls: string[] = [];
    const row = (SNAPS['8dv7-nngq']!.rows[0] as Record<string, string>);
    const paged = (async (url: string | URL) => {
      urls.push(String(url));
      const q = new URL(String(url)).searchParams;
      const offset = Number(q.get('$offset'));
      const n = Math.min(Number(q.get('$limit')), Math.max(0, 2300 - offset));
      // throwaway test database only: one recorded row repeated under distinct test ids and models
      return new Response(JSON.stringify(Array.from({ length: n }, (_, k) => ({ ...row, pd_id: String(900000 + offset + k), model_number: `PAGE-TEST-${offset + k}` }))), { status: 200 });
    }) as typeof fetch;
    const es = (await c.req('POST', '/api/suppliers', { name: 'Paging test source', kind: 'data-source' })).json().id;
    const i = (await c.req('POST', `/api/suppliers/${es}/integrations`, { adapter: 'energystar', settings: { datasets: ['ventilatingFans', 'stormWindows'], limit: 5000, where: { ventilatingFans: "unit_type='Bathroom/Utility Room'" } } })).json();
    await c.req('PATCH', `/api/integrations/${i.id}`, { enabled: true, acceptTerms: { version: 'test', permittedUses: ['catalog'] } });
    const r = await runSync(env.db, env.vault, i.id, { fetch: paged });
    const vent = urls.filter((u) => u.includes('8dv7-nngq'));
    expect(vent.map((u) => new URL(u).searchParams.get('$offset'))).toEqual(['0', '1000', '2000']);
    expect(vent.every((u) => new URL(u).searchParams.get('$where') === "unit_type='Bathroom/Utility Room'")).toBe(true);
    expect(urls.filter((u) => u.includes('qaxz-ikcb')).every((u) => !new URL(u).searchParams.has('$where'))).toBe(true);
    expect(r.productsSeen).toBe(2300 + 2300);
  });

  it('ENERGY STAR preset: administrators only, records who accepted the terms, idempotent, one queued import', async () => {
    const m = await addUser(env.db, 'member');
    const mc = await new Client(env.app).login(m.email, m.password);
    expect((await mc.req('POST', '/api/integrations/presets/energystar', { acceptTerms: true })).statusCode).toBe(403);
    expect((await c.req('POST', '/api/integrations/presets/energystar', {})).statusCode).toBe(400);
    const a = (await c.req('POST', '/api/integrations/presets/energystar', { acceptTerms: true })).json();
    const b = (await c.req('POST', '/api/integrations/presets/energystar', { acceptTerms: true })).json();
    expect(b.integrationId).toBe(a.integrationId);
    expect(a.queued).toBe(true);
    expect(b.queued).toBe(false); // already queued
    const row = (await env.db.query('SELECT i.enabled, i.terms_accepted_by, i.settings, i.refresh_interval_hours, u.role FROM integration i JOIN app_user u ON u.id = i.terms_accepted_by WHERE i.id = $1', [a.integrationId])).rows[0];
    expect(row).toMatchObject({ enabled: true, role: 'admin', refresh_interval_hours: 168 });
    expect(row.settings.datasets).toHaveLength(13);
    expect(row.settings.where.heatPumps).toContain('Mini or Multi Split');
    expect((await env.db.query("SELECT count(*)::int AS n FROM job WHERE kind = 'supplier-sync' AND payload->>'integrationId' = $1", [a.integrationId])).rows[0].n).toBe(1);
  });
});

