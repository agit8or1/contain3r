/** Shade on the glass, worked by hand (directive 2026-12-27, section 24). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, SampleBuilder, sampleDesign, type Design } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';
import { glassShade, shadeSection } from '../src/checks/shade.js';
import { floorOf } from '../src/sheetparts.js';

const home = (more?: (b: SampleBuilder) => void): Design => {
  const b = new SampleBuilder('Shade', ['Ground'], new Date(0));
  b.box('a', 0, '40hc', 0, 0, 'A');
  b.opening('a', 'S', 0, 'window');
  more?.(b);
  return b.d;
};
const only = (d: Design) => { const s = glassShade(d, designFacts(d)); expect(s).toHaveLength(1); return s[0]!; };
const deg = (rise: number, run: number) => (Math.atan(rise / run) * 180) / Math.PI;

describe('one window in a south wall', () => {
  it('sees open sky when nothing is there', () => expect(only(home())).toMatchObject({ opposite: null, over: null }));
  it('a container 6 m away: the angle to its top from the middle of the window', () => {
    const d = home((b) => b.box('b', 0, '40hc', 0, 6000 + 2438, 'B'));
    const { o, opposite } = only(d);
    const box = Object.values(d.entities).find((e) => e.kind === 'container')!;
    const mid = floorOf(box as never) + o.o.sillMm + o.o.heightMm / 2;
    expect(opposite!.farMm).toBeCloseTo(6000, 0);
    expect(opposite!.deg).toBeCloseTo(deg(2896 - mid, 6000), 1);
    // to the side of the window it is not opposite
    expect(only(home((b) => b.box('b', 0, '20hc', 9500, 6000 + 2438, 'B'))).opposite).toBeNull();
  });
  it('a roof 2 m out: the whole window is in shade from the angle at its sill; two roofs side by side are one', () => {
    const roof = (id: string, cy: number, depth: number) => (b: SampleBuilder) => Object.assign(b.d.entities, { [id]: { id, kind: 'outdoor', type: 'roofFlat', levelId: b.d.levels[0]!.id, cx: 0, cy, widthMm: 4000, depthMm: depth, rot: 0 } });
    const one = only(home(roof('r1', 1219 + 1000, 2000)));
    const sill = floorOf(Object.values(home().entities).find((e) => e.kind === 'container') as never) + one.o.o.sillMm;
    expect(one.over!.reachMm).toBeCloseTo(2000, 0);
    expect(one.over!.deg).toBeCloseTo(deg(2896 - sill, 2000), 1);
    const two = only(home((b) => { roof('r1', 1219 + 500, 1000)(b); roof('r2', 1219 + 1500, 1000)(b); }));
    expect(two.over).toEqual(one.over);
    // a roof that starts further out is not over the window
    expect(only(home(roof('r1', 1219 + 3000, 2000))).over).toBeNull();
  });
});

it('across a courtyard the other wing stands opposite, and every sample gives angles between 0 and 90', () => {
  const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
  expect(glassShade(r2, designFacts(r2)).filter((x) => x.opposite).length).toBeGreaterThan(2);
  for (const s of SAMPLE_DESIGNS) {
    const d = sampleDesign(s.id)!;
    for (const x of glassShade(d, designFacts(d))) for (const a of [x.opposite?.deg, x.over?.deg]) if (a !== undefined) expect(a > 0 && a < 90, s.id).toBe(true);
  }
  const t = shadeSection(r2, designFacts(r2), new Map(), 'x')!;
  expect(t.paragraphs![0]).toContain('nor is the sun’s path');
  for (const r of t.table!.rows) expect(r).toHaveLength(t.table!.columns.length);
});
