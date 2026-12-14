/**
 * Pure helpers of the browser pricing screens (apps/web/src/ui/Pricing.tsx): price-file column
 * guessing, the lowest current price per sell unit in a comparison (prices of different sell
 * units are never ranked together), and how date inputs become instants. All data SYNTHETIC.
 */
import { describe, expect, it } from 'vitest';
import { dayToIso, endOfDayIso, guessMapping, lowestBySellUnit } from '../../apps/web/src/ui/Pricing';

describe('price-file column guessing', () => {
  it('finds common supplier headers and leaves unknown ones unmapped', () => {
    const g = guessMapping('Item #,Description,Net Price,Effective,Valid Thru,ZIP Code\r\nA-1,"Thing, big",1.00,2026-12-01,2027-01-01,32202\n');
    expect(g.header).toEqual(['Item #', 'Description', 'Net Price', 'Effective', 'Valid Thru', 'ZIP Code']);
    expect(g.mapping).toEqual({ sku: 'Item #', price: 'Net Price', effectiveDate: 'Effective', expires: 'Valid Thru', zip: 'ZIP Code' });
  });
  it('maps nothing it cannot recognise (the user chooses)', () => {
    expect(guessMapping('Foo,Bar\n1,2').mapping).toEqual({});
    expect(guessMapping('').header).toEqual([]);
  });
  it('reads quoted headers with commas', () => {
    expect(guessMapping('"SKU","Price, each"\nX,1').header).toEqual(['SKU', 'Price, each']);
  });
});

const offer = (supplierName: string, unit: string, cents: number | null) => ({
  supplierName,
  offer: { sellUnit: { unit } },
  price: cents === null ? null : { observation: { packPriceCents: cents }, description: { label: 'Dated supplier quote' } },
});

describe('lowest current price per sell unit', () => {
  it('keeps the cheapest priced offer for each unit and ignores unpriced offers', () => {
    const low = lowestBySellUnit([offer('A', 'ea', 31240), offer('B', 'ea', 29900), offer('C', 'ea', null), offer('D', 'box', 100000)]);
    expect([...low.keys()].sort()).toEqual(['box', 'ea']);
    expect(low.get('ea')!.supplierName).toBe('B');
    expect(low.get('box')!.supplierName).toBe('D');
  });
  it('is empty when nothing is priced ("No price")', () => {
    expect(lowestBySellUnit([offer('A', 'ea', null)]).size).toBe(0);
    expect(lowestBySellUnit([]).size).toBe(0);
  });
});

describe('date inputs', () => {
  it('a past day is local noon of that day; valid-until is the end of the local day', () => {
    const d = new Date(dayToIso('2026-03-10'));
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 10, 12]);
    const e = new Date(endOfDayIso('2026-03-10'));
    expect([e.getDate(), e.getHours(), e.getMinutes()]).toEqual([10, 23, 59]);
  });
  it('today is "now", so a price entered today is current immediately', () => {
    const t = new Date().toLocaleDateString('en-CA');
    expect(Math.abs(Date.parse(dayToIso(t)) - Date.now())).toBeLessThan(5000);
  });
});
