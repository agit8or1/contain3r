/** Foundations compared by the drawing and the site entries (directive R1 2026-12-27, phase 13). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design, type FoundationSystem, type SiteConditions } from '@contain3r/model/v4';
import { foundationOptions } from '../src/index.js';

const NOW = new Date(0);
const at = (c: Record<string, string | number>, d: Design = sampleDesign('courtyard-six', NOW)!) => {
  const conditions = Object.fromEntries(Object.entries(c).map(([k, value]) => [k, { value, source: 'own' }])) as SiteConditions;
  const r = foundationOptions({ ...d, conditions })!;
  return { ...r, of: (s: FoundationSystem) => r.options.find((o) => o.system === s)! };
};
const says = (o: { points: { tone: string; text: string }[] }, tone: string, re: RegExp) => o.points.some((p) => p.tone === tone && re.test(p.text));

describe('foundations side by side', () => {
  it('names what is not known, and invents nothing about it', () => {
    const r = at({});
    expect(r.options).toHaveLength(5);
    expect(r.missing).toContain('soil');
    for (const o of r.options) expect(o.points.map((p) => p.text).join(' ')).not.toMatch(/freezes|falls about|Flood|NaN|undefined/);
    expect(at({ soil: 'Clay' }).missing).not.toContain('soil');
  });
  it('a slope: the fall over the home, against a slab, for single supports', () => {
    const r = at({ slopePct: 10 });
    expect(says(r.of('slab'), 'against', /falls about/)).toBe(true);
    expect(says(r.of('piers'), 'fits', /falls about/)).toBe(true);
    expect(at({ slopePct: 0 }).of('slab').points.some((p) => /falls/.test(p.text))).toBe(false);
  });
  it('flood water above the ground, and zones with waves', () => {
    const r = at({ gradeFt: 10, floodFt: 13, floodZone: 'VE' });
    expect(says(r.of('slab'), 'against', /3'-0" above the ground/)).toBe(true);
    expect(says(r.of('piles'), 'fits', /waves/)).toBe(true);
    expect(says(r.of('continuous-footing'), 'against', /waves/)).toBe(true);
    for (const z of ['X', 'AE', 'Very low', 'none']) expect(at({ floodZone: z }).options.some((o) => o.points.some((p) => /waves/.test(p.text))), z).toBe(false);
    expect(at({ gradeFt: 13, floodFt: 10 }).options.some((o) => o.points.some((p) => /Flood/.test(p.text)))).toBe(false);
  });
  it('counts from the drawing; a price only where a rate is on record', () => {
    const r = at({});
    expect(r.of('piers').amount).toMatch(/^\d+ supports$/);
    expect(r.of('piers').dollars!.low).toBeLessThan(r.of('piers').dollars!.high);
    expect(r.of('piles').dollars).toBeNull();
  });
  it('every sample gives five kinds, in metric words where the design is metric, and never calls one approved', () => {
    for (const { id } of SAMPLE_DESIGNS) {
      const d = sampleDesign(id, NOW)!;
      const r = foundationOptions({ ...d, units: 'metric', conditions: { slopePct: { value: 4, source: 'own' } } });
      if (!r) continue;
      const text = JSON.stringify(r.options);
      expect(text, id).not.toMatch(/sq ft|NaN|undefined|approved|recommended/);
      expect(r.options).toHaveLength(5);
    }
  });
});
