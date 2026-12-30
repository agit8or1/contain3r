import { describe, expect, it } from 'vitest';
import { insulationProblem, insulationDesignSchema, presetDesign, splitAtSteel, systemForSide, FACE_SIDES, type Design } from '@contain3r/model/v4';
import { sideNames } from '@contain3r/geometry';
import { battenFit, computeTakeoffV2, drainWalls, insulationSurvey, wallOptions, type WallOptionId } from '@contain3r/engine';
import { serviceFits } from '../src/checks/service-space.js';
import { fiveSideHome } from './five-side-home.js';

const home = (): Design => ({ ...fiveSideHome(), insulation: presetDesign('A') });
const all = wallOptions(home());
const of = (id: WallOptionId) => all.find((o) => o.id === id)!;

describe('ways to hold the inner lining, on the home of the brief', () => {
  it('by hand: the floor follows the depth of the member, once on each wall', () => {
    // the narrowest container has one outer wall (38 mm of furring) and one shared wall (19 mm): both become 89 mm
    expect(of('now').widthMm - of('own-frame').widthMm).toBe(2 * 89 - (38 + 19));
    expect(of('own-frame').lostMm2).toBeGreaterThan(of('flat').lostMm2);
    expect(of('own-frame-steel').lostMm2).toBeGreaterThan(of('own-frame').lostMm2);
    expect(of('flat').lostMm2).toBeGreaterThan(of('channel').lostMm2);
    for (const o of all) expect(o.lostMm2).toBeCloseTo(of('now').finishedMm2 - o.finishedMm2, 3);
  });
  it('the hybrid is deep only where a sink, basin or washer drains through the wall, shared walls included', () => {
    const d = home();
    const walls = drainWalls(d);
    expect(walls.size).toBeGreaterThan(0);
    const h = of('hybrid').design;
    for (const e of Object.values(d.entities)) {
      if (e.kind !== 'container') continue;
      for (const side of FACE_SIDES) {
        const depth = splitAtSteel(systemForSide(h, e.id, side, 'shared-wall')!.layers).inside.find((l) => l.kind === 'service-cavity')!.thicknessMm;
        expect(depth, `${e.id} ${side}`).toBe(walls.get(e.id)?.has(side) ? 89 : 38);
      }
    }
    // one of them stands between two containers
    const s = insulationSurvey(d);
    expect([...walls].some(([id, sides]) => { const e = d.entities[id]!; return e.kind === 'container' && Object.entries(sideNames(e)).some(([at, n]) => sides.has(n) && s.containers.find((c) => c.id === id)!.surfaces.sides[at as 'minX'].shared > 0); })).toBe(true);
    expect(of('hybrid').lostMm2).toBeGreaterThan(of('flat').lostMm2);
    expect(of('hybrid').lostMm2).toBeLessThan(of('own-frame').lostMm2);
  });
  it('the drain check measures the one deep wall: no wall drain is too thick for its wall any more, and none is passed', () => {
    const fits = (id: WallOptionId) => serviceFits({ ...home(), insulation: of(id).design }).filter((f) => f.what === 'drain' && f.status !== 'not-applicable');
    expect(fits('now').some((f) => f.status === 'failed')).toBe(true);
    expect(fits('hybrid').length).toBe(fits('now').length);
    expect(fits('hybrid').every((f) => f.status === 'unverified')).toBe(true);
  });
  it('a basin at an inner wall that stands where the steel is cut out is measured by that wall', () => {
    const d = home();
    const v = Object.values(d.entities).find((e) => e.kind === 'furniture' && e.type === 'vanitySmall')!;
    const f = serviceFits(d).find((x) => x.id === v.id)!;
    expect(d.entities[f.hostId!]!.kind).toBe('wall');
    // a 102 mm wall less two boards of 12.7 mm
    expect(f.clearMm).toBeCloseTo(76.6, 6);
  });
  it('without a fixture at a wall nothing is made deep', () => {
    const d = home();
    const dry: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => e.kind !== 'furniture')) };
    expect(drainWalls(dry).size).toBe(0);
    const w = wallOptions(dry);
    expect(w.find((o) => o.id === 'hybrid')!.finishedMm2).toBe(w.find((o) => o.id === 'flat')!.finishedMm2);
  });
  it('none but the design in use goes into the steel, and none is passed as designed', () => {
    expect(of('now').failed).toBeGreaterThan(0);
    for (const o of all.slice(1)) {
      expect(o.failed, o.id).toBe(0);
      expect(o.state, o.id).toBe('unverified');
      expect(o.open.length, o.id).toBeGreaterThan(0);
      const keys = computeTakeoffV2({ ...home(), insulation: o.design }).records.map((r) => r.itemKey);
      expect(keys.filter((k) => /furring-screw|adhesive\.construction|cladding-attachment/.test(k)), o.id).toEqual([]);
      expect(keys, o.id).toContain('support.lining');
    }
  });
  it('every way is a design the file accepts, and measuring changes nothing', () => {
    const d = home();
    const was = JSON.stringify(d);
    for (const o of wallOptions(d)) {
      expect(insulationProblem(o.design), o.id).toBeNull();
      expect(insulationDesignSchema.parse(o.design), o.id).toEqual(o.design);
    }
    expect(JSON.stringify(d)).toBe(was);
    expect(wallOptions(fiveSideHome())).toEqual([]);
  });
});

describe('battens in the corrugation', () => {
  const m = { flatMm: 70, depthMm: 36, dentMm: 0 };
  it('the recess is counted once: only what stands out makes the wall thicker', () => {
    expect(battenFit(m, { widthMm: 64, depthMm: 48 })).toMatchObject({ fits: true, bondMm: 64, proudMm: 12 });
  });
  it('too wide for the flat, or not past the ribs: refused', () => {
    expect(battenFit(m, { widthMm: 89, depthMm: 48 }).fits).toBe(false);
    expect(battenFit(m, { widthMm: 64, depthMm: 36 }).fits).toBe(false);
  });
});
