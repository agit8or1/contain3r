import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { emptyDesign, levelElevationsMm, type Design } from '@contain3r/model/v4';
import {
  DesignScene,
  EXPLODE_GAP_MM,
  VIEW_CATEGORIES,
  VIEW_PRESETS,
  buildCollisionWorld,
  explodeOffsetsMm,
  hiddenBuckets,
  levelAtFeet,
  minimapProject,
  minimapShapes,
  minimapUnproject,
  normaliseView3D,
  orthoHalfSize,
  pickableBucket,
  presetOf,
} from '../src/index.js';
import { BUCKETS } from '../src/parts.js';

/** One 40' HC with a door and a bed on the ground, one container above. */
function home(): Design {
  const d = emptyDesign('view modes');
  const g = d.levels[0]!.id;
  d.levels.push({ id: 'up', name: 'Level 2' });
  d.entities.a = { id: 'a', levelId: g, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.door = { id: 'door', levelId: g, kind: 'opening', type: 'door', hostId: 'a', side: 'S', offsetMm: 2000, widthMm: 900, heightMm: 2032, sillMm: 0 };
  d.entities.bed = { id: 'bed', levelId: g, kind: 'furniture', type: 'bedQueen', cx: 3000, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', levelId: 'up', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  return d;
}
const down = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x / 1000, 100, z / 1000), new THREE.Vector3(0, -1, 0));

describe('view settings', () => {
  it('normalise: unknown categories dropped, order canonical, opacity clamped, bad values defaulted', () => {
    expect(normaliseView3D({ hidden: ['ceilings', 'bogus', 'roofs', 'roofs'], wallOpacity: 0, projection: 'iso', explode: 'yes', minimap: false })).toEqual({
      hidden: ['roofs', 'ceilings'],
      wallOpacity: 0.15,
      projection: 'perspective',
      explode: false,
      minimap: false,
      lockEdits: false,
    });
    expect(normaliseView3D(null)).toEqual({ hidden: [], wallOpacity: 1, projection: 'perspective', explode: false, minimap: true, lockEdits: false });
    expect(normaliseView3D({ lockEdits: true }).lockEdits).toBe(true);
    expect(normaliseView3D({ lockEdits: 'yes' }).lockEdits).toBe(false);
  });
  it('every scene bucket belongs to one category (what hangs from a ceiling: to Ceilings and Electrical); presets are recognised', () => {
    const seen = VIEW_CATEGORIES.flatMap((c) => c.buckets);
    const twice = seen.filter((b, i) => seen.indexOf(b) !== i);
    expect(twice).toEqual(['overhead']);
    for (const c of ['ceilings', 'electrical'] as const) expect(hiddenBuckets([c]).has('overhead'), c).toBe(true);
    for (const b of BUCKETS) expect(seen, b).toContain(b);
    expect(hiddenBuckets(['roofs'])).toEqual(new Set(['roof', 'gable']));
    expect(presetOf([])).toBe('full');
    expect(presetOf(['ceilings', 'roofs'])).toBe('dollhouse');
    expect(presetOf(['furniture'])).toBe('custom');
    expect(VIEW_PRESETS.roofOff).toEqual(['roofs']);
  });
  it('picking: hidden categories never; walls only while mostly opaque', () => {
    const s = { hidden: ['furniture'] as const, wallOpacity: 1 };
    expect(pickableBucket('furniture', { ...s, hidden: ['furniture'] })).toBe(false);
    expect(pickableBucket('container', { ...s, hidden: [] })).toBe(true);
    expect(pickableBucket('container', { hidden: [], wallOpacity: 0.3 })).toBe(false);
    expect(pickableBucket('floor', { hidden: [], wallOpacity: 0.3 })).toBe(true);
  });
  it('exploded offsets, orthographic frustum matching the perspective view, level at the feet', () => {
    expect(explodeOffsetsMm(3, true)).toEqual([0, EXPLODE_GAP_MM, 2 * EXPLODE_GAP_MM]);
    expect(explodeOffsetsMm(3, false)).toEqual([0, 0, 0]);
    const o = orthoHalfSize(20, 45, 2);
    expect(o.halfH).toBeCloseTo(20 * Math.tan((22.5 * Math.PI) / 180), 6);
    expect(o.halfW).toBeCloseTo(o.halfH * 2, 6);
    expect(levelAtFeet([0, 2896], 0)).toBe(0);
    expect(levelAtFeet([0, 2896], 2896 + 148)).toBe(1);
    expect(levelAtFeet([0, 2896], 2700)).toBe(1); // within a step of the upper floor (a landing)
    expect(levelAtFeet([0, 2896], 1500)).toBe(0); // halfway up the stair
  });
});

describe('scene: hidden categories, see-through walls, exploded levels', () => {
  const d = home();
  const sc = new DesignScene();
  sc.sync(d);
  it('no roof: a ray from above passes the hidden roof panels to the ceiling; dollhouse reaches the floor or the bed', () => {
    expect(sc.pick(down(3000, 0))?.id).toBe('b'); // the upper container's roof
    sc.setLevelVisible((lid) => lid !== 'up');
    expect(sc.pick(down(3000, 0))?.id).toBe('a');
    const canPick = (h: ReturnType<typeof hiddenBuckets>) => (b: Parameters<typeof pickableBucket>[0]) => !h.has(b);
    const roofOff = hiddenBuckets(['roofs']);
    sc.setHiddenBuckets(roofOff);
    const root = sc.root;
    const roofMeshes: THREE.Object3D[] = [];
    root.traverse((o) => o.userData.bucket === 'roof' && roofMeshes.push(o));
    expect(roofMeshes.length).toBeGreaterThan(0);
    expect(roofMeshes.every((m) => !m.visible)).toBe(true);
    const doll = hiddenBuckets(['roofs', 'ceilings']);
    sc.setHiddenBuckets(doll);
    expect(sc.pick(down(3000, 0), [], canPick(doll))?.id).toBe('bed');
    sc.setHiddenBuckets(hiddenBuckets(['roofs', 'ceilings', 'furniture']));
    expect(sc.pick(down(3000, 0))?.id).toBe('a'); // the floor
    sc.setHiddenBuckets(new Set());
    sc.setLevelVisible(() => true);
  });
  it('a bucket created after hiding is hidden too; see-through walls are transparent and stay so when walls are added', () => {
    sc.setHiddenBuckets(hiddenBuckets(['stairs']));
    const d2 = structuredClone(d);
    d2.entities.st = { id: 'st', levelId: d.levels[0]!.id, kind: 'outdoor', type: 'stairs', cx: 20000, cy: 0, rot: 0, widthMm: 1000, depthMm: 3600 };
    sc.sync(d2, ['st']);
    const stairs: THREE.Object3D[] = [];
    sc.root.traverse((o) => o.userData.bucket === 'stair' && stairs.push(o));
    expect(stairs.length).toBeGreaterThan(0);
    expect(stairs.every((m) => !m.visible)).toBe(true);
    sc.setHiddenBuckets(new Set());
    sc.setWallOpacity(0.3);
    const mat = (b: string) => {
      let m: THREE.Material | null = null;
      sc.root.traverse((o) => {
        if (o.userData.bucket === b) m = (o as THREE.Mesh).material as THREE.Material;
      });
      return m as unknown as THREE.Material;
    };
    expect(mat('container').transparent).toBe(true);
    expect(mat('container').opacity).toBeCloseTo(0.3);
    expect(mat('floor').transparent).toBe(false);
    sc.setWallOpacity(1);
    expect(mat('container').transparent).toBe(false);
  });
  it('exploded: the upper level is drawn a gap higher, picking and bounds follow; turning it off restores', () => {
    const ev = levelElevationsMm(d);
    sc.setExplode(EXPLODE_GAP_MM);
    expect(sc.levelDisplayOffsetMm('up')).toBe(EXPLODE_GAP_MM);
    const b = sc.boundsM();
    sc.setExplode(0);
    const b0 = sc.boundsM();
    expect(b.max.y - b0.max.y).toBeCloseTo(EXPLODE_GAP_MM / 1000, 3);
    expect(sc.levelElevationMm('up')).toBe(ev[1]); // the real elevation is unchanged
  });
});

describe('mini-map', () => {
  const d = home();
  const w = buildCollisionWorld(d);
  it('shows the floor and the walls, door and bed around the walker on the ground floor, not the level above', () => {
    const sh = minimapShapes(w, 0, 0, 148, 12000);
    const kinds = new Set(sh.map((s) => s.kind));
    expect(kinds).toEqual(new Set(['floor', 'wall', 'door', 'furniture']));
    expect(sh[0]!.kind).toBe('floor'); // floors are drawn first
    // standing on the upper floor: its floor, no bed
    const up = minimapShapes(w, 0, 0, 2896 + 148, 12000);
    expect(up.some((s) => s.kind === 'furniture')).toBe(false);
    expect(up.some((s) => s.kind === 'floor')).toBe(true);
  });
  it('projection round-trips; north is up', () => {
    const c = { x: 1000, z: -2000 };
    const [u, v] = minimapProject(1000, -2000 - 4000, c, 180, 16000);
    expect([u, v]).toEqual([90, 90 - 45]);
    const p = minimapUnproject(u, v, c, 180, 16000);
    expect(p.x).toBeCloseTo(1000);
    expect(p.z).toBeCloseTo(-6000);
  });
});
