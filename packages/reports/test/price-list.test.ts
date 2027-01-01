/** Prices collected for a place. Jacksonville is a test profile here, with SYNTHETIC prices; no other file names them. */
import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { parseDesignFile, pickPrice, priceAge, priceConflicts, reachOf, sampleDesign, serializeDesignV4, type Design, type PriceNote } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { planCost } from '../src/costs.js';
import { deliveryRate } from '../src/cost-averages.js';
import { PRICE_LINES, priceTemplate, readPriceJson, readPriceRows, readXlsxRows } from '../src/costing/price-list.js';
import { toCsv } from '../src/docx.js';

const HEAD = ['Key', 'Price', 'Unit', 'Supplier', 'Date', 'Includes', 'Place', 'From quantity', 'Tax %', 'Delivery', 'Quote'];
const JAX = 'Jacksonville, Duval County, FL 32202';
const at = (place: string): Design['conditions'] => ({ location: { value: place, source: 'own' } });
const base = withHvac(withElectrical(sampleDesign('two-bedroom', new Date(0))!));
const home = (prices: PriceNote[], place = JAX): Design => ({ ...base, conditions: at(place), costing: { prices } });
const note = (x: Partial<PriceNote>): PriceNote => ({ key: 'plan.finBoardWall', cents: 300, unit: 'sf', supplier: 'A', date: '2026-12-01', includes: 'installed', ...x });
const row = (d: Design, k = 'plan.finBoardWall') => planCost(d).rows.find((r) => r.key === k)!;

describe('a price list', () => {
  it('reads what is right and names each row that is not', () => {
    const r = readPriceRows([HEAD,
      ['plan.finBoardWall', '$1,003.25', 'sq ft', 'Board Co', '2026-12-01', 'installed', 'FL', '', '7.5', '120', 'yes'],
      ['plan.nothing', '1', 'sf', 'x', '2026-12-01', 'installed'], ['plan.finBoardWall', '1', 'each', 'x', '2026-12-01', 'installed'],
      ['plan.finBoardWall', '-4', 'sf', 'x', '2026-12-01', 'installed'], ['plan.finBoardWall', '4', 'sf', 'x', '2026-02-31', 'installed'], ['plan.finBoardWall', '4', 'sf', 'x', '2026-12-01', 'maybe'],
      ['', '', ''], ['plan.finBoardWall', '', 'sf']]);
    expect(r.notes).toEqual([{ key: 'plan.finBoardWall', cents: 100_325, unit: 'sf', supplier: 'Board Co', date: '2026-12-01', includes: 'installed', place: 'FL', taxBp: 750, deliveryCents: 12_000, quote: true }]);
    expect(r.errors.map((e) => e.row)).toEqual([3, 4, 5, 6, 7]);
    expect(readPriceRows([['Price']]).errors[0]!.message).toMatch(/no column for “key”/);
  });
  it('reads the same from JSON and from Excel, with its dates', () => {
    const want = [note({ supplier: 'B & Sons', cents: 325 })];
    expect(readPriceJson(JSON.stringify({ prices: [{ key: 'plan.finBoardWall', price: 3.25, unit: 'sf', supplier: 'B & Sons', date: '2026-12-01', includes: 'installed' }] })).notes).toEqual(want);
    for (const bad of ['{', '{}', '[1]', 'null']) expect(readPriceJson(bad).errors).toHaveLength(1);
    const s = (i: number, r: string) => `<c r="${r}" t="s"><v>${i}</v></c>`;
    const words = ['Key', 'Price', 'Unit', 'Supplier', 'Date', 'Includes', 'plan.finBoardWall', 'sf', 'B &amp; Sons', 'installed'];
    const xlsx = zipSync({
      'xl/sharedStrings.xml': strToU8(`<sst>${words.map((w) => `<si><t xml:space="preserve">${w}</t></si>`).join('')}</sst>`),
      'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData><row r="1">${[0, 1, 2, 3, 4, 5].map((i) => s(i, `${'ABCDEF'[i]}1`)).join('')}</row><row r="3">${s(6, 'A3')}<c r="B3"><f>1+2.25</f><v>3.25</v></c>${s(7, 'C3')}${s(8, 'D3')}<c r="E3" s="4"><v>46357</v></c>${s(9, 'F3')}</row></sheetData></worksheet>`),
    });
    expect(readPriceRows(readXlsxRows(xlsx)).notes).toEqual(want);
  });
  it('gives a list to fill in that no spreadsheet runs, and that is read back once filled in', () => {
    const c = planCost(base);
    const t = priceTemplate(c.rows);
    expect(t.rows.length).toBeGreaterThan(20);
    const lines = toCsv({ ...t, rows: [...t.rows.slice(0, 1), ['plan.toilet', '=1+1', 1, 'ea', ...t.rows[0]!.slice(4)]] }).split('\r\n');
    expect(lines[2]).toContain("'=1+1");
    expect(readPriceRows(lines.slice(0, 2).map((l) => l.split(','))).errors, 'no price yet is no mistake').toEqual([]);
    expect(PRICE_LINES.some((x) => x.key === 'plan.sumTax')).toBe(false);
  });
});
describe('which price is used', () => {
  it('reach: the town, its state, the country, and somewhere else', () => {
    const reach = (p?: string) => reachOf(p, JAX);
    expect([reach('Jacksonville, Florida'), reach('32202'), reach('Duval County'), reach('FL'), reach('Florida'), reach(), reach('US')]).toEqual(['local', 'local', 'local', 'state', 'state', 'nation', 'nation']);
    expect([reach('Jacksonville, NC'), reach('Miami, FL'), reach('GA')]).toEqual(['elsewhere', 'elsewhere', 'elsewhere']);
    expect(reachOf('New York', 'New York, NY')).toBe('state');
    expect(reachOf('FL', undefined)).toBe('elsewhere');
  });
  it('a quote, then the nearest, then the newest, then the step for the quantity', () => {
    const want = { key: 'plan.finBoardWall', unit: 'sf', quantity: 500, includes: ['installed'] as const };
    const pick = (...n: PriceNote[]) => pickPrice(n, want, JAX)?.supplier;
    expect(pick(note({ supplier: 'nation', date: '2026-12-30' }), note({ supplier: 'state', place: 'FL' }), note({ supplier: 'town', place: '32202', date: '2025-01-01' }))).toBe('town');
    expect(pick(note({ supplier: 'town', place: '32202' }), note({ supplier: 'quote', quote: true }))).toBe('quote');
    expect(pick(note({ supplier: 'few' }), note({ supplier: 'many', from: 400 }), note({ supplier: 'more', from: 600 }))).toBe('many');
    expect(pick(note({ includes: 'material' }), note({ unit: 'lf' }), note({ place: 'GA' }))).toBeUndefined();
  });
  it('goes into the estimate with its tax and delivery, only where it holds, and behind an amount typed in', () => {
    const was = row(base);
    const got = row(home([note({ place: 'FL', taxBp: 750, deliveryCents: 10_000 })]));
    expect(got).toMatchObject({ own: true, cents: Math.round(was.quantity * 300 * 1.075) + 10_000, lowCents: got.cents });
    expect(got.source).toMatch(/price of A, 2026-12-01, for this state; with 7\.5% tax; with \$100 delivery/);
    expect(row(home([note({ place: 'FL' })], 'Atlanta, GA'))).toEqual({ ...was });
    const typed = home([note({})]);
    typed.allowances = { ...typed.allowances, 'plan.finBoardWall': { label: 'x', unit: 'sf', rateCents: 777, source: 'user' } };
    expect(row(typed).rateCents).toBe(777);
  });
  it('a price of the material alone is used only for the owner’s own work', () => {
    const d = home([note({ includes: 'material', cents: 60 })]);
    expect(row(d).own).toBe(false);
    const own = row({ ...d, costing: { ...d.costing, way: 'mostly' } });
    expect(own).toMatchObject({ self: true, rateCents: 60, method: 'material' });
  });
  it('old, expired and differing prices are said', () => {
    expect(priceAge(note({ date: '2025-06-01' }), '2027-01-01')).toMatchObject({ old: true, expired: false });
    expect(priceAge(note({ date: '2026-12-01', expires: '2026-12-31' }), '2027-01-01')).toMatchObject({ old: false, expired: true });
    expect(priceAge(note({}), '2027-01-01', 10).old).toBe(true);
    expect(priceConflicts([note({}), note({ supplier: 'B', cents: 400 })], JAX)).toHaveLength(1);
    expect(priceConflicts([note({}), note({ supplier: 'B', cents: 370 }), note({ supplier: 'C', cents: 900, place: 'GA' })], JAX)).toEqual([]);
  });
  it('the way to the depot, and an index for materials alone', () => {
    const d = (c: Design['conditions']) => ({ ...base, conditions: c });
    expect(row(d({ depotMi: { value: 30, source: 'own' } }), 'plan.delivery').rateCents).toBe(55_000);
    expect(deliveryRate(400)).toEqual({ low: 800, mid: 1500, high: 2000 });
    for (let m = 1; m < 3000; m += 7) { const [a, b] = [deliveryRate(m), deliveryRate(m + 7)]; expect(a.low <= a.mid && a.mid <= a.high && a.mid <= b.mid, String(m)).toBe(true); }
    const dear = d({ materialPct: { value: 120, source: 'own' } });
    expect(row(dear, 'plan.fridge').cents).toBe(Math.round(row(base, 'plan.fridge').cents * 1.2));
    expect(row(dear).cents).toBe(row(base).cents);
  });
  it('is kept in the file; one that cannot be read does not take the others with it', () => {
    const d = home([note({}), note({ supplier: 'B' })]);
    const back = parseDesignFile(serializeDesignV4(d));
    expect(back.ok && back.design.costing).toEqual(d.costing);
    const file = JSON.parse(serializeDesignV4(d));
    const root = file.design ?? file;
    root.costing = { ...root.costing, level: 'golden', way: 'mostly', scopes: { waste: { say: 'sum', cents: 5 }, land: { say: 'sum' } } };
    root.costing.prices[0].cents = -1;
    const r = parseDesignFile(JSON.stringify(file));
    expect(r.ok && r.design.costing).toEqual({ way: 'mostly', prices: [note({ supplier: 'B' })], scopes: { waste: { say: 'sum', cents: 5 } } });
  });
});
