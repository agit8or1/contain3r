/** Other widths for the courtyard of a home that is drawn already (space-planning directive, section 12). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, type Design, type OpeningEntity, type OutdoorEntity } from '@contain3r/model/v4';
import { containerRect, entityRect, envelope, intersectionArea, openingHost, openingPlacement } from '@contain3r/geometry';
import { costDifference, findings, finishHome } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { newProblems } from '../src/checks/correct.js';
import { sizingCourtyard } from '../src/checks/courtyard-sizes.js';
import { designFacts } from '../src/checks/facts.js';

const FT = 304.8;
const sized = (d: Design, wish: number | null = null) => {
  const g = sizingCourtyard(d, wish);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
};
const yard = (d: Design) => envelope(d, d.levels[0]!.id).courtyards[0]!;
const boxes = (d: Design) => Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [e] : []));

describe.each(['courtyard-six', 'courtyard-ten'])('another width for the courtyard of %s', (id) => {
  const d = finishHome(sampleDesign(id, new Date(0))!, { electrical: true, hvac: true, space: false }).design;
  const was = JSON.stringify(d);
  const base = findings(d);
  const r = sized(d, 20)!;
  const made = r.sizes.filter((s) => s.next);
  it('finds a compact, a balanced and the entered width, the design unchanged', () => {
    expect(r.sizes.map((s) => s.id)).toEqual(['now', 'compact', 'balanced', 'own']);
    expect(r.sizes[0]).toMatchObject({ next: null, why: null, floorMm2: 0 });
    expect(JSON.stringify(d)).toBe(was);
    const [now, compact, balanced] = r.sizes;
    expect(compact!.widthMm).toBeLessThan(balanced!.widthMm);
    expect(balanced!.widthMm).toBeLessThan(now!.widthMm);
  });
  it('draws the courtyard as wide as said, with the same containers, rooms and beds, and no new problem', () => {
    expect(made.length).toBeGreaterThan(1);
    for (const s of made) {
      const y = yard(s.next!);
      expect(y.bounds!.maxX - y.bounds!.minX, s.id).toBeCloseTo(s.widthMm, -1);
      expect(Math.abs(y.areaMm2 - s.courtyardMm2)).toBeLessThan(0.1e6);
      expect(boxes(s.next!).map((c) => `${c.id} ${c.spec} ${c.levelId}`)).toEqual(boxes(d).map((c) => `${c.id} ${c.spec} ${c.levelId}`));
      expect(homeCounts(designFacts(s.next!))).toMatchObject({ bedrooms: homeCounts(designFacts(d)).bedrooms, beds: homeCounts(designFacts(d)).beds, bathrooms: homeCounts(designFacts(d)).bathrooms });
      expect(newProblems(base, findings(s.next!))).toEqual([]);
      expect(validateDesign(JSON.parse(JSON.stringify(s.next)))).toMatchObject({ ok: true });
    }
  });
  it('gives no floor for a narrower courtyard, only less ground; the figures are those of the estimate', () => {
    for (const s of made) {
      expect(Math.abs(s.floorMm2!)).toBeLessThan(0.1e6);
      expect(s.groundMm2).toBeLessThan(r.sizes[0]!.groundMm2);
      const c = costDifference(d, s.next!);
      expect(s.cents).toEqual({ is: c.cents, low: c.lowCents, high: c.highCents });
    }
  });
  it('cuts the paving to the courtyard and covers no window of a row', () => {
    for (const s of made) {
      const y = yard(s.next!).bounds!;
      const deck = Object.values(s.next!.entities).find((e): e is OutdoorEntity => e.kind === 'outdoor' && e.type === 'deck' && e.levelId === d.levels[0]!.id)!;
      const q = entityRect(s.next!, deck)!;
      expect(q.minX).toBeCloseTo(y.minX, -1);
      expect(q.maxX).toBeCloseTo(y.maxX, -1);
      for (const e of Object.values(s.next!.entities)) {
        const old = d.entities[e.id];
        if (e.kind !== 'opening' || !e.hostId || old?.kind !== 'opening') continue;
        const covered = (g: Design, o: OpeningEntity) => {
          const p = openingPlacement(o, openingHost(g, o))!;
          const line = { minX: Math.min(p.a.x, p.b.x) - 50, maxX: Math.max(p.a.x, p.b.x) + 50, minY: Math.min(p.a.y, p.b.y) - 50, maxY: Math.max(p.a.y, p.b.y) + 50 };
          return boxes(g).some((c) => c.id !== o.hostId && c.levelId === o.levelId && intersectionArea(line, containerRect(c)) > 8000);
        };
        if (!covered(d, old)) expect(covered(s.next!, e), `${s.id} ${e.id}`).toBe(false);
      }
    }
  });
});

describe('what stands in the courtyard is kept', () => {
  const plain = sampleDesign('courtyard-six', new Date(0))!;
  const y = yard(plain).bounds!;
  const withTree = (locked: boolean): Design => ({
    ...plain,
    entities: { ...plain.entities, tree: { id: 'tree', kind: 'outdoor', type: 'treePalm', levelId: plain.levels[0]!.id, cx: (y.minX + y.maxX) / 2, cy: 0, rot: 0, widthMm: Math.round(22 * FT), depthMm: 3000 } as OutdoorEntity, ...(locked ? { e: { ...plain.entities['e']!, locked: true }, w: { ...plain.entities['w']!, locked: true } } : {}) },
  });
  it('nothing in it is built over, and the reason is given', () => {
    const own = sized(withTree(false), 12)!.sizes.find((s) => s.id === 'own')!;
    expect(own).toMatchObject({ next: null, cents: null, floorMm2: null });
    expect(own.why).toBeTruthy();
    for (const s of sized(withTree(false))!.sizes) expect(s.widthMm).toBeGreaterThanOrEqual(22 * FT - 5);
  });
  it('locked wings stay', () => {
    expect(sized(withTree(true))!.sizes.map((s) => s.id)).toEqual(['now']);
  });
  it('a pinwheel and a home without a courtyard have none that can slide', () => {
    expect(sized(sampleDesign('pinwheel-eight', new Date(0))!)).toBeNull();
    expect(sized(sampleDesign('two-bedroom', new Date(0))!)).toBeNull();
  });
});
