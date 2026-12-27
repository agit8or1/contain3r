import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { unionArea as legacyUnionArea } from '../../model/src/legacy/geometry.js';
import { emptyDesign, type ContainerEntity, type Design, type Entity, type Rotation, type SpecId } from '@contain3r/model/v4';
import {
  SpatialIndex,
  adjacencies,
  brokenJoins,
  collisions,
  containerCorners,
  containerRect,
  containerSides,
  detectSpaces,
  entityRect,
  intersectionArea,
  nearestWall,
  openingPlacement,
  sharedFace,
  snapMove,
  snapPoint,
  snapTargets,
  supportCheck,
  unionArea,
  type Rect,
} from '../src/index.js';

/** Property-test case count: ≥ 10,000 per property in CI (ROADMAP Phase 2), configurable locally. */
const RUNS = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PROP_RUNS ?? 10_000);

const ROTS: Rotation[] = [0, 90, 180, 270];
function design(levels = 1): Design {
  const d = emptyDesign('t');
  d.levels = Array.from({ length: levels }, (_, i) => ({ id: `L${i}`, name: `L${i}` }));
  return d;
}
const box = (id: string, spec: SpecId, cx: number, cy: number, rot: Rotation = 0, levelId = 'L0'): ContainerEntity => ({ id, levelId, kind: 'container', spec, cx, cy, rot });
function withEntities(d: Design, ...es: Entity[]): Design {
  for (const e of es) d.entities[e.id] = e;
  return d;
}

describe('footprints', () => {
  it('container rect and corners for each quarter turn', () => {
    const c = box('a', '20std', 1000, 500);
    expect(containerRect(c)).toEqual({ minX: 1000 - 3029, minY: 500 - 1219, maxX: 1000 + 3029, maxY: 500 + 1219 });
    expect(containerRect({ ...c, rot: 90 })).toEqual({ minX: 1000 - 1219, minY: 500 - 3029, maxX: 1000 + 1219, maxY: 500 + 3029 });
    // c0 is the local top-left; a 90° clockwise turn puts it at the top-right
    expect(containerCorners({ ...c, rot: 90 })[0]).toEqual({ x: 1000 + 1219, y: 500 - 3029 });
    expect(containerCorners({ ...c, rot: 180 })[0]).toEqual({ x: 1000 + 3029, y: 500 + 1219 });
  });
  it('sides run clockwise and match the legacy N/E/S/W convention', () => {
    const s = containerSides(box('a', '40hc', 0, 0));
    expect(s.map((x) => x.side)).toEqual(['N', 'E', 'S', 'W']);
    expect(s[0]).toMatchObject({ a: { x: -6096, y: -1219 }, b: { x: 6096, y: -1219 }, length: 12192 });
    expect(s[2]).toMatchObject({ a: { x: 6096, y: 1219 }, b: { x: -6096, y: 1219 } }); // S runs right → left
  });
  it('places hosted openings along their side, with an outward normal', () => {
    const host = box('h', '40hc', 0, 0);
    const p = openingPlacement({ id: 'o', levelId: 'L0', kind: 'opening', type: 'door', hostId: 'h', side: 'N', offsetMm: 1000, widthMm: 900, heightMm: 2000, sillMm: 0 }, host)!;
    expect(p.center).toEqual({ x: -5096, y: -1219 });
    expect(p.normal).toEqual({ x: 0, y: -1 });
    const pe = openingPlacement({ id: 'o', levelId: 'L0', kind: 'opening', type: 'door', hostId: 'h', side: 'E', offsetMm: 1219, widthMm: 900, heightMm: 2000, sillMm: 0 }, { ...host, rot: 90 })!;
    // rotated 90°: the E side is now the bottom face, running right → left
    expect(pe.center.y).toBeCloseTo(6096);
    expect(pe.normal.x).toBeCloseTo(0);
    expect(pe.normal.y).toBe(1);
    expect(openingPlacement({ id: 'o', levelId: 'L0', kind: 'opening', type: 'door', hostId: 'h', side: 'E', offsetMm: 0, widthMm: 900, heightMm: 2000, sillMm: 0 }, undefined)).toBeNull();
  });
  it('entity bounds for every kind', () => {
    const d = withEntities(design(), box('c', '20hc', 0, 0), { id: 'w', levelId: 'L0', kind: 'wall', type: 'interior', x1: 0, y1: 0, x2: 1000, y2: 0, thicknessMm: 100 });
    expect(entityRect(d, d.entities.w!)).toEqual({ minX: -50, minY: -50, maxX: 1050, maxY: 50 });
    expect(entityRect(d, { id: 'j', levelId: 'L0', kind: 'join', a: 'c', b: 'c', status: 'preliminary-engineering' })).toBeNull();
    expect(entityRect(d, { id: 'f', levelId: 'L0', kind: 'furniture', type: 'sofa', cx: 0, cy: 0, rot: 90 })).toEqual(entityRect(d, { id: 'f', levelId: 'L0', kind: 'furniture', type: 'sofa', cx: 0, cy: 0, rot: 270 }));
  });
});

const rectArb = fc
  .tuple(fc.integer({ min: -50, max: 50 }), fc.integer({ min: -50, max: 50 }), fc.integer({ min: 1, max: 40 }), fc.integer({ min: 1, max: 40 }))
  .map(([x, y, w, h]): Rect => ({ minX: x, minY: y, maxX: x + w, maxY: y + h }));

describe('union area', () => {
  it('matches the legacy implementation and is bounded', async () => {
    await fc.assert(
      fc.property(fc.array(rectArb, { maxLength: 12 }), (rs) => {
        const u = unionArea(rs);
        expect(u).toBeCloseTo(legacyUnionArea(rs), 6);
        expect(u).toBeLessThanOrEqual(rs.reduce((s, r) => s + (r.maxX - r.minX) * (r.maxY - r.minY), 0) + 1e-9);
        expect(u).toBeGreaterThanOrEqual(Math.max(0, ...rs.map((r) => (r.maxX - r.minX) * (r.maxY - r.minY))) - 1e-9);
      }),
      { numRuns: RUNS },
    );
  });
  it('inclusion-exclusion for two rects', async () => {
    await fc.assert(
      fc.property(rectArb, rectArb, (a, b) => Math.abs(unionArea([a, b]) - ((a.maxX - a.minX) * (a.maxY - a.minY) + (b.maxX - b.minX) * (b.maxY - b.minY) - intersectionArea(a, b))) < 1e-9),
      { numRuns: RUNS },
    );
  });
});

/* layouts of containers on a coarse grid so that touching and overlapping both happen often */
const specArb = fc.constantFrom<SpecId>('10std', '20std', '20hc', '40hc', '45hc');
const contArb = fc.record({ spec: specArb, gx: fc.integer({ min: -6, max: 6 }), gy: fc.integer({ min: -6, max: 6 }), rot: fc.constantFrom(...ROTS) });
const layoutArb = fc.array(contArb, { minLength: 1, maxLength: 10 });
function build(layout: { spec: SpecId; gx: number; gy: number; rot: Rotation }[], dx = 0, dy = 0, levels = 1): Design {
  const d = design(levels);
  // grid pitch of half a container width keeps edges touching and overlapping
  layout.forEach((c, i) => withEntities(d, box(`c${String(i).padStart(2, '0')}`, c.spec, c.gx * 1219 + dx, c.gy * 1219 + dy, c.rot, `L${i % levels}`)));
  return d;
}
function idx(d: Design) {
  const s = new SpatialIndex();
  s.rebuild(d);
  return s;
}
const brute = (d: Design) => {
  const cs = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  const out: string[] = [];
  for (let i = 0; i < cs.length; i++)
    for (let j = i + 1; j < cs.length; j++) {
      const a = containerRect(cs[i]!);
      const b = containerRect(cs[j]!);
      const w = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const h = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
      if (w > 2 && h > 2) out.push([cs[i]!.id, cs[j]!.id].sort().join('|'));
    }
  return out.sort();
};
const key = (pairs: [string, string][]) => pairs.map((p) => [...p].sort().join('|')).sort();

describe('collision, adjacency (property-based)', () => {
  it('collisions equal brute force and are translation-invariant', async () => {
    await fc.assert(
      fc.property(layoutArb, fc.integer({ min: -1e6, max: 1e6 }), fc.integer({ min: -1e6, max: 1e6 }), (layout, dx, dy) => {
        const a = build(layout);
        const b = build(layout, dx, dy);
        const ka = key(collisions(a, idx(a), 'L0'));
        expect(ka).toEqual(brute(a));
        expect(key(collisions(b, idx(b), 'L0'))).toEqual(ka);
      }),
      { numRuns: RUNS },
    );
  });
  it('collisions and adjacency are rotation-invariant (whole layout turned 90° about the origin)', async () => {
    await fc.assert(
      fc.property(layoutArb, (layout) => {
        const a = build(layout);
        const b = build(layout.map((c) => ({ ...c, gx: -c.gy, gy: c.gx, rot: (((c.rot + 90) % 360) as Rotation) })));
        expect(key(collisions(b, idx(b), 'L0'))).toEqual(key(collisions(a, idx(a), 'L0')));
        const adj = (d: Design) => adjacencies(d, idx(d), 'L0').map((x) => `${x.a}|${x.b}|${x.length}`).sort();
        expect(adj(b)).toEqual(adj(a));
      }),
      { numRuns: RUNS },
    );
  });
  it('shared faces are symmetric', async () => {
    await fc.assert(
      fc.property(rectArb, rectArb, (a, b) => {
        // tolerance below the smallest rect size, as with real containers (TOUCH_TOL 2 mm ≪ 2438 mm)
        const f = sharedFace(a, b, 0.5);
        const g = sharedFace(b, a, 0.5);
        if (f) expect(intersectionArea(a, b)).toBe(0);
        expect(!!f).toBe(!!g);
        if (f && g) expect([f.axis, f.at, f.from, f.to]).toEqual([g.axis, g.at, g.from, g.to]);
      }),
      { numRuns: RUNS },
    );
  });
  it('detects side-by-side and end-to-end adjacency', () => {
    const d = withEntities(design(), box('a', '40hc', 0, 0), box('b', '40hc', 0, 2438), box('c', '20std', 6096 + 3029, 0));
    const adj = adjacencies(d, idx(d), 'L0');
    expect(adj.map((x) => [x.a, x.b, x.axis, x.length])).toEqual([
      ['a', 'b', 'y', 12192],
      ['a', 'c', 'x', 2438],
    ]);
  });
});

describe('spatial index', () => {
  it('incremental updates equal a rebuild', async () => {
    await fc.assert(
      fc.property(layoutArb, fc.array(fc.tuple(fc.nat(9), fc.integer({ min: -5000, max: 5000 }), fc.boolean()), { maxLength: 8 }), (layout, ops) => {
        let d = build(layout, 0, 0, 2);
        const inc = idx(d);
        for (const [i, dx, del] of ops) {
          const ids = Object.keys(d.entities);
          const id = ids[i % ids.length];
          if (!id) break;
          const ents = { ...d.entities };
          if (del) delete ents[id];
          else ents[id] = { ...(ents[id] as ContainerEntity), cx: (ents[id] as ContainerEntity).cx + dx, levelId: dx > 0 ? 'L1' : 'L0' };
          d = { ...d, entities: ents };
          inc.update(d, [id]);
        }
        const full = idx(d);
        for (const l of ['L0', 'L1']) expect(inc.all(l).map((x) => `${x.id}:${x.minX},${x.minY}`).sort()).toEqual(full.all(l).map((x) => `${x.id}:${x.minX},${x.minY}`).sort());
        expect(inc.size()).toBe(full.size());
      }),
      { numRuns: 2000 },
    );
  });
  it('moves hosted openings with their container', () => {
    let d = withEntities(design(), box('a', '20std', 0, 0), { id: 'o', levelId: 'L0', kind: 'opening', type: 'door', hostId: 'a', side: 'N', offsetMm: 3029, widthMm: 900, heightMm: 2000, sillMm: 0 });
    const s = idx(d);
    d = { ...d, entities: { ...d.entities, a: { ...(d.entities.a as ContainerEntity), cx: 10_000 } } };
    s.update(d, ['a']);
    expect(s.get('o')!.minX).toBeCloseTo(10_000 - 450 - 150); // half width + half the opening band
  });
});

describe('snapping', () => {
  const opt = { tolerance: 300, grid: 152.4, objectSnap: true };
  it('snaps faces and corners to nearby containers', () => {
    const fixed = containerRect(box('f', '20std', 0, 0));
    const moving = containerRect(box('m', '20std', 0, 0));
    // drop the moving box roughly end-to-end east of the fixed one, a bit off in y
    const r = snapMove([moving], 6058 + 120, 80, [fixed], opt);
    expect(r).toMatchObject({ dx: 6058, dy: 0, snappedX: 'object', snappedY: 'object' });
    expect(r.guides).toHaveLength(2);
  });
  it('falls back to the grid when nothing is in range', () => {
    const moving = containerRect(box('m', '20std', 0, 0));
    const r = snapMove([moving], 1000, -1000, [], opt);
    expect(r.snappedX).toBe('grid');
    expect((moving.minX + r.dx) / 152.4).toBeCloseTo(Math.round((moving.minX + r.dx) / 152.4), 9);
    expect(snapMove([moving], 1000, 1000, [], { ...opt, grid: 0 })).toMatchObject({ dx: 1000, dy: 1000 });
  });
  it("a row of ten 20' boxes placed by snapping measures 198'-9\" (ISO 6058 mm each)", () => {
    const d = design();
    const s = new SpatialIndex();
    s.rebuild(d);
    for (let i = 0; i < 10; i++) {
      // the user drops each box roughly against the previous one (up to ±250 mm off)
      const rough = box(`b${i}`, '20std', i * 6058 + ((i * 7919) % 500) - 250, ((i * 104_729) % 400) - 200);
      const r0 = containerRect({ ...rough, cx: 0, cy: 0 });
      const targets = snapTargets(s, ['L0'], [r0], new Set(), rough.cx, rough.cy, opt.tolerance);
      const res = i === 0 ? { dx: 0, dy: 0 } : snapMove([r0], rough.cx, rough.cy, targets, opt);
      withEntities(d, box(`b${i}`, '20std', res.dx, res.dy));
      s.update(d, [`b${i}`]);
    }
    const all = Object.values(d.entities).map((e) => containerRect(e as ContainerEntity));
    const extent = Math.max(...all.map((r) => r.maxX)) - Math.min(...all.map((r) => r.minX));
    expect(extent).toBe(60_580);
    expect(collisions(d, s, 'L0')).toEqual([]);
  });
  it('point snap prefers container corners, then the grid', () => {
    const d = withEntities(design(), box('a', '20std', 0, 0));
    const s = idx(d);
    expect(snapPoint({ x: 3000, y: 1200 }, d, s, 'L0', opt)).toEqual({ p: { x: 3029, y: 1219 }, snapped: 'corner' });
    expect(snapPoint({ x: 9000, y: 9000 }, d, s, 'L0', opt).snapped).toBe('grid');
  });
  it('finds the nearest wall for an opening and keeps it on the wall', () => {
    const d = withEntities(design(), box('a', '20std', 0, 0));
    const s = idx(d);
    const w = nearestWall({ x: 2900, y: -1300 }, d, s, 'L0', 914.4, 500)!;
    expect(w).toMatchObject({ hostId: 'a', side: 'N' });
    expect(w.offsetMm).toBeCloseTo(6058 - 457.2);
    expect(nearestWall({ x: 0, y: -5000 }, d, s, 'L0', 900, 500)).toBeNull();
  });
});

describe('support screening and spaces', () => {
  it('classifies stacked containers', () => {
    const d = withEntities(
      design(2),
      box('g1', '40hc', 0, 0),
      box('g2', '40hc', 0, 2438),
      box('ok', '40hc', 0, 0, 0, 'L1'), // castings on castings
      box('mid', '20std', 0, 1219, 0, 'L1'), // straddles two boxes: corners bear on roofs
      box('over', '20std', 6000, 0, 0, 'L1'), // cantilevers past the east end
    );
    const r = Object.fromEntries(supportCheck(d, idx(d)).map((x) => [x.id, x.status]));
    expect(r).toEqual({ g1: 'ground', g2: 'ground', ok: 'castings', mid: 'bearing-needs-engineering', over: 'unsupported' });
    const rot = withEntities(design(2), box('g', '20std', 0, 0), box('u', '20std', 0, 0, 180, 'L1'));
    expect(supportCheck(rot, idx(rot)).find((x) => x.id === 'u')!.status).toBe('castings');
  });
  it('joined containers form one space with union gross area and typical net area', () => {
    const d = withEntities(design(), box('a', '40hc', 0, 0), box('b', '40hc', 0, 2438), box('c', '20std', 50_000, 0), {
      id: 'j',
      levelId: 'L0',
      kind: 'join',
      a: 'a',
      b: 'b',
      status: 'preliminary-engineering',
    });
    d.spaces['a+b'] = { use: 'living', name: 'Great room' };
    const sp = detectSpaces(d);
    expect(sp.map((s) => s.key)).toEqual(['a+b', 'c']);
    expect(sp[0]!.grossAreaMm2).toBe(2 * 12192 * 2438);
    expect(sp[0]!.netAreaMm2).toBe(2 * 12032 * 2352);
    expect(sp[0]!.tag).toEqual({ use: 'living', name: 'Great room' });
    expect(sp[1]!.tag.use).toBe('unassigned');
    // moving b away breaks the join: two spaces, and the join is reported
    (d.entities.b as ContainerEntity).cy = 9000;
    expect(detectSpaces(d)).toHaveLength(3);
    expect(brokenJoins(d).map((j) => j.id)).toEqual(['j']);
  });
});
