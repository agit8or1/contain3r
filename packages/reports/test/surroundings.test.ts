/** Room to service equipment, insulation, roof and weather, light and air (directive sections 10, 23, 24, 25). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SampleBuilder, emptyDesign, sampleDesign, starterRoofing, starterWeatherproofing, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { computeTakeoffV2, plumbingPlan, serviceZones } from '@contain3r/engine';
import { drainSpace } from '../src/checks/drain-space.js';
import { designFacts } from '../src/checks/facts.js';
import { FINDING_RULES, findings, ruleInfo } from '../src/checks/findings.js';
import { wetDecks, envelopeRemarks, lightRemarks, lightSection, openDoors, roomLight, trueSide } from '../src/checks/surroundings.js';

const r2 = () => JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const rules = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) }).map((x) => x.rule);

describe('room to service equipment', () => {
  const heater = (rot: 0 | 90 | 180 | 270) => {
    const d = sampleDesign('courtyard-six')!;
    const c = Object.values(d.entities).find((e) => e.kind === 'container')!;
    if (c.kind !== 'container') throw new Error();
    const at = { id: 'wh', kind: 'furniture', type: 'waterHeater', levelId: c.levelId, cx: c.cx, cy: c.cy, rot } as unknown as FurnitureEntity;
    return { d: { ...d, entities: { [c.id]: c, wh: at } } as Design, at };
  };
  it.each([0, 90, 180, 270] as const)('finds what stands in front of a water heater turned %i°, when no side of it is free', (rot) => {
    const { d, at } = heater(rot);
    const [z] = serviceZones(d);
    expect(z!.by).toEqual([]);
    const [zx, zy] = [(z!.zone.minX + z!.zone.maxX) / 2, (z!.zone.minY + z!.zone.maxY) / 2];
    const box = (cx: number, cy: number) => ({ ...d, entities: { ...d.entities, b: { ...at, id: 'b', type: 'closet', cx, cy } } }) as Design;
    // one side blocked: a round tank is reached from another
    expect(serviceZones(box(zx, zy)).find((q) => q.id === 'wh')!.by).toEqual([]);
    const [dx, dy] = [zx - at.cx, zy - at.cy];
    const round = { ...d, entities: { ...d.entities, ...Object.fromEntries([[dx, dy], [-dx, -dy], [dy, dx], [-dy, -dx]].map(([x, y], n) => [`b${n}`, { ...at, id: `b${n}`, type: 'closet', cx: at.cx + x!, cy: at.cy + y! }])) } } as Design;
    expect(serviceZones(round).find((q) => q.id === 'wh')!.by.length).toBeGreaterThan(0);
    expect(findings(round).filter((x) => x.rule === 'service.room' && x.ids[0] === 'wh')).toHaveLength(1);
  });
});

describe('insulation, roof and weather', () => {
  it('what is not designed is missing, never in order', () => {
    const d = { ...r2() };
    delete d.insulation; delete d.roofing; delete d.weatherproofing;
    const x = envelopeRemarks(d);
    expect(x.map((q) => [q.rule, q.severity])).toEqual([['envelope.insulation-none', 'missing'], ['roof.none', 'missing'], ['weather.none', 'missing'], ['weather.courtyard-drainage', 'missing'], ['weather.deck-at-wall', 'info']]);
    expect(x[1]!.text).toMatch(/not a finished roof of a home/);
    expect(rules(d)).toEqual(expect.arrayContaining(x.map((q) => q.rule)));
  });
  it('once designed, what the design still leaves open is said instead', () => {
    const d = { ...r2(), roofing: starterRoofing(), weatherproofing: starterWeatherproofing() };
    const rs = envelopeRemarks(d).map((q) => q.rule);
    expect(rs).not.toContain('roof.none');
    expect(rs).not.toContain('weather.none');
    expect(rs).toContain('roof.ponding');
    expect(envelopeRemarks(d).find((q) => q.rule === 'roof.uplift')!.severity).toBe('professional');
  });
  it('a home without a courtyard is not told to drain one, and an empty design is told nothing', () => {
    expect(envelopeRemarks(sampleDesign('garden-studio')!).some((q) => /courtyard/.test(q.rule))).toBe(false);
    expect(envelopeRemarks(emptyDesign())).toEqual([]);
  });
});

describe('water on decks', () => {
  const upstairs = (more: (b: SampleBuilder, upper: string) => void) => {
    const b = new SampleBuilder('Deck on a roof', ['Ground', 'Upper'], new Date(0));
    b.box('a', 0, '40hc', 0, 0, 'A');
    b.box('u', 1, '20hc', -3048, 0, 'U');
    more(b, b.d.levels[1]!.id);
    return b.d;
  };
  const deck = { minX: 0, maxX: 5000, minY: -1200, maxY: 1200 };
  it('an open deck on a container roof needs a drained roof under it, and says which door opens onto it', () => {
    const d = upstairs((b, u) => { b.outdoor(u, 'deck', deck); b.opening('u', 'E', 0, 'door'); });
    const [x] = wetDecks(d).onRoof;
    expect(x).toMatchObject({ over: ['a'], areaMm2: 12e6 });
    expect(x!.doors).toHaveLength(1);
    const r = envelopeRemarks(d).find((q) => q.rule === 'weather.deck-on-roof')!;
    expect(r.severity).toBe('professional');
    expect(r.text).toMatch(/on the roof of A .*1 door opens onto it/);
    expect(wetDecks(d).atWall).toEqual([x!.id]);
  });
  it('not when a roof covers it, nor a room’s floor, nor a deck beside the home on the ground', () => {
    expect(wetDecks(upstairs((b, u) => { b.outdoor(u, 'deck', deck); b.outdoor(u, 'roofFlat', deck); }))).toEqual({ onRoof: [], atWall: [] });
    expect(wetDecks(upstairs((b, u) => void b.outdoor(u, 'framedFloor', deck)))).toEqual({ onRoof: [], atWall: [] });
    const ground = wetDecks(upstairs((b) => void b.outdoor(b.d.levels[0]!.id, 'deck', { minX: -2000, maxX: 2000, minY: 1219, maxY: 4000 })));
    expect([ground.onRoof.length, ground.atWall.length]).toEqual([0, 1]);
    expect(wetDecks(upstairs((b) => void b.outdoor(b.d.levels[0]!.id, 'deck', { minX: -2000, maxX: 2000, minY: 3000, maxY: 5000 }))).atWall).toEqual([]);
  });
});

describe('light and air', () => {
  it('names the true side for every way a plan can face', () => {
    expect((['North', 'East', 'South', 'West'] as const).map((s) => trueSide(s, 0))).toEqual(['North', 'East', 'South', 'West']);
    expect((['North', 'East', 'South', 'West'] as const).map((s) => trueSide(s, 90))).toEqual(['East', 'South', 'West', 'North']);
    expect(trueSide('North', 45)).toBe('Northeast');
    expect(trueSide('North', 359)).toBe('North');
  });
  it('counts every outside opening once, by the side it is in', () => {
    const d = r2();
    const f = designFacts(d);
    const light = roomLight(d, f);
    const outside = f.openings.filter((o) => o.outside).reduce((s, o) => s + o.o.widthMm * o.o.heightMm, 0);
    expect(light.reduce((s, x) => s + x.totalMm2, 0)).toBeCloseTo(outside, 0);
    for (const x of light) expect(Object.values(x.by).reduce((a, b) => a + b, 0)).toBe(x.totalMm2);
  });
  it('asks which way the home faces, and speaks of evening sun only when it is known', () => {
    const d = r2();
    expect(lightRemarks(d, designFacts(d)).map((x) => x.rule)).toContain('light.facing');
    const known: Design = { ...d, conditions: { facingDeg: { value: 0, source: 'own' }, location: { value: 'Jacksonville, Florida', source: 'own' } } };
    const rs = lightRemarks(known, designFacts(known)).map((x) => x.rule);
    expect(rs).not.toContain('light.facing');
    expect(rs).toEqual(expect.arrayContaining(['light.west', 'light.humid']));
  });
  it('the table in the plans names plan sides until the true ones are known, and calls nothing a calculation', () => {
    const d = r2();
    const s = lightSection(d, designFacts(d), 'x');
    expect(s.table!.columns[1]!.label).toBe('Plan north');
    expect(s.paragraphs![0]).toMatch(/not an energy, daylight, moisture or ventilation calculation/);
    for (const r of s.table!.rows) expect(r).toHaveLength(s.table!.columns.length);
    const known: Design = { ...d, conditions: { facingDeg: { value: 180, source: 'own' } } };
    expect(lightSection(known, designFacts(known), 'x').table!.columns[1]!.label).toBe('South');
  });
  it('a roof over a door keeps the rain off it', () => {
    const d = r2();
    const f = designFacts(d);
    const open = openDoors(d, f);
    expect(open.length).toBeGreaterThan(0);
    const o = f.openings.find((x) => x.o.id === open[0])!;
    const roof = { id: 'cover', kind: 'outdoor', type: 'roofFlat', levelId: o.o.levelId, cx: o.beyond!.x, cy: o.beyond!.y, widthMm: 3000, depthMm: 3000, rot: 0 };
    const covered = { ...d, entities: { ...d.entities, cover: roof } } as unknown as Design;
    expect(openDoors(covered, designFacts(covered))).not.toContain(open[0]);
  });
});

it('every rule named here is in the table, with a reason', () => {
  for (const r of ['service.room', 'envelope.condensation', 'roof.none', 'roof.valley', 'weather.cut-edges', 'light.west']) expect(ruleInfo(r)!.why.length, r).toBeGreaterThan(20);
  expect(Object.keys(FINDING_RULES)).toContain('light.facing');
});

describe('room for the drains', () => {
  const at = (floorFt?: number, gradeFt?: number) => {
    const d = structuredClone(sampleDesign('two-bedroom')!);
    d.conditions = { ...(floorFt === undefined ? {} : { floorFt: { value: floorFt, source: 'own' as const } }), ...(gradeFt === undefined ? {} : { gradeFt: { value: gradeFt, source: 'own' as const } }) };
    return drainSpace(d, plumbingPlan(d))!;
  };
  it('is compared only when both elevations are entered, and never called enough for the sewer', () => {
    expect(at().spaceMm).toBeNull();
    expect(at(12).text).toContain('not known');
    expect(at(14, 10).text).toContain('hangs clear');
    expect(at(10.6, 10).text).toContain('in the ground');
    expect(at(10.1, 10).text).toContain('below the ground');
    for (const x of [at(), at(14, 10)]) expect(x.text).toContain('sewer or septic inlet decides the rest');
    expect(at().deepestMm).toBeGreaterThan(114);
  });
  it('the fall to the sewer is worked out from entered elevations only (brief 2026-12-31, section 16)', () => {
    const to = (sewerFt: number, sewerAwayFt?: number) => {
      const d = structuredClone(sampleDesign('two-bedroom')!);
      const own = (value: number) => ({ value, source: 'own' as const });
      d.conditions = { floorFt: own(14), gradeFt: own(10), sewerFt: own(sewerFt), ...(sewerAwayFt === undefined ? {} : { sewerAwayFt: own(sewerAwayFt) }) };
      return { x: drainSpace(d, plumbingPlan(d))!, found: findings(d).filter((f) => f.rule === 'plumbing.sewer-fall') };
    };
    expect(to(5).x.outside).toBeNull();
    const ok = to(5, 48);
    // 48 ft at 1/4 in per foot is 12 in
    expect(ok.x.outside!.needMm).toBe(305);
    // frame above ground, less the drain under it, and 5 ft from the ground down to the inlet
    expect(ok.x.outside!.fallMm).toBe(ok.x.spaceMm! - ok.x.deepestMm + 1524);
    expect(ok.found).toEqual([]);
    const far = to(9.9, 400);
    expect(far.x.text).toMatch(/can fall .* and at 1\/4 in per foot it needs 8'-4"/);
    expect(far.found).toHaveLength(1);
    expect(to(14, 48).found[0]!.text).toMatch(/higher than the drain/);
  });
});

describe('wet rooms above each other', () => {
  const said = (d: Design) => findings(d).filter((x) => x.rule === 'plumbing.unstacked');
  it('one over a room without a drain is said, with its fixtures; one over a wet room is not', () => {
    const d = structuredClone(sampleDesign('stacked-duplex', new Date(0))!);
    const [x, ...more] = said(d);
    expect(more).toEqual([]);
    expect(x!.severity).toBe('info');
    expect(x!.text).toMatch(/^Bathroom 2 .*stands over Primary bedroom/);
    const up = x!.ids.map((id) => d.entities[id]!);
    expect(new Set(up.map((e) => e.levelId))).toEqual(new Set([d.levels[1]!.id]));
    // a basin right below it: now there is a drain to join
    const t = up[0] as { cx: number; cy: number };
    d.entities.basin = { id: 'basin', levelId: d.levels[0]!.id, kind: 'furniture', type: 'vanitySmall', cx: t.cx, cy: t.cy, rot: 0 };
    expect(said(d)).toEqual([]);
  });
  it('a home of one floor has nothing to say', () => expect(said(sampleDesign('two-bedroom', new Date(0))!)).toEqual([]));
});
