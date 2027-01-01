/** The home on its lot (cost directive, sections 37 and 38). Distances in comments are worked out by hand. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, lotArea, parseProperty, readSurvey, sampleDesign, validateDesign, type Design, type LotThing, type Property } from '@contain3r/model/v4';
import { craneStands, freeCells, homePlaces, lotTurn, onLot, propertyCheck } from '../src/index.js';

const FT = 304.8;
const square = (w: number, h: number) => [[0, 0], [w, 0], [w, h], [0, h]].map(([e, n]) => ({ e: e! * FT, n: n! * FT }));
/** 200 × 100 ft, front to the south */
const LOT: Property = { corners: square(200, 100), edges: ['front', 'side', 'rear', 'side'], source: 'official', home: { e: 100 * FT, n: 50 * FT }, setbacks: { front: 25 * FT, rear: 20 * FT, side: 10 * FT }, setbackSource: 'official', things: [] };
/** one 40 ft container, 12,192 × 2,438 mm, its middle on the datum of the plan */
const home = (p: Partial<Property> = {}, facing?: number): Design => ({
  ...emptyDesign(), property: { ...LOT, ...p },
  ...(facing === undefined ? {} : { conditions: { facingDeg: { value: facing, source: 'official' as const } } }),
  entities: { a: { id: 'a', kind: 'container', levelId: emptyDesign().levels[0]!.id, spec: '40hc', cx: 0, cy: 0, rot: 0 } } as never,
});
const level = (d: Design) => { const id = d.levels[0]!.id; for (const e of Object.values(d.entities)) (e as { levelId: string }).levelId = id; return d; };
const at = (p: Partial<Property> = {}, facing?: number) => level(home(p, facing));
const thing = (t: Partial<LotThing>): LotThing => ({ id: 't', kind: 'tree', at: { e: 0, n: 0 }, source: 'own', ...t });

describe('reading a survey', () => {
  it('points and calls give the same lot', () => {
    const points = readSurvey('east,north\n0,0\n200,0\n200,100\n0,100\n0,0', 'ft');
    const calls = readSurvey(`N 90°00'00" E 200.00\nN 0°00'00" E 100\nS 90 0 0 W, 200\nS 0°0'0" W 100`, 'ft');
    if (!points.ok || !calls.ok) throw new Error('not read');
    expect(points.value.corners).toHaveLength(4);
    expect(lotArea(points.value.corners) / FT / FT).toBeCloseTo(20_000, 6);
    expect(lotArea(calls.value.corners) / FT / FT).toBeCloseTo(20_000, 3);
    expect(calls.value.closesMm).toBeLessThan(0.01);
  });
  it('N 45°30\' E 100 goes 71.33 ft east and 70.09 ft north', () => {
    const r = readSurvey(`N 45°30'00" E 100\nS 0 0 0 W 70.09\nN 90 0 0 W 71.33`, 'ft');
    if (!r.ok) throw new Error(r.error);
    expect(r.value.corners[1]!.e / FT).toBeCloseTo(71.325, 2);
    expect(r.value.corners[1]!.n / FT).toBeCloseTo(70.091, 2);
  });
  it.each([
    ['N 95°0\'0" E 10', '90 degrees'], ['N 0°0\'0" E 100\nN 90°0\'0" E 100\nS 0°0\'0" W 50', 'one is missing'], ['0,0\nhello 3', 'could not be read'],
    ['0,0\n10,10\n10,0\n0,10', 'cross each other'], ['0,0\n1,1', 'three corners'], ['0,0\nN 1°0\'0" E 5', 'not both'],
  ])('%j is refused with a reason', (t, why) => {
    const r = readSurvey(t, 'ft');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(why);
  });
});

describe('the home on the lot', () => {
  it('distances to every side: 4 ft of half width, 20 ft of half length', () => {
    const c = propertyCheck(at())!;
    expect(c.edges.map((e) => Math.round(e.haveMm / FT))).toEqual([46, 80, 46, 80]);
    expect(c.problems).toEqual([]);
    expect(c.coverPct).toBeCloseTo((12192 * 2438) / (20_000 * FT * FT) * 100, 2);
    // 180 × 55 ft inside the setbacks, counted in squares
    expect(c.freeMm2! / FT / FT).toBeGreaterThan(9_900 * 0.97);
    expect(c.freeMm2! / FT / FT).toBeLessThan(9_900 * 1.03);
  });
  it('turned a quarter it reaches further north and south', () => {
    expect(propertyCheck(at({}, 90))!.edges.map((e) => Math.round(e.haveMm / FT))).toEqual([30, 96, 30, 96]);
    const f = onLot({ e: 0, n: 0 }, 90)(0, -10); // the top of the plan looks east
    expect([Math.round(f.e), Math.round(f.n)]).toEqual([10, 0]);
    expect(lotTurn(at({}, 90))).toBe(90);
  });
  it('a setback not kept, a place outside, a tree too near', () => {
    expect(propertyCheck(at({ home: { e: 100 * FT, n: 20 * FT } }))!.problems).toEqual(['The home is 16 ft from side 1 (front); 25 ft is asked.']);
    expect(propertyCheck(at({ home: { e: 0, n: 50 * FT } }))!.problems[0]).toContain('outside the lot');
    // tree 10 ft north of the middle: 6 ft from the wall
    const t = propertyCheck(at({ things: [thing({ at: { e: 100 * FT, n: 60 * FT }, awayMm: 8 * FT })] }))!;
    expect(t.problems).toEqual(['Tree to keep: 6 ft away, 8 ft is asked.']);
    expect(propertyCheck(at({ things: [thing({ kind: 'utility', at: { e: 100 * FT, n: 50 * FT } })] }))!.problems).toEqual([]);
  });
  it('without a setback nothing is called free, and what nobody confirmed is listed', () => {
    const c = propertyCheck(at({ setbacks: { front: 25 * FT }, source: 'own' }))!;
    expect(c.freeMm2).toBeNull();
    expect(c.open.join()).toContain('Setback not entered for: side, rear');
    expect(c.open.join()).toContain('Corners of the lot: entered without a document');
    expect(c.open.join()).toContain('Easements: none entered');
  });
  it('an L-shaped lot: its notch is not ground', () => {
    const corners = [[0, 0], [100, 0], [100, 50], [50, 50], [50, 100], [0, 100]].map(([e, n]) => ({ e: e! * FT, n: n! * FT }));
    const p: Property = { ...LOT, corners, edges: corners.map(() => 'side' as const), setbacks: { side: 0 } };
    const { cellMm, cells } = freeCells(p);
    expect((cells.length * cellMm * cellMm) / FT / FT).toBeCloseTo(7_500, -2);
    expect(propertyCheck(at({ ...p, home: { e: 70 * FT, n: 70 * FT } }))!.outside).toBe(true);
  });
  it('places that keep every limit: none nearer than where it stands when that is allowed; a narrow lot takes it one way only', () => {
    expect(homePlaces(at())[0]).toMatchObject({ movedMm: 0, turnDeg: 0 });
    const narrow = homePlaces(at({ corners: square(40, 200), home: { e: 20 * FT, n: 100 * FT } }));
    expect(narrow.map((p) => p.turnDeg)).toEqual([90, 270]);
    for (const p of narrow) expect(propertyCheck(at({ corners: square(40, 200), home: p.home }, p.turnDeg))!.problems).toEqual([]);
    expect(homePlaces(at({ corners: square(30, 60) }))).toEqual([]);
  });
  it('the reach of a crane, farthest first, and never a word that it can lift', () => {
    const d = structuredClone(sampleDesign('pinwheel-eight-c', new Date(0))!);
    d.property = { ...LOT, corners: square(300, 300), home: { e: 150 * FT, n: 150 * FT }, things: [thing({ kind: 'crane', at: { e: 150 * FT, n: 80 * FT } })] };
    const s = craneStands(d)[0]!;
    expect(s.lifts).toHaveLength(8);
    for (let i = 1; i < 8; i++) expect(s.lifts[i]!.reachMm).toBeLessThanOrEqual(s.lifts[i - 1]!.reachMm);
    expect(s.farthestMm).toBe(s.lifts[0]!.reachMm);
    expect(s.onHome).toBe(false);
  });
  it('kept in the file; a broken lot is taken out with a warning and the home stays', () => {
    const r = validateDesign(JSON.parse(JSON.stringify(at())));
    expect(r.ok && r.design.property).toEqual(LOT);
    const bad = validateDesign({ ...JSON.parse(JSON.stringify(at())), property: { ...LOT, edges: ['front'] } });
    expect(bad.ok && bad.design.property).toBeUndefined();
    expect(bad.ok && Object.keys(bad.design.entities)).toEqual(['a']);
    expect(parseProperty({ ...LOT, corners: [LOT.corners[0], LOT.corners[2], LOT.corners[1], LOT.corners[3]] }).ok).toBe(false);
  });
});
