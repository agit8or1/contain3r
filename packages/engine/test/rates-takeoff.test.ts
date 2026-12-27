/**
 * Rate library on a real takeoff (construction estimating milestone 4): the §19 passage cut by
 * plasma, priced by the project's own rates. Rates and production figures are SYNTHETIC test
 * inputs, not market rates; every value is worked by hand.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, rateSummary, type Design, type RateLine } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '../src/index.js';

const FT = 304.8;
const NOW = new Date('2026-12-18T12:00:00Z');
function passage(): Design {
  const d = emptyDesign('pair', NOW);
  d.entities.a = { id: 'a', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
  d.entities.j = { id: 'j', kind: 'join', levelId: 'ground', a: 'a', b: 'b', status: 'preliminary-engineering', removal: { offsetMm: 6096 - 6 * FT, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT } };
  d.takeoff = { slots: { 'cut.method': 'cut.plasma' }, overrides: { 'cut.plasma': { cut_lfph: 10, tipLife_lf: 40, grind_lfph: 20, discLife_lf: 50, panelWeight_psf: 2, crewSize: 2, handling_hr: 0.5 } } };
  return d;
}
const R = (id: string, r: Omit<RateLine, 'id' | 'diy' | 'include' | 'priceClass'>): RateLine => ({ id, diy: false, include: true, priceClass: 'estimate', ...r });

describe('rates on the plasma-cut passage', () => {
  const t = computeTakeoffV2(passage());
  const rates = {
    l: R('l', { category: 'labour', unit: 'hr', hourBasis: 'labour-hour', items: ['labor.steel-cutting', 'labor.edge-grinding', 'labor.panel-handling'], rateCents: 6_000 }),
    e: R('e', { category: 'equipment', unit: 'hr', items: ['equipment.plasma-cutter'], rateCents: 2_500 }),
    s: R('s', { category: 'disposal', unit: 'lb', items: ['disposal.steel-scrap'], rateCents: 10 }),
  };
  const s = rateSummary(rates, t.items, { approved: [] });

  it('labour (16 cutting + 8 grinding + 1 handling) = 25 labour-hours × $60 = $1,500', () => {
    expect(s.lines.find((l) => l.id === 'l')).toMatchObject({ quantity: 25, costCents: 150_000 });
  });
  it('plasma cutter 8 hr × $25 = $200; disposal 192 sf × 2 lb/sf = 384 lb × $0.10 = $38.40', () => {
    expect(s.equipmentCents).toBe(20_000);
    expect(s.otherCents).toBe(3_840);
  });
  it('crew-hours 8 + 4 = 12 and labour-hours 25 kept apart; every hour is priced', () => {
    expect(s.hours.crew).toBe(12);
    expect(s.hours.labour).toBe(25);
    expect(s.hours.equipment).toBe(8);
    expect(s.unpricedHours).toEqual([]);
  });
  it('installed total of the fabrication trade = $1,500 + $200 + $38.40 = $1,738.40', () => {
    expect(s.byTrade.find((x) => x.key === 'fabrication')!.installedCents).toBe(173_840);
  });
});
