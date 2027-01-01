import * as THREE from 'three';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { applyPatches, enablePatches, produceWithPatches } from 'immer';
import { sampleDesign, type ContainerEntity, type JoinEntity, CONTAINER_SPECS, emptyDesign, levelElevationsMm, stairRisers, type Design, type Entity, type Rotation, type SpecId } from '@contain3r/model/v4';
import { SpatialIndex, entityRect, openingHost, openingPlacement, supportCheck } from '@contain3r/geometry';
import { DesignScene, SHAPES, STRUCTURE_PARTS, WALL_BASE_MM, buildStructureOverlay, entityParts, partPlanRect, shellDims } from '../src/index.js';

enablePatches();
const RUNS = Math.min(200, Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PROP_RUNS ?? 200));
const ROTS: Rotation[] = [0, 90, 180, 270];

/** A design with every element type on two levels. */
function everything(): Design {
  const d = emptyDesign('all types');
  const g = d.levels[0]!.id;
  d.levels.push({ id: 'up', name: 'Level 2' });
  const add = (e: Entity) => (d.entities[e.id] = e);
  let x = 0;
  for (const spec of Object.keys(CONTAINER_SPECS) as SpecId[])
    for (const rot of ROTS) {
      add({ id: `c-${spec}-${rot}`, levelId: g, kind: 'container', spec, cx: x, cy: 0, rot });
      x += 15000;
    }
  add({ id: 'c-custom', levelId: g, kind: 'container', spec: 'custom', custom: { lengthMm: 7000, widthMm: 3000, heightMm: 3200 }, cx: 0, cy: 20000, rot: 90 });
  add({ id: 'c-up', levelId: 'up', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 });
  for (const side of ['N', 'E', 'S', 'W'] as const) add({ id: `o-${side}`, levelId: g, kind: 'opening', type: side === 'N' ? 'door' : 'window', hostId: 'c-40hc-90', side, offsetMm: 800, widthMm: 900, heightMm: 2000, sillMm: side === 'N' ? 0 : 900 });
  add({ id: 'w-diag', levelId: g, kind: 'wall', type: 'interior', x1: 1000, y1: 30000, x2: 5000, y2: 33000, thicknessMm: 100.6 });
  add({ id: 'w-h', levelId: g, kind: 'wall', type: 'partition', x1: 10000, y1: 30000, x2: 14000, y2: 30000, thicknessMm: 51.8 });
  add({ id: 'o-wall', levelId: g, kind: 'opening', type: 'door', hostId: 'w-diag', side: 'S', offsetMm: 2500, widthMm: 900, heightMm: 2032, sillMm: 0 });
  add({ id: 'o-free', levelId: g, kind: 'opening', type: 'window', hostId: null, cx: 20000, cy: 30000, rot: 90, widthMm: 1200, heightMm: 900, sillMm: 900 });
  add({ id: 'f-bed', levelId: g, kind: 'furniture', type: 'bedQueen', cx: 30000, cy: 30000, rot: 90 });
  add({ id: 'od-deck', levelId: g, kind: 'outdoor', type: 'deck', cx: 40000, cy: 30000, rot: 0, widthMm: 6000, depthMm: 3000 });
  add({ id: 'od-stairs', levelId: g, kind: 'outdoor', type: 'stairs', cx: 50000, cy: 30000, rot: 270, widthMm: 1000, depthMm: 3600 });
  add({ id: 'od-roof', levelId: 'up', kind: 'outdoor', type: 'roofFlat', cx: 0, cy: 0, rot: 0, widthMm: 12500, depthMm: 2800 });
  add({ id: 'od-gable', levelId: 'up', kind: 'outdoor', type: 'roofPitched', cx: 0, cy: 10000, rot: 90, widthMm: 12500, depthMm: 2800 });
  return d;
}

const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;

describe('2D/3D consistency (ROADMAP Phase 3 acceptance)', () => {
  const d = everything();
  const s = new DesignScene();
  s.sync(d);
  const elev = levelElevationsMm(d);
  it('every element type: 3D plan bounds match the 2D footprint within 1 mm', () => {
    for (const e of Object.values(d.entities)) {
      const b = s.entityBoxMm(e.id);
      expect(b, e.id).not.toBeNull();
      if (e.kind === 'opening') {
        // openings: frame and leaves span exactly the opening along its wall, centred on it, from
        // the finished floor + sill (container floor for container openings)
        const host = openingHost(d, e);
        const p = openingPlacement(e, host)!;
        const cx = (b!.min.x + b!.max.x) / 2;
        const cz = (b!.min.z + b!.max.z) / 2;
        expect(near((cx - p.center.x) * p.dir.x + (cz - p.center.y) * p.dir.y, 0), e.id).toBe(true);
        const along = Math.abs(p.dir.x) * (b!.max.x - b!.min.x) + Math.abs(p.dir.y) * (b!.max.z - b!.min.z);
        if (Math.abs(p.dir.x) < 1e-9 || Math.abs(p.dir.y) < 1e-9) expect(near(along, e.widthMm), e.id).toBe(true);
        const floor = host?.kind === 'container' ? shellDims(host).floorTopMm : host?.kind === 'wall' ? WALL_BASE_MM : 0;
        expect(near(b!.min.y - elev[d.levels.findIndex((l) => l.id === e.levelId)]!, floor + e.sillMm), e.id).toBe(true);
        continue;
      }
      const r = entityRect(d, e)!;
      if (e.kind === 'wall') {
        // the 2D wall rect is the segment's box grown by half the thickness on every side; the 3D
        // box is the exact oriented wall. Compare the oriented size instead.
        const parts = entityParts(d, e, 2896).filter((x) => x.bucket === 'wall');
        const prs = parts.map((x) => partPlanRect(x));
        const pr = { minX: Math.min(...prs.map((x) => x.minX)), maxX: Math.max(...prs.map((x) => x.maxX)), minY: Math.min(...prs.map((x) => x.minY)), maxY: Math.max(...prs.map((x) => x.maxY)) };
        expect(near(b!.min.x, pr.minX) && near(b!.max.x, pr.maxX) && near(b!.min.z, pr.minY) && near(b!.max.z, pr.maxY), e.id).toBe(true);
        expect(near((b!.min.x + b!.max.x) / 2, (r.minX + r.maxX) / 2) && near((b!.min.z + b!.max.z) / 2, (r.minY + r.maxY) / 2), e.id).toBe(true);
        continue;
      }
      expect([b!.min.x, b!.max.x, b!.min.z, b!.max.z].map((v, i) => near(v, [r.minX, r.maxX, r.minY, r.maxY][i]!)), e.id).toEqual([true, true, true, true]);
    }
  });
  it('containers stand on their level: bottom at the level elevation, top at elevation + height', () => {
    const up = s.entityBoxMm('c-up')!;
    expect(near(up.min.y, elev[1]!)).toBe(true);
    expect(near(up.max.y, elev[1]! + 2896)).toBe(true);
    expect(near(s.entityBoxMm('c-custom')!.max.y, 3200)).toBe(true);
  });
  it('stairs rise exactly one floor-to-floor height with the computed risers', () => {
    const b = s.entityBoxMm('od-stairs')!;
    expect(near(b.max.y - b.min.y, elev[1]!)).toBe(true);
    const n = stairRisers(d.entities['od-stairs'] as never, elev[1]!).risers;
    expect(entityParts(d, d.entities['od-stairs']!, elev[1]!)).toHaveLength(n);
  });
});

/** Random edit on a design: add, move, rotate, resize or delete something. */
function edit(d: Design, rnd: () => number): Design {
  const ids = Object.keys(d.entities);
  const pick = () => ids[Math.floor(rnd() * ids.length)]!;
  const [next] = produceWithPatches(d, (x) => {
    const r = rnd();
    const lv = x.levels[Math.floor(rnd() * x.levels.length)]!.id;
    if (r < 0.3 || !ids.length) {
      const id = `n${Math.floor(rnd() * 1e9)}`;
      const k = rnd();
      if (k < 0.5) x.entities[id] = { id, levelId: lv, kind: 'container', spec: rnd() < 0.5 ? '20std' : '40hc', cx: rnd() * 50000, cy: rnd() * 50000, rot: ROTS[Math.floor(rnd() * 4)]! };
      else if (k < 0.7) x.entities[id] = { id, levelId: lv, kind: 'wall', type: 'interior', x1: rnd() * 9000, y1: rnd() * 9000, x2: rnd() * 9000 + 200, y2: rnd() * 9000, thicknessMm: 100 };
      else if (k < 0.85) x.entities[id] = { id, levelId: lv, kind: 'furniture', type: 'sofa', cx: rnd() * 9000, cy: rnd() * 9000, rot: 0 };
      else if (k < 0.92) x.entities[id] = { id, levelId: lv, kind: 'outdoor', type: rnd() < 0.5 ? 'stairs' : 'stairsInterior', cx: rnd() * 9000, cy: rnd() * 9000, rot: 0, widthMm: 1000, depthMm: 3000 };
      else {
        // a join between two random containers (valid only when they share a face)
        const cs = ids.filter((i) => x.entities[i]!.kind === 'container');
        if (cs.length > 1) x.entities[id] = { id, levelId: lv, kind: 'join', a: cs[Math.floor(rnd() * cs.length)]!, b: cs[Math.floor(rnd() * cs.length)]!, status: 'preliminary-engineering' };
      }
      // an opening on a random existing container or wall
      const host = ids.length ? x.entities[pick()] : undefined;
      if (host && (host.kind === 'container' || host.kind === 'wall')) {
        const oid = `${id}o`;
        x.entities[oid] = { id: oid, levelId: host.levelId, kind: 'opening', type: 'door', hostId: host.id, side: 'N', offsetMm: 600, widthMm: 900, heightMm: 2000, sillMm: 0 };
      }
    } else if (r < 0.6) {
      const e = x.entities[pick()]!;
      if ('cx' in e) {
        e.cx += (rnd() - 0.5) * 4000;
        e.cy += (rnd() - 0.5) * 4000;
      } else if (e.kind === 'wall') e.x2 += 500;
    } else if (r < 0.75) {
      const e = x.entities[pick()]!;
      if (e.kind === 'container') e.spec = e.spec === '40hc' ? '20std' : '40hc'; // changes level height too
    } else {
      const id = pick();
      delete x.entities[id];
      for (const k in x.entities) {
        const o = x.entities[k]!;
        if (o.kind === 'opening' && o.hostId === id) delete x.entities[k];
      }
    }
  });
  return next;
}

function signature(s: DesignScene, d: Design): string[] {
  return Object.keys(d.entities)
    .sort()
    .map((id) => {
      const b = s.entityBoxMm(id);
      return b ? `${id}:${[b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map((v) => v.toFixed(3)).join(',')}|${s.entityInstances(id).join(';')}` : `${id}:-`;
    });
}

function geometries(root: THREE.Object3D): number {
  const set = new Set<string>();
  root.traverse((o) => {
    const g = (o as THREE.Mesh).geometry;
    if (g) set.add(g.uuid);
  });
  return set.size;
}

describe('incremental scene updates', () => {
  it('incremental sync gives the same scene as a full rebuild over random edit sequences', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 2 ** 31 }), (seed) => {
        let state = seed;
        const rnd = () => ((state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
        let d = everything();
        const inc = new DesignScene();
        inc.sync(d);
        for (let i = 0; i < 12; i++) {
          const next = edit(d, rnd);
          const dirty = new Set([...Object.keys(d.entities), ...Object.keys(next.entities)].filter((id) => d.entities[id] !== next.entities[id]));
          inc.sync(next, dirty);
          d = next;
        }
        const full = new DesignScene();
        full.sync(d);
        expect(signature(inc, d)).toEqual(signature(full, d));
        inc.dispose();
        full.dispose();
      }),
      { numRuns: RUNS, examples: [[1650566490]] }, // a wall that only ends at a container that changes
    );
  }, 300_000);
  it('what stands over the line of two containers follows when they are joined, parted or moved', () => {
    const d = structuredClone(sampleDesign('courtyard-ten')!);
    const j = Object.values(d.entities).find((e) => e.kind === 'join' && !e.removal) as JoinEntity;
    const [a, b] = [d.entities[j.a], d.entities[j.b]] as ContainerEntity[];
    d.entities['on-line'] = { id: 'on-line', levelId: a!.levelId, kind: 'furniture', type: 'coffeeTable', cx: (a!.cx + b!.cx) / 2, cy: (a!.cy + b!.cy) / 2, rot: 0 };
    const parted: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([k]) => k !== j.id)) };
    const away: Design = { ...d, entities: { ...d.entities, [b!.id]: { ...b!, cx: b!.cx + 40_000 } } };
    const fresh = (x: Design) => { const s = new DesignScene(); s.sync(x); const q = signature(s, x); s.dispose(); return q; };
    const s = new DesignScene();
    s.sync(d);
    for (const [next, id] of [[parted, j.id], [d, j.id], [away, b!.id], [d, b!.id]] as const) {
      s.sync(next, [id]);
      expect(signature(s, next)).toEqual(fresh(next));
    }
    expect(fresh(parted)).not.toEqual(fresh({ ...parted, entities: { ...d.entities } }));
    s.dispose();
  });
  it('what stands over the line of two containers follows when they are joined, parted or moved', () => {
    const d = structuredClone(sampleDesign('courtyard-ten')!);
    const j = Object.values(d.entities).find((e) => e.kind === 'join' && !e.removal) as JoinEntity;
    const [a, b] = [d.entities[j.a], d.entities[j.b]] as ContainerEntity[];
    d.entities['on-line'] = { id: 'on-line', levelId: a!.levelId, kind: 'furniture', type: 'coffeeTable', cx: (a!.cx + b!.cx) / 2, cy: (a!.cy + b!.cy) / 2, rot: 0 };
    const parted: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([k]) => k !== j.id)) };
    const away: Design = { ...d, entities: { ...d.entities, [b!.id]: { ...b!, cx: b!.cx + 40_000 } } };
    const fresh = (x: Design) => { const s = new DesignScene(); s.sync(x); const q = signature(s, x); s.dispose(); return q; };
    const s = new DesignScene();
    s.sync(d);
    for (const [next, id] of [[parted, j.id], [d, j.id], [away, b!.id], [d, b!.id]] as const) {
      s.sync(next, [id]);
      expect(signature(s, next)).toEqual(fresh(next));
    }
    expect(fresh(parted)).not.toEqual(fresh({ ...parted, entities: { ...d.entities } }));
    s.dispose();
  });
  it('GPU geometry count stays constant after 1,000 random edits (pitched roofs aside)', () => {
    let state = 7;
    const rnd = () => ((state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    let d = everything();
    const s = new DesignScene();
    s.sync(d);
    const before = geometries(s.root);
    const shapes0 = s.shapes.size;
    for (let i = 0; i < 1000; i++) {
      const next = edit(d, rnd);
      s.sync(next, new Set([...Object.keys(d.entities), ...Object.keys(next.entities)].filter((id) => d.entities[id] !== next.entities[id])));
      d = next;
    }
    // shared box + the shared shape geometries (corrugation, posts, castings, bars: a fixed set)
    // + one geometry per pitched roof still present
    const gables = Object.values(d.entities).filter((e) => e.kind === 'outdoor' && e.type === 'roofPitched').length;
    expect(s.shapes.size).toBeLessThanOrEqual(SHAPES.length - 1);
    expect(geometries(s.root)).toBe(1 + s.shapes.size + gables);
    expect(before).toBe(1 + shapes0 + 1);
  });
  it('undo via inverse patches restores the scene exactly', () => {
    const d0 = everything();
    const s = new DesignScene();
    s.sync(d0);
    const sig0 = signature(s, d0);
    const [d1, , inv] = produceWithPatches(d0, (x) => {
      (x.entities['c-40hc-90'] as { cx: number }).cx += 3000;
      delete x.entities['w-h'];
    });
    s.sync(d1, ['c-40hc-90', 'w-h']);
    const d2 = applyPatches(d1, inv);
    s.sync(d2, ['c-40hc-90', 'w-h']);
    expect(signature(s, d2)).toEqual(sig0);
  });
});

describe('picking and level isolation', () => {
  const d = everything();
  const s = new DesignScene();
  s.sync(d);
  const down = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x / 1000, 100, z / 1000), new THREE.Vector3(0, -1, 0));
  it('a ray from above hits the topmost item (the roof on level 2); hiding that level reveals the one below', () => {
    expect(s.pick(down(0, 500))?.id).toBe('od-roof');
    s.setLevelVisible((lid) => lid !== 'up');
    expect(s.pick(down(0, 500))?.id).toBe('c-10std-0');
    s.setLevelVisible(() => true);
  });
  it('a section cut lets picks pass through what it removes', () => {
    const between = new THREE.Plane(new THREE.Vector3(0, -1, 0), 3.0); // keep y <= 3 m: under level 2
    expect(s.pick(down(0, 500), [between])?.id).toBe('c-10std-0');
    const through = new THREE.Plane(new THREE.Vector3(0, -1, 0), 2.0); // cuts the ground box itself
    const hit = s.pick(down(0, 500), [through]); // the box is hollow: the ray reaches its floor
    expect(hit?.id).toBe('c-10std-0');
    expect(hit!.point.y).toBeCloseTo(shellDims(d.entities['c-10std-0'] as never).floorTopMm / 1000, 3);
  });
  it('selection recolours instances without rebuilding them', () => {
    const before = signature(s, d);
    s.setFlags({ selection: new Set(['c-up', 'od-gable']) });
    expect(signature(s, d)).toEqual(before);
    expect(s.stats().entities).toBe(Object.values(d.entities).length);
  });
});

describe('scene lifecycle', () => {
  it('flags before content, hover/error colours, deleted levels, bounds, unknown ids and disposal', () => {
    const s = new DesignScene();
    s.setFlags({ hover: 'c-up' }); // before any document: stored, applied on first sync
    expect(s.boundsM().isEmpty()).toBe(true);
    const d = everything();
    s.setDoubleSided(true); // applies to meshes created later too
    s.sync(d);
    const box = (id: string) => s.entityBoxMm(id)!;
    expect(box('c-up').min.y).toBeCloseTo(s.levelElevationMm('up'), 6);
    expect(s.entityBoxMm('nope')).toBeNull();
    expect(s.levelHeightMm('up')).toBe(2896);
    expect(s.levelElevationMm('gone')).toBe(0);
    s.setFlags({ hover: 'od-deck', errorIds: new Set(['c-up']) });
    s.setFlags({ hover: null, errorIds: new Set() });
    expect(s.boundsM().isEmpty()).toBe(false);
    // delete level 2 and everything on it
    const d2: Design = { ...d, levels: d.levels.slice(0, 1), entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => e.levelId !== 'up')) };
    s.sync(d2, ['c-up', 'od-roof', 'od-gable']);
    expect(s.stats().levels).toBe(1);
    expect(s.entityBoxMm('c-up')).toBeNull();
    expect(s.isLevelVisible('up')).toBe(false);
    s.setDoubleSided(false);
    s.dispose();
  });
});

describe('structural overlay (preliminary screen)', () => {
  it('counts castings by status, merges shared ground support points, and flags wall removals', () => {
    const d = emptyDesign();
    const g = d.levels[0]!.id;
    d.levels.push({ id: 'L1', name: 'L1' });
    d.entities.a = { id: 'a', levelId: g, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    d.entities.b = { id: 'b', levelId: g, kind: 'container', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
    d.entities.j = { id: 'j', levelId: g, kind: 'join', a: 'a', b: 'b', status: 'preliminary-engineering' };
    d.entities.u = { id: 'u', levelId: 'L1', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 }; // on castings
    d.entities.v = { id: 'v', levelId: 'L1', kind: 'container', spec: '20std', cx: 0, cy: 2438, rot: 0 }; // mid-roof
    d.entities.w = { id: 'w', levelId: 'L1', kind: 'container', spec: '20std', cx: 6096, cy: 0, rot: 0 }; // half over a's roof, half cantilevered
    const idx = new SpatialIndex();
    idx.rebuild(d);
    const o = buildStructureOverlay(d, supportCheck(d, idx), levelElevationsMm(d));
    expect(o.summary.castings.ground).toBe(8);
    expect(o.summary.castings.casting).toBe(4); // u sits on a's castings
    expect(o.summary.castings.roof).toBe(4 + 2); // v on b's roof; w's inner corners on a's roof
    expect(o.summary.castings.none).toBe(2);
    expect(o.summary.supportPoints).toBe(6); // two boxes side by side share two corners
    expect(o.summary.joins).toBe(1);
    expect(o.summary.engineeringItems).toBe(3); // v (roof bearing), w (unsupported corners), the join
    // the wall removal is an outline, never a filled panel: a translucent panel between the two
    // rooms tinted the room next door red in the walkthrough (owner report 2026-12-17)
    expect(o.group.children.map((c) => c.name).sort()).toEqual([...STRUCTURE_PARTS].sort()); // each can be switched off
    const removals = o.group.getObjectByName('wall-removals')!;
    const joins = removals.children.filter((c) => c.name.startsWith('join:'));
    expect(joins).toHaveLength(1);
    expect((joins[0] as THREE.LineLoop).isLineLoop).toBe(true);
    expect(removals.children.some((c) => (c as THREE.Mesh).isMesh && c.name.startsWith('join:'))).toBe(false);
    o.dispose();
  });
});
