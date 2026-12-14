/**
 * ENERGY STAR room air conditioners, downlights, smart thermostats, refrigerators, dishwashers,
 * clothes washers and dryers: REAL records from data.energystar.gov recorded on 2026-12-14
 * (test/sourced/*-2026-12-14.json, with query and retrieval time). Every mapped value is
 * checked against the published field; nothing is added or guessed.
 */
import { describe, expect, it } from 'vitest';
import { ENERGY_STAR_MAPPERS, categoryPaths, isSpecKey, productSchema, type DatasetSnapshot, type Product } from '../src/index.js';
import rac from './sourced/energystar-room-air-conditioners-2026-12-14.json' with { type: 'json' };
import down from './sourced/energystar-downlights-2026-12-14.json' with { type: 'json' };
import stat from './sourced/energystar-smart-thermostats-2026-12-14.json' with { type: 'json' };
import fridge from './sourced/energystar-refrigerators-2026-12-14.json' with { type: 'json' };
import dish from './sourced/energystar-dishwashers-2026-12-14.json' with { type: 'json' };
import washer from './sourced/energystar-clothes-washers-2026-12-14.json' with { type: 'json' };
import dryer from './sourced/energystar-clothes-dryers-2026-12-14.json' with { type: 'json' };

const SETS = {
  roomAirConditioners: rac,
  downlights: down,
  smartThermostats: stat,
  refrigerators: fridge,
  dishwashers: dish,
  clothesWashers: washer,
  clothesDryers: dryer,
} as unknown as Record<keyof typeof ENERGY_STAR_MAPPERS, DatasetSnapshot>;
const mapped = Object.fromEntries(Object.entries(SETS).map(([k, snap]) => [k, snap.rows.map((r) => productSchema.parse(ENERGY_STAR_MAPPERS[k as keyof typeof ENERGY_STAR_MAPPERS].map(r, snap)))])) as Record<string, Product[]>;
const byPd = (k: string, pd: string) => mapped[k]!.find((p) => p.id.endsWith(`-${pd}`))!;
const spec = (p: Product, k: string) => p.specs.find((s) => s.key === k);

describe('ENERGY STAR appliances, lighting and controls: faithful mapping of real records', () => {
  it('each dataset id matches the snapshot it was recorded from', () => {
    for (const [k, snap] of Object.entries(SETS)) expect(ENERGY_STAR_MAPPERS[k as keyof typeof ENERGY_STAR_MAPPERS].id).toBe(snap.dataset.id);
  });

  it('every record validates, is level imported, cites its record, uses a known category and only registered spec keys', () => {
    const cats = new Set<string>(categoryPaths());
    for (const [k, snap] of Object.entries(SETS)) {
      expect(mapped[k]!.length).toBe(snap.rows.length);
      for (const p of mapped[k]!) {
        expect(p.verification.level).toBe('imported');
        expect(p.verification.source.ref).toContain(snap.dataset.id);
        expect(p.verification.source.retrievedAt).toBe(snap.retrievedAt);
        expect(cats.has(p.category)).toBe(true);
        for (const s of p.specs) expect(isSpecKey(s.key) || /-as-published$|^published-upc$|^model-note$/.test(s.key)).toBe(true);
        // no prices come from a certification directory
        expect(JSON.stringify(p)).not.toMatch(/"price"/);
      }
    }
  });

  it('room air conditioner LUBECK 57H-ID0-B12HRFN8BCL0 (pd_id 2453038)', () => {
    const p = byPd('roomAirConditioners', '2453038');
    expect([p.category, p.brand, p.model]).toEqual(['hvac/room-ac', 'LUBECK', '57H-ID0-B12HRFN8BCL0']);
    expect(spec(p, 'cooling-capacity-btuh')?.value).toBe(12000);
    expect(spec(p, 'ceer')?.value).toBe(13.3);
    expect(spec(p, 'width')).toMatchObject({ value: 19.4, unit: 'in' });
    expect(spec(p, 'weight')).toMatchObject({ value: 58, unit: 'lb' });
    expect(spec(p, 'unit-type')?.value).toBe('Window');
  });

  it('downlight SATCO|NUVO S11833R1 (pd_id 3354716): lumens, watts, CRI, can size, UPC as GTIN', () => {
    const p = byPd('downlights', '3354716');
    expect([p.category, p.brand, p.model]).toEqual(['electrical/lighting', 'SATCO|NUVO', 'S11833R1']);
    expect(spec(p, 'light-output-lumens')?.value).toBe(600);
    expect(spec(p, 'input-power-w')?.value).toBe(6.7);
    expect(spec(p, 'cri')?.value).toBe(95);
    expect(spec(p, 'diameter')).toMatchObject({ value: 4, unit: 'in' });
    expect(p.gtins).toEqual(['045923711862']);
  });

  it('smart thermostat ecobee EB-STATE3***-## (pd_id 2295125): a model family, partner as manufacturer, no GTIN', () => {
    const p = byPd('smartThermostats', '2295125');
    expect([p.category, p.manufacturer, p.brand, p.model]).toEqual(['hvac/controls', 'ecobee, Inc.', 'Ecobee', 'EB-STATE3***-##']);
    expect(spec(p, 'communication-method')?.value).toBe('Wi-Fi,Other');
    expect(p.gtins).toEqual([]);
  });

  it('refrigerator Whirlpool WH43S1E (pd_id 2206033): compact, 4.3 cu ft', () => {
    const p = byPd('refrigerators', '2206033');
    expect([p.category, p.brand, p.model]).toEqual(['appliances/kitchen', 'Whirlpool', 'WH43S1E']);
    expect(spec(p, 'capacity')).toMatchObject({ value: 4.3, unit: 'cf' });
    expect(spec(p, 'width')).toMatchObject({ value: 19.9, unit: 'in' });
    expect(spec(p, 'unit-type')?.value).toBe('Compact Refrigerator');
  });

  it('dishwasher Fisher&Paykel DW24UNT4X2 (pd_id 2403644)', () => {
    const p = byPd('dishwashers', '2403644');
    expect(spec(p, 'place-settings')?.value).toBe(15);
    expect(spec(p, 'water-use-gal-cycle')?.value).toBe(3.2);
  });

  it('clothes washer GE GTW490ACJ4WS (pd_id 2300603): an 11-digit UPC is kept as published, not used as a GTIN', () => {
    const p = byPd('clothesWashers', '2300603');
    expect([p.category, p.model]).toEqual(['appliances/laundry', 'GTW490ACJ4WS']);
    expect(spec(p, 'capacity')).toMatchObject({ value: 4.4, unit: 'cf' });
    expect(spec(p, 'imef')?.value).toBe(2.07);
    expect(p.gtins).toEqual([]);
    expect(spec(p, 'published-upc')?.value).toBe('84691815884');
  });

  it('gas dryer LG DLGX3371* (pd_id 2216961): fuel, CEF, several UPCs for a family kept as published', () => {
    const p = byPd('clothesDryers', '2216961');
    expect(spec(p, 'fuel')?.value).toBe('Gas');
    expect(spec(p, 'cef')?.value).toBe(3.49);
    expect(spec(p, 'capacity')).toMatchObject({ value: 7.4, unit: 'cf' });
    expect(p.gtins).toEqual([]);
    expect(p.specs.filter((s) => s.key === 'published-upc').map((s) => s.value)).toEqual(['048231014076', '048231014106', '048231014816']);
  });
});
