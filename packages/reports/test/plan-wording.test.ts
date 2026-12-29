/** What the plans say of what they are not: no system passes for engineered, sized, certified or complete. */
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, designSnapshot, withElectrical, withHvac } from '@contain3r/engine';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import type { Sheet } from '@contain3r/render2d';
import { costSections } from '../src/costs.js';
import { BUILD_PLAN_PARTS, buildPlans, planCost } from '../src/index.js';

const plans = (d: Design) =>
  buildPlans({ project: { name: d.name, revision: 1, appVersion: 'test' }, at: new Date('2026-12-29T00:00:00Z'), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms });
const words = (s: Sheet) => s.prims.flatMap((p) => (p.t === 'text' ? [p.text] : [])).join(' ');
const without = (d: Design, kinds: readonly string[]): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !kinds.includes(e.kind))) });
const home = sampleDesign('demonstration-home', new Date(0))!;
const full = plans(withHvac(withElectrical(home)));
const text = (r: typeof full) => JSON.stringify(r.doc.sections);

describe('what the plans say of what they are not', () => {
  it('electrical, plumbing and heating are preliminary, in the text and on every sheet of them', () => {
    for (const [part, letter] of [['electrical', 'E'], ['plumbing', 'P'], ['hvac', 'M']] as const) {
      const s = full.doc.sections.find((x) => x.heading === BUILD_PLAN_PARTS[part])!;
      expect(s.paragraphs!.join(' '), part).toMatch(/preliminary/i);
      const sheets = [...full.sheets.values()].map(words).filter((t) => new RegExp(`(^| )${letter}-\\d{3}( |$)`).test(t));
      expect(sheets.length, part).toBeGreaterThan(0);
      for (const t of sheets) expect(t, part).toMatch(/preliminary/i);
    }
  });
  it('no electrical load, breaker or service is called worked out', () => {
    expect(text(full)).toMatch(/This is not a load calculation/);
    expect(full.doc.sections.find((s) => s.heading === BUILD_PLAN_PARTS.electrical)!.paragraphs!.join(' ')).toMatch(/licensed electrician/i);
  });
  it('heating names the calculations that were not made, and who makes them', () => {
    expect(text(full)).toMatch(/No load is worked out and no unit is sized: that is ACCA Manual J and Manual S work, and Manual D for ducts, by the contractor/);
  });
  it('nothing claims a certified, approved or compliant result', () => {
    const claim = /\b(is|are|has been|have been) (energy[- ])?(certified|code[- ]compliant|approved for construction|ready for construction)\b|\bENERGY STAR (certified )?home\b|\bmeets the energy code\b/i;
    for (const { id } of SAMPLE_DESIGNS.filter((_, i) => i % 6 === 0)) {
      const r = plans(withHvac(withElectrical(sampleDesign(id, new Date(0))!)));
      expect(text(r).match(claim)?.[0], id).toBeUndefined();
      for (const [ref, s] of r.sheets) expect(words(s).match(claim)?.[0], `${id} ${ref}`).toBeUndefined();
    }
  });
});

describe('a system that is not laid out', () => {
  const bare = without(home, ['device']);
  const dry = without(bare, ['furniture']);
  it('has a notice with the way to add it, and no sheet', () => {
    const r = plans(dry);
    for (const [part, letter, says] of [
      ['electrical', 'E', /no outlets, switches or lights\. Lay them out/],
      ['hvac', 'M', /no heating, cooling or fans\. Lay them out/],
      ['plumbing', 'P', /no fixtures that need water or a drain/],
    ] as const) {
      const s = r.doc.sections.filter((x) => x.heading === BUILD_PLAN_PARTS[part]);
      expect(s.length, part).toBe(1);
      expect(s[0]!.paragraphs!.join(' ')).toMatch(says);
      expect(s[0]!.figures ?? [], part).toEqual([]);
      expect([...r.sheets.values()].map(words).filter((t) => new RegExp(`(^| )${letter}-\\d{3}( |$)`).test(t)), part).toEqual([]);
    }
  });
  it('supports nobody has chosen are called assumed, on their sheet too', () => {
    const r = plans({ ...home, foundation: undefined } as unknown as Design);
    expect(JSON.stringify(r.doc.sections.find((x) => x.heading === BUILD_PLAN_PARTS.foundation))).toMatch(/assumed/i);
    const sheets = [...r.sheets].filter(([ref]) => /foundation/i.test(ref));
    expect(sheets.length).toBeGreaterThan(0);
    for (const [ref, x] of sheets) expect(words(x), ref).toMatch(/assumed/i);
  });
});

describe('cost for each square foot', () => {
  it('gross is the outline of every floor, finished the floor between the finishes, and both are printed', () => {
    for (const id of ['demonstration-home', 'two-bedroom', 'three-storey']) {
      const d = sampleDesign(id, new Date(0))!;
      const c = planCost(d);
      const { total } = designSnapshot(d);
      expect(c.grossSf, id).toBeCloseTo(total.grossMm2 / 92903.04, 3);
      expect(c.grossSf, id).toBeGreaterThan(c.finishedSf);
      const said = JSON.stringify(costSections(c, null, 'Cost'));
      const [, gross, sf, finished, finishedSf] = said.match(/about \$([\d,]+) per square foot of gross floor area \(([\d,]+) sq ft\), or \$([\d,]+) per square foot of finished floor \(([\d,]+) sq ft\)/)!.map((x) => Number(x.replace(/,/g, '')));
      expect(sf, id).toBe(Math.round(c.grossSf));
      expect(finishedSf, id).toBe(Math.round(c.finishedSf));
      expect(gross, id).toBeLessThan(finished!);
      // as printed, rounded, it is still the total over the floor
      expect(Math.abs(gross! / (c.totalCents / 100 / c.grossSf) - 1), id).toBeLessThan(0.05);
    }
  });
});
