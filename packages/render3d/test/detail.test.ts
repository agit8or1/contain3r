/**
 * Visual container detail (realistic-renderer directive §2, §14, §15): corrugation, posts,
 * castings and cargo doors are drawn from the shell boxes and never change them.
 *
 * Hand checks: a 20' standard is 6058 × 2438 × 2591 external. Its side steel runs between the
 * corner posts: 6058 − 2 × 150 = 5758 mm, i.e. floor(5758 / 278) = 20 corrugation periods and
 * (5758 − 20 × 278) / 2 = 99 mm of flat filler at each end.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CONTAINER_SPECS, SPEC_IDS, emptyDesign, type ContainerEntity, type Design, type Entity, type OpeningEntity } from '@contain3r/model/v4';
import { containerRect } from '@contain3r/geometry';
import {
  DesignScene,
  ROOF_CORRUGATION,
  SHAPES,
  WALL_CORRUGATION,
  ShapeLibrary,
  castingGeometry,
  containerVisualParts,
  corrugatedGeometry,
  corrugatedRoofGeometry,
  doorFace,
  entityParts,
  partPlanRect,
  partsContext,
  postGeometry,
  barGeometry,
  profilePoints,
  type Part,
  type VisualPart,
} from '../src/index.js';

const box = (id: string, spec: ContainerEntity['spec'], rot: ContainerEntity['rot'] = 0, extra: Partial<ContainerEntity> = {}): ContainerEntity => ({ id, levelId: 'g', kind: 'container', spec, cx: 1000, cy: -500, rot, ...extra });

function design(...es: Entity[]): Design {
  const d = emptyDesign('detail');
  d.levels = [{ id: 'g', name: 'Ground' }] as Design['levels'];
  for (const e of es) d.entities[e.id] = e;
  return d;
}
const partsOf = (d: Design, id: string, detail: 'full' | 'simple' = 'full') => entityParts(d, d.entities[id]!, 2896, partsContext(d, { detail })) as Part[];
const visualOf = (d: Design, id: string, detail: 'full' | 'simple' = 'full') => containerVisualParts(d.entities[id] as ContainerEntity, partsOf(d, id, detail), detail);

/** Height range of a part (mm). */
const yr = (p: Part) => [p.y0, p.y0 + p.sy] as const;

describe('corrugation geometry', () => {
  for (const [name, g] of [
    ['wall', corrugatedGeometry(WALL_CORRUGATION)],
    ['roof', corrugatedRoofGeometry(ROOF_CORRUGATION)],
    ['post', postGeometry()],
    ['casting', castingGeometry()],
    ['bar', barGeometry()],
  ] as const) {
    it(`${name}: inside the unit box, unit normals, UVs in [0, 1], whole triangles`, () => {
      g.computeBoundingBox();
      const b = g.boundingBox!;
      for (const v of [b.min.x, b.min.y, b.min.z]) expect(v).toBeGreaterThanOrEqual(-0.5 - 1e-6);
      for (const v of [b.max.x, b.max.y, b.max.z]) expect(v).toBeLessThanOrEqual(0.5 + 1e-6);
      const n = g.getAttribute('normal');
      for (let i = 0; i < n.count; i++) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 4);
      const uv = g.getAttribute('uv');
      expect(uv).toBeTruthy();
      if (name === 'wall' || name === 'roof') for (let i = 0; i < uv.count; i++) for (const v of [uv.getX(i), uv.getY(i)]) expect(v >= -1e-6 && v <= 1 + 1e-6).toBe(true);
      const count = g.index ? g.index.count : g.getAttribute('position').count;
      expect(count % 3).toBe(0);
    });
  }

  it('wall sheet: the outer faces point out of the sheet (normals agree with the winding)', () => {
    const g = corrugatedGeometry(WALL_CORRUGATION);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      c.fromBufferAttribute(p, i + 2);
      const face = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      if (face.length() < 1e-9) continue;
      expect(face.normalize().dot(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)))).toBeGreaterThan(0.99);
    }
  });

  it('profile: crest and valley widths follow the profile; full depth used; period closes', () => {
    const pts = profilePoints(WALL_CORRUGATION);
    expect(pts[0]![0]).toBe(-0.5);
    expect(pts.at(-1)![0]).toBe(0.5);
    expect((pts[3]![0] - pts[2]![0]) * WALL_CORRUGATION.pitchMm).toBeCloseTo(72, 6);
    expect((pts[1]![0] - pts[0]![0] + pts[5]![0] - pts[4]![0]) * WALL_CORRUGATION.pitchMm).toBeCloseTo(68, 6);
    // both faces span the full depth; the default outer face reaches the crest face (z = 0.5)
    const g = corrugatedGeometry(WALL_CORRUGATION, { both: true });
    g.computeBoundingBox();
    expect(g.boundingBox!.max.z - g.boundingBox!.min.z).toBeCloseTo(1, 6);
    const o = corrugatedGeometry(WALL_CORRUGATION);
    o.computeBoundingBox();
    expect(o.boundingBox!.max.z).toBeCloseTo(0.5, 6);
    // outer face only: 10 triangles per period (5 segments), every normal facing +z or sideways
    expect(o.getAttribute('position').count / 3).toBe(10);
    const n = o.getAttribute('normal');
    for (let i = 0; i < n.count; i++) expect(n.getZ(i)).toBeGreaterThan(0);
  });

  it('roof sheet: the depth is vertical and the ridges run along local z', () => {
    const g = corrugatedRoofGeometry(ROOF_CORRUGATION);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeCloseTo(0.5, 6);
    g.dispose();
  });
  it('roof sheet (both faces): full depth vertical, full width along z', () => {
    const g = corrugatedGeometry(ROOF_CORRUGATION, { both: true }).rotateX(-Math.PI / 2);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.max.y - b.min.y).toBeCloseTo(1, 6);
    expect(b.max.z - b.min.z).toBeCloseTo(1, 6);
  });

  it('shape library: one geometry per shape, reused, all disposed', () => {
    const lib = new ShapeLibrary(new THREE.BoxGeometry(1, 1, 1));
    const a = lib.get('corrugated');
    expect(lib.get('corrugated')).toBe(a);
    for (const s of SHAPES) lib.get(s);
    expect(lib.size).toBe(SHAPES.length - 1);
    let disposed = 0;
    a.addEventListener('dispose', () => disposed++);
    lib.dispose();
    expect(disposed).toBe(1);
    expect(lib.size).toBe(0);
  });
});

describe('container detail from the shell', () => {
  it("20' standard: 20 corrugation periods and two 99 mm fillers on each long side", () => {
    const d = design(box('a', '20std'));
    const v = visualOf(d, 'a');
    // long sides run along plan x at rot 0: modules turned 0 (maxY) or π (minY, facing out), length = pitch
    const sideModules = v.filter((p) => p.shape === 'corrugated' && Math.abs(Math.sin(p.rotY)) < 1e-9);
    expect(sideModules.filter((p) => p.rotY === 0).length).toBe(20);
    expect(sideModules.length).toBe(2 * 20);
    for (const m of sideModules) expect(m.sx).toBeCloseTo(WALL_CORRUGATION.pitchMm, 6);
    const R = containerRect(d.entities.a as ContainerEntity);
    const fillers = v.filter((p) => p.bucket === 'container' && p.shape === 'box' && p.rotY === 0 && Math.abs(p.sx - 99) < 0.01);
    expect(fillers.length).toBe(4);
    // crests reach 36 mm deep from 7 mm inside the face: never past the external face
    const north = sideModules.filter((p) => p.cz < (R.minY + R.maxY) / 2);
    for (const m of north) {
      expect(m.cz - m.sz / 2).toBeGreaterThanOrEqual(R.minY);
      expect(m.sz).toBeCloseTo(WALL_CORRUGATION.depthMm, 6);
    }
  });

  for (const spec of SPEC_IDS)
    for (const rot of [0, 90, 180, 270] as const)
      it(`${spec} at ${rot}°: every visual part inside the external envelope; corrugated roof, folded posts, eight castings, cargo doors`, () => {
        const c = box('a', spec, rot);
        const d = design(c);
        const v = visualOf(d, 'a');
        const R = containerRect(c);
        const H = CONTAINER_SPECS[spec].external.heightMm;
        for (const p of v) {
          const r = partPlanRect(p);
          expect(r.minX).toBeGreaterThanOrEqual(R.minX - 0.01);
          expect(r.maxX).toBeLessThanOrEqual(R.maxX + 0.01);
          expect(r.minY).toBeGreaterThanOrEqual(R.minY - 0.01);
          expect(r.maxY).toBeLessThanOrEqual(R.maxY + 0.01);
          // locking bars reach into the rails (inside the frame), never above or below the box
          expect(p.y0).toBeGreaterThanOrEqual(-0.01);
          expect(p.y0 + p.sy).toBeLessThanOrEqual(H + 0.01);
        }
        expect(v.filter((p) => p.shape === 'casting').length).toBe(8);
        expect(v.filter((p) => p.shape === 'post').length).toBe(4);
        expect(v.filter((p) => p.shape === 'corrugatedRoof').length).toBeGreaterThan(5);
        // four locking bars on the door end, on its face
        const bars = v.filter((p) => p.shape === 'bar');
        expect(bars.length).toBe(4);
        const f = doorFace(c);
        for (const b of bars) {
          const r = partPlanRect(b);
          if (f === 'maxX') expect(r.maxX).toBeGreaterThan(R.maxX - 100);
          if (f === 'minX') expect(r.minX).toBeLessThan(R.minX + 100);
          if (f === 'maxY') expect(r.maxY).toBeGreaterThan(R.maxY - 100);
          if (f === 'minY') expect(r.minY).toBeLessThan(R.minY + 100);
        }
      });

  it('custom containers get the same detail from their own dimensions', () => {
    const c = box('a', 'custom', 0, { custom: { lengthMm: 8000, widthMm: 2500, heightMm: 3000 } } as Partial<ContainerEntity>);
    const v = visualOf(design(c), 'a');
    expect(v.filter((p) => p.shape === 'corrugated').length).toBeGreaterThan(40);
    expect(v.filter((p) => p.shape === 'bar').length).toBe(4);
  });

  it('door end: local +x of the container, turning with it', () => {
    expect(doorFace({ rot: 0 })).toBe('maxX');
    expect(doorFace({ rot: 90 })).toBe('maxY');
    expect(doorFace({ rot: 180 })).toBe('minX');
    expect(doorFace({ rot: 270 })).toBe('minY');
  });

  it('an opening cut into the door end: no cargo doors, the end stays corrugated around the hole', () => {
    const c = box('a', '20std');
    const o: OpeningEntity = { id: 'o', levelId: 'g', kind: 'opening', type: 'window', hostId: 'a', side: 'E', offsetMm: 1219, widthMm: 900, heightMm: 1200, sillMm: 900 } as unknown as OpeningEntity;
    const d = design(c, o);
    const v = visualOf(d, 'a');
    expect(v.filter((p) => p.shape === 'bar').length).toBe(0);
    expect(v.filter((p) => p.shape === 'corrugated' && p.rotY !== 0).length).toBeGreaterThan(4);
  });

  it('simple detail (large designs): every part drawn as its box', () => {
    const d = design(box('a', '40hc'));
    const raw = partsOf(d, 'a', 'simple');
    const v = visualOf(d, 'a', 'simple');
    expect(v.length).toBe(raw.length);
    expect(v.every((p) => p.shape === 'box')).toBe(true);
  });

  it('the shell boxes (collision, navigation, bounds) do not change: detail is drawn, not modelled', () => {
    const d = design(box('a', '40hc', 90));
    const before = JSON.stringify(partsOf(d, 'a'));
    visualOf(d, 'a');
    expect(JSON.stringify(partsOf(d, 'a'))).toBe(before);
  });

  it('drawn steel stays within the steel boxes: crests inside the recess, valleys on the inner face', () => {
    const d = design(box('a', '40std'));
    const raw = partsOf(d, 'a').filter((p) => p.bucket === 'container');
    const c = d.entities.a as ContainerEntity;
    const R = containerRect(c);
    // sheets along plan x (the long sides): rotY 0 (maxY) or π (minY)
    const steel = visualOf(d, 'a').filter((p) => p.bucket === 'container' && p.shape === 'corrugated' && Math.abs(Math.sin(p.rotY)) < 1e-9);
    const innerMin = Math.max(...raw.filter((p) => p.cz < (R.minY + R.maxY) / 2 && p.rotY === 0).map((p) => p.cz + p.sz / 2));
    const minSide = steel.filter((p) => p.cz < (R.minY + R.maxY) / 2);
    expect(minSide.length).toBeGreaterThan(30);
    for (const m of minSide) expect(m.cz + m.sz / 2).toBeCloseTo(innerMin, 6);
    for (const m of steel) for (const y of yr(m)) expect(y).toBeGreaterThan(0);
  });
});

describe('scene with detail', () => {
  it('a container draws corrugation, posts, castings and bars as instances of shared geometries; selection colours them all', () => {
    const d = design(box('a', '20hc'), box('b', '40hc', 90, { cx: 9000 }));
    const s = new DesignScene();
    s.sync(d);
    const keys = new Set<string>();
    s.root.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).count) keys.add(o.userData.key as string);
    });
    for (const k of ['container|corrugated', 'roof|corrugatedRoof', 'frame|post', 'frame|casting', 'frame|bar']) expect(keys.has(k)).toBe(true);
    // the entity's bounds are still the container's envelope
    const b = s.entityBoxMm('a')!;
    const R = containerRect(d.entities.a as ContainerEntity);
    expect(b.min.x).toBeGreaterThanOrEqual(R.minX - 0.5);
    expect(b.max.x).toBeLessThanOrEqual(R.maxX + 0.5);
    expect(b.max.y).toBeLessThanOrEqual(CONTAINER_SPECS['20hc'].external.heightMm + 0.5);
    // a ray at a long side hits the container (through the corrugation)
    const rc = new THREE.Raycaster(new THREE.Vector3(1, 1.2, 5), new THREE.Vector3(0, 0, -1));
    expect(s.pick(rc)?.id).toBe('a');
    s.setFlags({ selection: new Set(['a']) });
    let selected = 0;
    s.root.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isInstancedMesh) return;
      const c = new THREE.Color();
      for (let i = 0; i < m.count; i++) {
        m.getColorAt(i, c);
        if (c.getHex() === 0xf97316) selected++;
      }
    });
    expect(selected).toBeGreaterThan(100);
    s.dispose();
  });

  for (const rot of [0, 90, 180, 270] as const)
    it(`at ${rot}°: from outside, every face shows its steel first (single-sided sheets face out), never the lining`, () => {
      const c = box('a', '20std', rot, { cx: 0, cy: 0 });
      const s = new DesignScene();
      s.sync(design(c));
      const R = containerRect(c);
      const M = 0.001;
      // a ray at each face, off the centre line (clear of the door-end locking bars and handles)
      for (const [o, dir] of [
        [[0.31 * (R.maxX - R.minX) * M, 0.6, 6], [0, 0, -1]],
        [[0.31 * (R.maxX - R.minX) * M, 0.6, -6], [0, 0, 1]],
        [[8, 0.6, 0.31 * (R.maxY - R.minY) * M], [-1, 0, 0]],
        [[-8, 0.6, 0.31 * (R.maxY - R.minY) * M], [1, 0, 0]],
      ] as const) {
        const hits = new THREE.Raycaster(new THREE.Vector3(...o), new THREE.Vector3(...dir)).intersectObject(s.root, true);
        expect(hits.length).toBeGreaterThan(0);
        expect(hits[0]!.object.userData.key as string).toMatch(/^(container\|corrugated|frame\|)/);
      }
      s.dispose();
    });

  it('above the detail limit the shells fall back to boxes (no corrugation instances)', () => {
    const es: Entity[] = [];
    for (let i = 0; i < 201; i++) es.push({ ...box(`c${i}`, '20std'), cx: (i % 20) * 7000, cy: Math.floor(i / 20) * 3000 });
    const s = new DesignScene();
    s.sync(design(...es));
    expect(s.detailLevel()).toBe('simple');
    let corr = 0;
    s.root.traverse((o) => {
      if (o.userData.shape === 'corrugated') corr += (o as THREE.InstancedMesh).count;
    });
    expect(corr).toBe(0);
    s.dispose();
  });
});

// keep the type in use for readers: visual parts are parts with a shape
export type _V = VisualPart;
