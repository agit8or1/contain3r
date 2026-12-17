/**
 * Sample designs (packages/model/src/v4/samples.ts): each validates, keeps its furniture clear of
 * walls, stairs, door leaves and other furniture, and every container and furniture item is
 * reachable on foot from the walk start (the doors open), through the walker's collision world.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONTAINER_SPECS,
  FRONT_TURNED,
  FURNITURE_DEFS,
  SAMPLE_DESIGNS,
  furnitureDims,
  levelElevationsMm,
  sampleDesign,
  validateDesign,
  type ContainerEntity,
  type Design,
  type FurnitureType,
} from '@contain3r/model/v4';
import { interiorRect } from '@contain3r/geometry';
import {
  DEFAULT_WALK,
  blockedAt,
  buildCollisionWorld,
  findStart,
  furnitureTurned,
  groundAt,
  normaliseModel,
  proceduralFurniture,
  type Collider,
  type CollisionWorld,
} from '../src/index.js';

const SOLID = new Set(['container', 'frame', 'lining', 'trim', 'door', 'window', 'wall', 'stair', 'furniture']);

function overlaps(a: Collider, b: Collider) {
  const e = 1; // touching is fine
  return (
    a.minX < b.maxX - e &&
    b.minX < a.maxX - e &&
    a.minZ < b.maxZ - e &&
    b.minZ < a.maxZ - e &&
    a.y0 < b.y1 - e &&
    b.y0 < a.y1 - e
  );
}

function allDoors(d: Design) {
  return new Set(
    Object.values(d.entities)
      .filter((e) => e.kind === 'opening' && e.type.toLowerCase().includes('door'))
      .map((e) => e.id),
  );
}

/** Breadth-first search over a plan grid: where can the walker stand, starting from findStart? */
function reachable(w: CollisionWorld, d: Design, gridMm = 125) {
  const p = DEFAULT_WALK;
  const s = findStart(w, d);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const e of Object.values(d.entities))
    if ('cx' in e) {
      xs.push(e.cx);
      ys.push(e.cy);
    }
  const minX = Math.min(...xs) - 12000;
  const maxX = Math.max(...xs) + 12000;
  const minZ = Math.min(...ys) - 8000;
  const maxZ = Math.max(...ys) + 8000;
  const seen = new Set<string>();
  const out: { x: number; z: number; feet: number }[] = [];
  const key = (x: number, z: number, f: number) =>
    `${Math.round(x / gridMm)},${Math.round(z / gridMm)},${Math.round(f / 40)}`;
  const queue: { x: number; z: number; feet: number }[] = [{ x: s.x, z: s.z, feet: s.feet }];
  seen.add(key(s.x, s.z, s.feet));
  while (queue.length) {
    const c = queue.pop()!;
    out.push(c);
    for (const [dx, dz] of [
      [gridMm, 0],
      [-gridMm, 0],
      [0, gridMm],
      [0, -gridMm],
    ] as const) {
      const x = c.x + dx;
      const z = c.z + dz;
      if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
      const feet = groundAt(w, x, z, c.feet + p.stepMm, p.radiusMm);
      if (blockedAt(w, x, z, feet, p)) continue;
      // head room over the whole move (a ceiling between the two points)
      if (blockedAt(w, (x + c.x) / 2, (z + c.z) / 2, Math.max(feet, c.feet), p)) continue;
      const k = key(x, z, feet);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ x, z, feet });
    }
  }
  return out;
}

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
      const w = buildCollisionWorld(d, { openDoors: allDoors(d) });
      const bad: string[] = [];
      for (const e of Object.values(d.entities)) {
        if (e.kind !== 'furniture') continue;
        for (const c of w.colliders(e.id))
          for (const o of w.query(
            (c.minX + c.maxX) / 2,
            (c.minZ + c.maxZ) / 2,
            Math.max(c.maxX - c.minX, c.maxZ - c.minZ),
          ))
            if (o.entityId !== e.id && SOLID.has(o.bucket) && overlaps(c, o))
              bad.push(`${e.id} × ${o.entityId} (${o.bucket})`);
      }
      expect(bad.join('; ')).toBe('');
    });

    it('every container and every furniture item is reachable on foot from the walk start', () => {
      const w = buildCollisionWorld(d, { openDoors: allDoors(d) });
      const pts = reachable(w, d);
      const elev = levelElevationsMm(d);
      const lvl = new Map(d.levels.map((l, i) => [l.id, elev[i]!]));
      const missing: string[] = [];
      for (const e of Object.values(d.entities)) {
        const base = lvl.get(e.levelId)!;
        const onFloor = (f: number) => f >= base && f < base + 600;
        if (e.kind === 'container') {
          const s = CONTAINER_SPECS[e.spec as keyof typeof CONTAINER_SPECS].external;
          const hit = pts.some(
            (q) =>
              onFloor(q.feet) &&
              Math.abs(q.x - e.cx) < s.lengthMm / 2 - 300 &&
              Math.abs(q.z - e.cy) < s.widthMm / 2 - 300,
          );
          if (!hit) missing.push(e.id);
        }
        if (e.kind === 'furniture') {
          const c = w.colliders(e.id)[0]!;
          const reach = 600;
          const hit = pts.some(
            (q) =>
              onFloor(q.feet) &&
              q.x > c.minX - reach &&
              q.x < c.maxX + reach &&
              q.z > c.minZ - reach &&
              q.z < c.maxZ + reach,
          );
          if (!hit) missing.push(e.id);
        }
      }
      expect(missing.join('; ')).toBe('');
    });
  });
});

/** Model size [x, height, depth] of each furniture type as drawn: vendored GLB, else procedural. */
function modelSizes(): Map<FurnitureType, readonly number[]> {
  const man = JSON.parse(readFileSync(resolve(__dirname, '../../../apps/web/assets/models/manifest.json'), 'utf8')) as {
    models: Record<string, { sizeMm: [number, number, number] }>;
  };
  const out = new Map<FurnitureType, readonly number[]>();
  for (const t of Object.keys(FURNITURE_DEFS) as FurnitureType[]) {
    const g = man.models[t];
    if (g) out.set(t, [g.sizeMm[0], g.sizeMm[2], g.sizeMm[1]]); // manifest: [x, depth, height]
    else {
      const p = proceduralFurniture(t);
      if (p) out.set(t, normaliseModel(p).sizeMm);
    }
  }
  return out;
}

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
      const d = sampleDesign(id)!;
      const boxes = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
      const bad: string[] = [];
      for (const e of Object.values(d.entities)) {
        if (e.kind !== 'furniture' || !sizes.has(e.type)) continue;
        const box = boxes.find((c) => {
          if (c.levelId !== e.levelId) return false;
          const r = interiorRect(c);
          return e.cx > r.minX && e.cx < r.maxX && e.cy > r.minY && e.cy < r.maxY;
        });
        if (!box) continue;
        const ir = interiorRect(box);
        const r = { minX: ir.minX + 64, maxX: ir.maxX - 64, minY: ir.minY + 64, maxY: ir.maxY - 64 };
        const def = FURNITURE_DEFS[e.type];
        const q = e.rot === 90 || e.rot === 270;
        const hx = (q ? def.depthMm : def.widthMm) / 2;
        const hy = (q ? def.widthMm : def.depthMm) / 2;
        // front at rotation 0 is -y (+x when turned), turning with the item (render3d furnitureModelParts)
        const k = ((e.rot + (turned(e.type) ? 90 : 0)) % 360) as 0 | 90 | 180 | 270;
        const toN = e.cy - hy - r.minY;
        const toS = r.maxY - (e.cy + hy);
        const toW = e.cx - hx - r.minX;
        const toE = r.maxX - (e.cx + hx);
        const [ahead, behind] = k === 0 ? [toN, toS] : k === 90 ? [toE, toW] : k === 180 ? [toS, toN] : [toW, toE];
        if (ahead <= 200 && ahead < behind) bad.push(`${e.id} (rot ${e.rot}) faces a wall ${Math.round(ahead)} mm away`);
      }
      expect(bad.join('; ')).toBe('');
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
