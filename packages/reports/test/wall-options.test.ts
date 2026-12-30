import { describe, expect, it } from 'vitest';
import { insulationProblem, insulationDesignSchema, presetDesign, splitAtSteel, systemFor, type Design } from '@contain3r/model/v4';
import { battenFit, computeTakeoffV2, drainWalls, wallOptions, type WallOptionId } from '@contain3r/engine';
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
    expect([...walls.values()].some((x) => x.has('shared-wall'))).toBe(true);
    const h = of('hybrid').design;
    for (const e of Object.values(d.entities)) {
      if (e.kind !== 'container') continue;
      for (const k of ['exterior-wall', 'shared-wall'] as const) {
        const depth = splitAtSteel(systemFor(h, e.id, k)!.layers).inside.find((l) => l.kind === 'service-cavity')!.thicknessMm;
        expect(depth, `${e.id} ${k}`).toBe(walls.get(e.id)?.has(k) ? 89 : 38);
      }
    }
    expect(of('hybrid').lostMm2).toBeGreaterThan(of('flat').lostMm2);
    expect(of('hybrid').lostMm2).toBeLessThan(of('own-frame').lostMm2);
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
