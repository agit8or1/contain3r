/**
 * Sample designs (packages/model/src/v4/samples.ts): each validates, keeps its furniture clear of
 * walls, stairs, door leaves and other furniture, and every container and furniture item is
 * reachable on foot from the walk start (the doors open), through the walker's collision world.
 */
import { describe, expect, it } from 'vitest';
import { FRONT_TURNED, FURNITURE_DEFS, SAMPLE_DESIGNS, furnitureDims, sampleDesign, validateDesign, type FurnitureType } from '@contain3r/model/v4';
import { buildCollisionWorld, furnitureTurned } from '../src/index.js';
import { facingWalls, furnitureClashes, inTheWay, modelSizes, reachable, senseProblems, unreachable } from './design-checks.js';

describe('sample designs', () => {
  it('there are ten or more, with unique ids', () => {
    expect(SAMPLE_DESIGNS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(SAMPLE_DESIGNS.map((s) => s.id)).size).toBe(SAMPLE_DESIGNS.length);
    expect(sampleDesign('nope')).toBeNull();
  });

  describe.each(SAMPLE_DESIGNS.map((s) => [s.id, s] as const))('%s', (_id, sample) => {
    const d = sampleDesign(sample.id)!;

    it('validates without repairs and is furnished', () => {
      const r = validateDesign(JSON.parse(JSON.stringify(d)));
      expect(r.issues).toEqual([]);
      expect(r.ok).toBe(true);
      const kinds = Object.values(d.entities).map((e) => e.kind);
      expect(kinds.filter((k) => k === 'furniture').length).toBeGreaterThanOrEqual(3);
      expect(kinds).toContain('opening');
      // each call gives a fresh design id
      expect(sampleDesign(sample.id)!.id).not.toBe(d.id);
    });

    it('furniture stays clear of walls, stairs, open door leaves and other furniture', () => {
      expect(furnitureClashes(d).join('; ')).toBe('');
    });

    it('nothing stands in front of a window or in a doorway', () => {
      expect(inTheWay(d).join('; ')).toBe('');
    });

    it('makes sense to live in: whole kitchens and bathrooms, closed bedrooms, a way to each, no empty rooms', () => {
      expect(senseProblems(d).join('; ')).toBe('');
    });

    it('every container and every furniture item is reachable on foot from the walk start', () => {
      expect(unreachable(d).join('; ')).toBe('');
    });
  });
});

describe('sample furniture faces into the room', () => {
  const sizes = modelSizes();
  const turned = (t: FurnitureType) => {
    const m = sizes.get(t);
    return m ? furnitureTurned(furnitureDims({ type: t }), m) : false;
  };

  it("the samples' FRONT_TURNED list matches the renderer's turned models", () => {
    const found = (Object.keys(FURNITURE_DEFS) as FurnitureType[]).filter(turned).sort();
    expect([...FRONT_TURNED].sort()).toEqual(found);
  });

  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))(
    '%s: no item within 200 mm of a wall on its front axis faces into the nearer wall',
    (id) => {
      expect(facingWalls(sampleDesign(id)!, sizes).join('; ')).toBe('');
    },
  );
});

describe('demonstration home', () => {
  const d = sampleDesign('demonstration-home')!;
  const es = Object.values(d.entities);

  it('has what the directive asks for (§13)', () => {
    const containers = es.filter((e) => e.kind === 'container');
    const joined = new Set(es.flatMap((e) => (e.kind === 'join' ? [e.a, e.b] : [])));
    expect(joined.size).toBeGreaterThanOrEqual(4);
    expect(containers.some((c) => !joined.has(c.id))).toBe(true); // a separate, unjoined box
    expect(d.levels.length).toBe(2);
    const furn = new Set(es.flatMap((e) => (e.kind === 'furniture' ? [e.type] : [])));
    for (const t of ['island', 'sofa', 'bedQueen', 'bedTwin', 'toilet', 'bathtub', 'shower', 'fridge', 'desk'] as const)
      expect(furn).toContain(t);
    const outdoor = es.flatMap((e) => (e.kind === 'outdoor' ? [e.type] : []));
    expect(outdoor).toContain('stairsInterior');
    expect(outdoor).toContain('stairs');
    expect(outdoor.filter((t) => t === 'deck').length).toBe(2);
    const types = new Set(es.flatMap((e) => (e.kind === 'opening' ? [e.type] : [])));
    for (const t of ['door', 'slidingDoor', 'window', 'largeWindow'] as const) expect(types).toContain(t);
  });

  it('the reachability check notices a closed house: doors shut, nothing inside is reachable', () => {
    const w = buildCollisionWorld(d, { openDoors: new Set() });
    const pts = reachable(w, d);
    expect(pts.length).toBeGreaterThan(100); // the outside
    expect(pts.some((q) => q.feet >= 2896 && q.z > 3657)).toBe(true); // the outdoor stair still reaches the roof deck
    expect(pts.some((q) => q.feet >= 2896 && q.z < 3500 && Math.abs(q.x) < 5900)).toBe(false); // but not inside the upper boxes
    expect(pts.some((q) => Math.abs(q.x) < 5000 && Math.abs(q.z) < 900 && q.feet === 148)).toBe(false); // not inside a
  });
});
