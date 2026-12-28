/** A closed crawlspace on continuous footings (directive 2026-12-27 part 2, section 13.2): amounts worked out by hand. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, starterFoundation, validateDesign, type Design, type FoundationDesign } from '@contain3r/model/v4';
import { compileFoundation, computeTakeoffV2, foundationWarnings } from '../src/index.js';

const home = (more: Partial<FoundationDesign>): Design => {
  const d = emptyDesign('crawl');
  d.entities.a = { id: 'a', levelId: d.levels[0]!.id, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.foundation = { ...starterFoundation(), system: 'continuous-footing', ...more };
  return d;
};
const qty = (d: Design, key: string) => computeTakeoffV2(d).items.find((i) => i.itemKey === key)?.required;
const closed = { enclosed: true, wallHeightIn: 24, wallThicknessIn: 8, vents: 8, accesses: 1 };

describe('crawlspace', () => {
  it('walls along the outline, vents and ways in are counted', () => {
    const d = home({ crawlspace: closed });
    // 40 ft high cube: 12,192 x 2,438 mm outside, so 29,260 mm round
    const outline = (2 * (12192 + 2438)) / 304.8;
    expect(qty(d, 'foundation.crawlspace-wall-area')).toBeCloseTo(outline * 2, 1);
    expect(qty(d, 'foundation.crawlspace-wall-concrete')).toBeCloseTo((outline * 2 * 8) / 12 / 27, 2);
    expect(qty(d, 'foundation.crawlspace-vent')).toBe(8);
    expect(qty(d, 'foundation.crawlspace-access')).toBe(1);
    const v = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(v.ok && v.design.foundation?.crawlspace).toEqual(closed);
  });
  it('belongs to continuous footings only, and not while it is open', () => {
    const keys = (f: Partial<FoundationDesign>) => compileFoundation(home(f).foundation!).lines.filter((l) => /crawlspace/.test(l.item)).length;
    expect(keys({ crawlspace: closed, system: 'piers' })).toBe(0);
    expect(keys({ crawlspace: { ...closed, enclosed: false } })).toBe(0);
    expect(keys({})).toBe(0);
  });
  it('one without a way in is a warning; sizes are never made up', () => {
    const d = home({ crawlspace: { enclosed: true } });
    expect(foundationWarnings(d).filter((w) => w.code === 'crawlspace').map((w) => w.severity)).toEqual(['warning', 'info']);
    expect(foundationWarnings(home({ crawlspace: closed })).some((w) => w.code === 'crawlspace')).toBe(false);
    const a = compileFoundation(d.foundation!);
    expect(a.params.cw_h_in!.value).toBeNull();
  });
});
