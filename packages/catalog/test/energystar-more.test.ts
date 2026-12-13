/**
 * ENERGY STAR dehumidifiers, ventilating fans, ceiling fans and storm windows: REAL records from
 * data.energystar.gov recorded on 2026-12-13 (test/sourced/*.json, with query and retrieval time).
 * Each mapped value is checked against the published field; nothing is added or guessed.
 */
import { describe, expect, it } from 'vitest';
import { isoDate, publishedText, fromEnergyStarHeatPump, fromEnergyStarCeilingFan, fromEnergyStarDehumidifier, fromEnergyStarStormWindow, fromEnergyStarVentilatingFan, productSchema, type DatasetSnapshot, type Product } from '../src/index.js';
import dehum from './sourced/energystar-dehumidifiers-2026-12-13.json' with { type: 'json' };
import vent from './sourced/energystar-ventilating-fans-2026-12-13.json' with { type: 'json' };
import ceiling from './sourced/energystar-ceiling-fans-2026-12-13.json' with { type: 'json' };
import storm from './sourced/energystar-storm-windows-2026-12-13.json' with { type: 'json' };

const snaps = { dehum, vent, ceiling, storm } as unknown as Record<string, DatasetSnapshot>;
const map = <T,>(s: DatasetSnapshot, f: (r: Record<string, string>, s: DatasetSnapshot) => T) => s.rows.map((r) => productSchema.parse(f(r, s)));
const D = map(snaps.dehum!, fromEnergyStarDehumidifier);
const V = map(snaps.vent!, fromEnergyStarVentilatingFan);
const C = map(snaps.ceiling!, fromEnergyStarCeilingFan);
const S = map(snaps.storm!, fromEnergyStarStormWindow);
const spec = (p: Product, k: string) => p.specs.find((s) => s.key === k);

describe('more ENERGY STAR datasets: faithful mapping of real records', () => {
  it('every record validates, is level imported, and cites its dataset record', () => {
    for (const [list, snap] of [[D, snaps.dehum], [V, snaps.vent], [C, snaps.ceiling], [S, snaps.storm]] as const) {
      expect(list.length).toBe(snap!.rows.length);
      for (const p of list) {
        expect(p.verification.level).toBe('imported');
        expect(p.verification.source.ref).toContain(snap!.dataset.id);
        expect(p.verification.source.retrievedAt).toBe(snap!.retrievedAt);
        expect(p.id).toMatch(new RegExp(`^es-${snap!.dataset.id}-\\d+$`));
      }
    }
  });

  it('dehumidifier TCL H50D44W (pd_id 3994427): capacity, IEF and its single UPC as GTIN', () => {
    const p = D.find((x) => x.id.endsWith('-3994427'))!;
    expect([p.category, p.brand, p.model]).toEqual(['appliances/dehumidifiers', 'TCL', 'H50D44W']);
    expect(spec(p, 'water-removal-pints-day')?.value).toBe(49.66);
    expect(spec(p, 'integrated-energy-factor')?.value).toBe(2.01);
    expect(p.gtins).toEqual(['846042086905']);
  });

  it('bath fan Air King AK110LS (pd_id 2248779): airflow, sones and a parsed 4-inch duct', () => {
    const p = V.find((x) => x.id.endsWith('-2248779'))!;
    expect([p.category, p.brand, p.model]).toEqual(['hvac/ventilation', 'Air King', 'AK110LS']);
    expect(spec(p, 'airflow-cfm')?.value).toBe(110);
    expect(spec(p, 'sound-sones')?.value).toBe(1.3);
    expect(spec(p, 'duct-diameter')).toMatchObject({ value: 4, unit: 'in' });
  });

  it('a duct size in another wording is kept as published text, never guessed', () => {
    const p = productSchema.parse(fromEnergyStarVentilatingFan({ pd_id: '9', brand_name: 'X', model_number: 'M', duct_size: '3.25 x 10 inch rectangular' }, snaps.vent!));
    expect(spec(p, 'duct-diameter')).toBeUndefined();
    expect(spec(p, 'duct-diameter-as-published')?.value).toBe('3.25 x 10 inch rectangular');
  });

  it('ceiling fan Fanimation FPD8159*** (pd_id 2323027): model family, 84 in diameter, no GTIN', () => {
    const p = C.find((x) => x.id.endsWith('-2323027'))!;
    expect(p.category).toBe('electrical/ceiling-fans');
    expect(spec(p, 'diameter')).toMatchObject({ value: 84, unit: 'in' });
    expect(p.gtins).toEqual([]);
  });

  it('storm window QUANTAPANEL (pd_id 2344314): Southern rating, emissivity 0.17, no invented size', () => {
    const p = S.find((x) => x.id.endsWith('-2344314'))!;
    expect(p.category).toBe('windows/storm');
    expect(spec(p, 'climate-rating')?.value).toBe('Southern');
    expect(spec(p, 'emissivity')?.value).toBe(0.17);
    expect(p.certifications[0]!.validFrom).toBe(snaps.storm!.rows[0]!.date_certified!.split('/').reduce((_, __, ___, [mo, d, y]) => `${y}-${mo!.padStart(2, '0')}-${d!.padStart(2, '0')}`, ''));
    for (const k of ['width', 'height', 'rough-opening-width', 'rough-opening-height']) expect(spec(p, k)).toBeUndefined();
  });

  it('certification dates: ISO and M/D/YYYY both read; anything else is left out', () => {
    expect(isoDate('2025-03-27T00:00:00.000')).toBe('2025-03-27');
    expect(isoDate('10/7/2019')).toBe('2019-10-07');
    expect(isoDate('Oct 2019')).toBeNull();
  });

  it('real edge cases from the live import: a list of indoor heads and a 2,085-character model note', () => {
    // pd_id 3844957 lists 12 compatible indoor units for outdoor unit CU-4Z24BBUC
    const hp = productSchema.parse(fromEnergyStarHeatPump({ pd_id: '3844957', product_type: 'HP - Mini or Multi Split', model_number: 'CU-4Z24BBUC', indoor_unit_model_number: 'CS-MXZ5AKUA, CS-MXZ7AKUA, CS-XZ9AKUAW, CS-XZ12AKUAW, CS-XZ15AKUAW, CS-XZ18AKUAW, CS-XZ24AKUAW, CS-Z9AKUAW, CS-Z12AKUAW, CS-Z15AKUAW, CS-Z18AKUAW, CS-Z24AKUAW', outdoor_unit_brand_name: 'Panasonic' }, snaps.vent!));
    expect(hp.model).toBe('CU-4Z24BBUC');
    expect(spec(hp, 'indoor-model')?.value).toContain('CS-Z24AKUAW');
    expect(hp.name).toContain('compatible indoor units listed');
    const long = 'ADC523CL; '.repeat(209);
    const t = publishedText(long);
    expect(t.length).toBeLessThanOrEqual(500);
    expect(t).toMatch(/more characters: see the source record\)$/);
    expect(long.startsWith(t.split(' …')[0]!)).toBe(true);
    expect(publishedText('short')).toBe('short');
  });

  it('several UPCs on one listing are kept as published claims, not identity', () => {
    const p = productSchema.parse(fromEnergyStarDehumidifier({ pd_id: '8', brand_name: 'B', model_number: 'M1', upc: '846042086905;840206120238' }, snaps.dehum!));
    expect(p.gtins).toEqual([]);
    expect(p.specs.filter((s) => s.key === 'published-upc').map((s) => s.value)).toEqual(['846042086905', '840206120238']);
  });
});
