/**
 * Shared BufferGeometries for the visual shapes (detail.ts), each inside the unit box
 * [-0.5, 0.5]³ so an instance matrix scales it to its part exactly like the plain box: bounds,
 * picking and entityBoxMm work unchanged. One geometry per shape for the whole scene.
 *
 * - corrugated: one period of a trapezoidal sheet (local x = run, z = depth, y = height): the
 *   outer face only (10 triangles). The lining covers it from inside and the rails cover its
 *   edges; a single-sided sheet also casts no self-shadow, so the folds stay free of shadow acne
 *   (the lining and frame still cast the container's shadow). `both: true` adds the inner face
 *   and the edges. Flat normals at the folds; u runs along the period, v up the sheet.
 * - corrugatedRoof: the same sheet turned so the profile is vertical (local y = depth) and the
 *   ridges run along local z.
 * - post: a folded corner post section (outer corner at local −x, −z), extruded up.
 * - casting: a hollow ISO corner fitting: six plates, each with an oval aperture.
 * - bar: a round locking bar along local y.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WALL_CORRUGATION, ROOF_CORRUGATION, type CorrugationProfile, type Shape } from './detail.js';

/** Centre line of one corrugation period, normalised: x ∈ [-0.5, 0.5], z ∈ [-1, 1] (valley … crest). */
export function profilePoints(p: CorrugationProfile): [number, number][] {
  const c = p.crestMm / p.pitchMm / 2;
  const v = p.valleyMm / p.pitchMm / 2;
  // crest centred at x = 0, half valleys at both ends
  return [
    [-0.5, -1],
    [-0.5 + v, -1],
    [-c, 1],
    [c, 1],
    [0.5 - v, -1],
    [0.5, -1],
  ];
}

/**
 * One period of corrugated sheet inside the unit box. `sheet` is the sheet thickness as a share of
 * the total depth (crest face to valley face).
 */
export function corrugatedGeometry(p: CorrugationProfile = WALL_CORRUGATION, opts: { both?: boolean } = {}): THREE.BufferGeometry {
  const t = Math.min(0.3, Math.max(0.02, p.sheetMm / p.depthMm));
  const amp = (1 - t) / 2; // centre line amplitude
  const line = profilePoints(p).map(([x, z]) => [x, z * amp] as [number, number]);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[], uva: number[], uvb: number[], uvc: number[], uvd: number[]) => {
    // a b c d counter-clockwise seen from the normal side
    for (const [v, w] of [
      [a, uva],
      [b, uvb],
      [c, uvc],
      [a, uva],
      [c, uvc],
      [d, uvd],
    ] as const) {
      pos.push(v[0]!, v[1]!, v[2]!);
      nor.push(n[0]!, n[1]!, n[2]!);
      uv.push(w[0]!, w[1]!);
    }
  };
  for (let i = 0; i + 1 < line.length; i++) {
    const [x0, z0] = line[i]!;
    const [x1, z1] = line[i + 1]!;
    if (x1 - x0 < 1e-6) continue;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    // outward (+z side) normal of this segment
    const nx = -dz / len;
    const nz = dx / len;
    const u0 = x0 + 0.5;
    const u1 = x1 + 0.5;
    const zo0 = z0 + t / 2;
    const zo1 = z1 + t / 2;
    const zi0 = z0 - t / 2;
    const zi1 = z1 - t / 2;
    // outer face (seen from +z)
    quad([x0, -0.5, zo0], [x1, -0.5, zo1], [x1, 0.5, zo1], [x0, 0.5, zo0], [nx, 0, nz], [u0, 0], [u1, 0], [u1, 1], [u0, 1]);
    if (!opts.both) continue;
    // inner face (seen from −z)
    quad([x1, -0.5, zi1], [x0, -0.5, zi0], [x0, 0.5, zi0], [x1, 0.5, zi1], [-nx, 0, -nz], [u1, 0], [u0, 0], [u0, 1], [u1, 1]);
    // top and bottom edges of the sheet
    quad([x0, 0.5, zo0], [x1, 0.5, zo1], [x1, 0.5, zi1], [x0, 0.5, zi0], [0, 1, 0], [u0, 1], [u1, 1], [u1, 1], [u0, 1]);
    quad([x0, -0.5, zi0], [x1, -0.5, zi1], [x1, -0.5, zo1], [x0, -0.5, zo0], [0, -1, 0], [u0, 0], [u1, 0], [u1, 0], [u0, 0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.name = `shape:corrugated:${p.pitchMm}x${p.depthMm}`;
  return g;
}

/** Roof sheet: the corrugated period with its depth turned vertical (local y) and ridges along z. */
export function corrugatedRoofGeometry(p: CorrugationProfile = ROOF_CORRUGATION): THREE.BufferGeometry {
  const g = corrugatedGeometry(p);
  // depth (z) → up (y), height (y) → across (z); keeps winding (a proper rotation)
  g.rotateX(-Math.PI / 2);
  g.name = `shape:corrugatedRoof:${p.pitchMm}x${p.depthMm}`;
  return g;
}

/** Folded corner post: outer faces along local −x and −z, return flanges inside; extruded up. */
export function postGeometry(): THREE.BufferGeometry {
  const t = 0.14;
  const f = 0.36; // return flange reach from the outer faces
  // profile in plan (x, z) with the outer corner at (−0.5, −0.5); Shape works in (x, y) = (x, −z)
  const pts: [number, number][] = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, -0.5 + f],
    [0.5 - t, -0.5 + f],
    [0.5 - t, -0.5 + t],
    [-0.5 + t, -0.5 + t],
    [-0.5 + t, 0.5 - t],
    [-0.5 + f, 0.5 - t],
    [-0.5 + f, 0.5],
    [-0.5, 0.5],
  ];
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  // extrusion along +z → up (+y): rotateX(-90°) maps (x, y, z) → (x, z, -y)
  g.rotateX(-Math.PI / 2);
  g.translate(0, -0.5, 0);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.name = 'shape:post';
  return g;
}

/** Hollow corner fitting: six plates with oval apertures (proportions of ISO 1161 fittings). */
export function castingGeometry(): THREE.BufferGeometry {
  const t = 0.16; // plate thickness (share of the fitting)
  const plate = (w: number, h: number, holeW: number, holeH: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, -h / 2);
    s.lineTo(w / 2, -h / 2);
    s.lineTo(w / 2, h / 2);
    s.lineTo(-w / 2, h / 2);
    s.closePath();
    // an oval: two half circles joined by straight sides
    const r = holeH / 2;
    const half = Math.max(0, holeW / 2 - r);
    const hole = new THREE.Path();
    hole.moveTo(-half, -r);
    hole.lineTo(half, -r);
    hole.absarc(half, 0, r, -Math.PI / 2, Math.PI / 2, false);
    hole.lineTo(-half, r);
    hole.absarc(-half, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
    s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 2 });
    g.translate(0, 0, -t / 2);
    return g;
  };
  const parts: THREE.BufferGeometry[] = [];
  // ±z plates (in x-y), ±x plates (in z-y), ±y plates (in x-z)
  for (const sgn of [1, -1]) {
    const pz = plate(1, 1, 0.5, 0.36);
    pz.translate(0, 0, sgn * (0.5 - t / 2));
    parts.push(pz);
    const px = plate(1, 1, 0.42, 0.36);
    px.rotateY(Math.PI / 2);
    px.translate(sgn * (0.5 - t / 2), 0, 0);
    parts.push(px);
    const py = plate(1, 1, 0.56, 0.3);
    py.rotateX(Math.PI / 2);
    py.translate(0, sgn * (0.5 - t / 2), 0);
    parts.push(py);
  }
  const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)), false)!;
  for (const p of parts) p.dispose();
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  merged.name = 'shape:casting';
  return merged;
}

/** Round bar along local y. */
export function barGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, false);
  g.name = 'shape:bar';
  return g;
}

/** Builds and caches one geometry per shape; dispose() frees them all. */
export class ShapeLibrary {
  private geos = new Map<Shape, THREE.BufferGeometry>();
  /** model part geometries: owned by their model, not disposed here */
  private models = new Map<Shape, THREE.BufferGeometry>();
  constructor(readonly box: THREE.BufferGeometry) {}
  register(shape: `model:${string}`, geo: THREE.BufferGeometry | null) {
    if (geo) this.models.set(shape, geo);
    else this.models.delete(shape);
  }
  get(shape: Shape): THREE.BufferGeometry {
    if (shape === 'box') return this.box;
    const m = this.models.get(shape);
    if (m) return m;
    if (shape.startsWith('model:')) return this.box; // model not loaded (yet)
    let g = this.geos.get(shape);
    if (!g) {
      g =
        shape === 'corrugated'
          ? corrugatedGeometry(WALL_CORRUGATION)
          : shape === 'corrugatedRoof'
            ? corrugatedRoofGeometry(ROOF_CORRUGATION)
            : shape === 'post'
              ? postGeometry()
              : shape === 'casting'
                ? castingGeometry()
                : barGeometry();
      this.geos.set(shape, g);
    }
    return g;
  }
  /** Number of shape geometries built so far (besides the box). */
  get size() {
    return this.geos.size;
  }
  dispose() {
    for (const g of this.geos.values()) g.dispose();
    this.geos.clear();
  }
}
