/**
 * Procedural furnishings (realistic-renderer directive §6, §9): detailed models built in code for
 * the furniture types that have no vendored CC0 model — beds, closet, kitchen appliances and
 * cabinets, bathroom fixtures, laundry, office chair and filing cabinet, water heater, outdoor
 * HVAC unit. Poly Haven has no close CC0 match for most of these, so they are drawn here from
 * simple parts (rounded boxes, cylinders, tori) with physically based materials: stainless and
 * chrome, enamel, porcelain, glass, quartz, painted cabinet fronts, wood and fabric.
 *
 * Each model is built at the catalog size of its type (metres; width along x, depth along z,
 * front towards +z, floor at y = 0) and returned as a THREE.Group for `normaliseModel`, so it is
 * drawn exactly like a loaded GLB: baked into the unit box, inside the same instanced meshes,
 * one part per material. Drawing only: collision, bounds, picking and quantities still use the
 * item's box (parts.ts). Sizes of handles, knobs and trims are drawing values, not product data.
 */
import * as THREE from 'three';
import { leafMaterial, type LeafKind } from './foliage.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FURNITURE_DEFS, type FurnitureType } from '@contain3r/model/v4';

export type MatKey =
  | 'stainless'
  | 'chrome'
  | 'brushed'
  | 'enamel'
  | 'porcelain'
  | 'blackGlass'
  | 'darkGlass'
  | 'glass'
  | 'mirror'
  | 'quartz'
  | 'cabinet'
  | 'carcass'
  | 'oak'
  | 'walnut'
  | 'linen'
  | 'duvet'
  | 'throw'
  | 'upholstery'
  | 'mesh'
  | 'plastic'
  | 'rubber'
  | 'castIron'
  | 'tile'
  | 'steel'
  | 'copper'
  | 'grille'
  | 'kick'
  // site and landscaping (landscape.ts)
  | 'bark'
  | 'palmBark'
  | 'leaf'
  | 'leafLight'
  | 'needle'
  | 'frond'
  | 'mulch'
  | 'edging'
  | 'bloomA'
  | 'bloomB'
  | 'lantern'
  // leaf cards (foliage.ts)
  | 'sprayLeaf'
  | 'sprayLight'
  | 'sprayNeedle'
  | 'sprayBlade'
  | 'sprayBloomA'
  | 'sprayBloomB';

/** Material specs: colour (linear workflow, sRGB hex), roughness, metalness, extras. */
const MATS: Record<MatKey, { color: number; roughness: number; metalness: number; opacity?: number; physical?: boolean }> = {
  stainless: { color: 0xc9ccce, roughness: 0.32, metalness: 1 },
  chrome: { color: 0xe8e8e8, roughness: 0.08, metalness: 1 },
  brushed: { color: 0x9c9a96, roughness: 0.38, metalness: 1 },
  enamel: { color: 0xf3f3f1, roughness: 0.3, metalness: 0 },
  porcelain: { color: 0xfbfbfa, roughness: 0.12, metalness: 0 },
  blackGlass: { color: 0x0d0e10, roughness: 0.06, metalness: 0 },
  darkGlass: { color: 0x1c2228, roughness: 0.05, metalness: 0, opacity: 0.75 },
  glass: { color: 0xdfeef0, roughness: 0.03, metalness: 0, opacity: 0.16 },
  mirror: { color: 0xf4f6f8, roughness: 0.02, metalness: 1 },
  quartz: { color: 0xe9e6e0, roughness: 0.22, metalness: 0 },
  cabinet: { color: 0x51636b, roughness: 0.48, metalness: 0 },
  carcass: { color: 0xece9e3, roughness: 0.55, metalness: 0 },
  oak: { color: 0xa47a4c, roughness: 0.55, metalness: 0 },
  walnut: { color: 0x5e3e2a, roughness: 0.5, metalness: 0 },
  linen: { color: 0xf2efe8, roughness: 0.95, metalness: 0 },
  duvet: { color: 0xb9c3cb, roughness: 0.92, metalness: 0 },
  throw: { color: 0x9a6a4a, roughness: 0.96, metalness: 0 },
  upholstery: { color: 0x7d8790, roughness: 0.94, metalness: 0 },
  mesh: { color: 0x26292d, roughness: 0.8, metalness: 0 },
  plastic: { color: 0x2b2d30, roughness: 0.45, metalness: 0 },
  rubber: { color: 0x151515, roughness: 0.9, metalness: 0 },
  castIron: { color: 0x1d1d1e, roughness: 0.7, metalness: 0.4 },
  tile: { color: 0xe4e2dd, roughness: 0.25, metalness: 0 },
  steel: { color: 0x7f868c, roughness: 0.45, metalness: 0.6 },
  copper: { color: 0xb87333, roughness: 0.3, metalness: 1 },
  grille: { color: 0x2a2c2e, roughness: 0.6, metalness: 0.5 },
  kick: { color: 0x1f2022, roughness: 0.8, metalness: 0 },
  bark: { color: 0x4a3a2c, roughness: 0.95, metalness: 0 },
  palmBark: { color: 0x7a6650, roughness: 0.92, metalness: 0 },
  leaf: { color: 0x3d5a1f, roughness: 0.85, metalness: 0 },
  leafLight: { color: 0x5b7a2a, roughness: 0.85, metalness: 0 },
  needle: { color: 0x1f3d24, roughness: 0.9, metalness: 0 },
  frond: { color: 0x4f7a26, roughness: 0.75, metalness: 0 },
  mulch: { color: 0x4a2f1d, roughness: 1, metalness: 0 },
  edging: { color: 0x6b5a48, roughness: 0.85, metalness: 0 },
  bloomA: { color: 0xc2416b, roughness: 0.7, metalness: 0 },
  bloomB: { color: 0xe8c547, roughness: 0.7, metalness: 0 },
  lantern: { color: 0xfff1d6, roughness: 0.2, metalness: 0 },
  sprayLeaf: { color: 0x4d6a2f, roughness: 0.82, metalness: 0 },
  sprayLight: { color: 0x68823b, roughness: 0.82, metalness: 0 },
  sprayNeedle: { color: 0x3f5a3c, roughness: 0.88, metalness: 0 },
  sprayBlade: { color: 0x62793a, roughness: 0.9, metalness: 0 },
  sprayBloomA: { color: 0xd46a8c, roughness: 0.8, metalness: 0 },
  sprayBloomB: { color: 0xf0d060, roughness: 0.8, metalness: 0 },
};
const SPRAYS: Partial<Record<MatKey, LeafKind>> = { sprayLeaf: 'broad', sprayLight: 'broad', sprayNeedle: 'needle', sprayBlade: 'blade', sprayBloomA: 'bloom', sprayBloomB: 'bloom' };

function makeMaterial(k: MatKey): THREE.Material {
  const s = MATS[k];
  const spray = SPRAYS[k];
  if (spray) {
    const l = leafMaterial(spray, s.color);
    l.name = `furnishing:${k}`;
    return l;
  }
  const m =
    k === 'glass' || k === 'darkGlass'
      ? new THREE.MeshPhysicalMaterial({ color: s.color, roughness: s.roughness, metalness: s.metalness, ior: 1.5, reflectivity: 0.5 })
      : new THREE.MeshStandardMaterial({ color: s.color, roughness: s.roughness, metalness: s.metalness });
  if (k === 'frond') m.side = THREE.DoubleSide;
  if (k === 'leaf' || k === 'leafLight' || k === 'needle') (m as THREE.MeshStandardMaterial).flatShading = true;
  if (k === 'lantern') {
    (m as THREE.MeshStandardMaterial).emissive.setHex(0xffd49a);
    (m as THREE.MeshStandardMaterial).emissiveIntensity = 0.8;
  }
  if (s.opacity !== undefined) {
    m.transparent = true;
    m.opacity = s.opacity;
    m.depthWrite = false;
  }
  m.name = `furnishing:${k}`;
  return m;
}

/** Collects geometry per material, then merges it into one mesh per material. */
export class Kit {
  private parts = new Map<MatKey, THREE.BufferGeometry[]>();
  constructor(private readonly overrides: Partial<Record<MatKey, number>> = {}) {}

  /** Add a geometry, already sized, moved to (x, y, z) and turned. */
  add(k: MatKey, g: THREE.BufferGeometry, x: number, y: number, z: number, rot?: { x?: number; y?: number; z?: number }) {
    if (rot?.x) g.rotateX(rot.x);
    if (rot?.z) g.rotateZ(rot.z);
    if (rot?.y) g.rotateY(rot.y);
    g.translate(x, y, z);
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    for (const name of Object.keys(flat.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') flat.deleteAttribute(name);
    if (!flat.getAttribute('uv')) flat.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((flat.getAttribute('position').count) * 2), 2));
    let list = this.parts.get(k);
    if (!list) this.parts.set(k, (list = []));
    list.push(flat);
    return this;
  }
  /** Box by its extent: x0…x1, y0…y1, z0…z1. A radius rounds its edges. */
  box(k: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r = 0) {
    const w = Math.abs(x1 - x0);
    const h = Math.abs(y1 - y0);
    const d = Math.abs(z1 - z0);
    const rr = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
    const g = rr > 0.001 ? new RoundedBoxGeometry(w, h, d, 2, rr) : new THREE.BoxGeometry(w, h, d);
    return this.add(k, g, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  }
  /** Upright cylinder (or cone) with its base at y0. */
  cyl(k: MatKey, x: number, y0: number, z: number, rTop: number, h: number, rBottom = rTop, seg = 20) {
    return this.add(k, new THREE.CylinderGeometry(rTop, rBottom, h, seg), x, y0 + h / 2, z);
  }
  /** Cylinder from point a to point b. */
  rod(k: MatKey, a: [number, number, number], b: [number, number, number], r: number, seg = 10) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    g.applyQuaternion(q);
    const c = va.add(vb).multiplyScalar(0.5);
    return this.add(k, g, c.x, c.y, c.z);
  }
  /** Disc facing +z (a cylinder turned onto the front). */
  disc(k: MatKey, x: number, y: number, z: number, r: number, t: number, seg = 28) {
    return this.add(k, new THREE.CylinderGeometry(r, r, t, seg), x, y, z, { x: Math.PI / 2 });
  }
  /** Ring facing +z. */
  ring(k: MatKey, x: number, y: number, z: number, r: number, tube: number) {
    return this.add(k, new THREE.TorusGeometry(r, tube, 8, 28), x, y, z);
  }
  sphere(k: MatKey, x: number, y: number, z: number, r: number) {
    return this.add(k, new THREE.SphereGeometry(r, 12, 8), x, y, z);
  }
  /** A horizontal bar handle on the front face at z, from x0 to x1, standing off the face. */
  barX(k: MatKey, x0: number, x1: number, y: number, z: number, off = 0.03, r = 0.007) {
    this.rod(k, [x0, y, z + off], [x1, y, z + off], r);
    this.rod(k, [x0, y, z], [x0, y, z + off], r * 0.9);
    return this.rod(k, [x1, y, z], [x1, y, z + off], r * 0.9);
  }
  /** A vertical bar handle on the front face at z, from y0 to y1. */
  barY(k: MatKey, x: number, y0: number, y1: number, z: number, off = 0.035, r = 0.009) {
    this.rod(k, [x, y0, z + off], [x, y1, z + off], r);
    this.rod(k, [x, y0, z], [x, y0, z + off], r * 0.9);
    return this.rod(k, [x, y1, z], [x, y1, z + off], r * 0.9);
  }

  group(): THREE.Group {
    const g = new THREE.Group();
    for (const [k, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      for (const x of list) x.dispose();
      if (!merged) continue;
      const mat = makeMaterial(k);
      const o = this.overrides[k];
      if (o !== undefined) (mat as THREE.MeshStandardMaterial).color.setHex(o);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = k;
      g.add(mesh);
    }
    return g;
  }
}

/** Catalog size in metres: width (x), depth (z), height (y). Long side first for items the catalog lists long in y. */
function size(t: FurnitureType, longAlongX = false) {
  const f = FURNITURE_DEFS[t];
  let w = f.widthMm / 1000;
  let d = f.depthMm / 1000;
  if (longAlongX && d > w) [w, d] = [d, w];
  return { w, d, h: f.heightMm / 1000 };
}

/* ------------------------------------------------------------------------------- bedroom */

function bed(t: 'bedQueen' | 'bedKing' | 'bedTwin' | 'bedFull', duvet: number) {
  const { w, d } = size(t);
  const k = new Kit({ duvet });
  const hw = w / 2;
  const back = -d / 2;
  const headT = 0.08;
  // platform base with a shadow gap, upholstered headboard
  k.box('walnut', -hw + 0.02, hw - 0.02, 0.0, 0.08, back + headT + 0.03, d / 2 - 0.03);
  k.box('oak', -hw, hw, 0.08, 0.3, back + headT, d / 2, 0.012);
  k.box('upholstery', -hw - 0.02, hw + 0.02, 0.0, 1.05, back, back + headT, 0.03);
  // headboard panel seams (channels)
  const ch = t === 'bedTwin' ? 3 : 5;
  for (let i = 1; i < ch; i++) {
    const x = -hw + (w * i) / ch;
    k.box('upholstery', x - 0.012, x + 0.012, 0.36, 1.0, back + headT, back + headT + 0.012, 0.005);
  }
  // mattress, duvet folded back, throw at the foot
  const m0 = back + headT + 0.01;
  k.box('linen', -hw + 0.03, hw - 0.03, 0.3, 0.53, m0, d / 2 - 0.02, 0.05);
  const dv0 = m0 + (d - headT) * 0.3;
  k.box('duvet', -hw + 0.01, hw - 0.01, 0.42, 0.575, dv0, d / 2 - 0.0, 0.035);
  k.box('linen', -hw + 0.015, hw - 0.015, 0.5, 0.585, dv0 - 0.12, dv0 + 0.1, 0.04); // fold
  k.box('throw', -hw + 0.0, hw - 0.0, 0.52, 0.59, d / 2 - 0.42, d / 2 - 0.12, 0.025);
  // pillows
  const n = t === 'bedTwin' ? 1 : 2;
  const pw = Math.min(0.66, (w - 0.14) / n - 0.03);
  for (let i = 0; i < n; i++) {
    const cx = n === 1 ? 0 : (i === 0 ? -1 : 1) * (pw / 2 + 0.03);
    k.box('linen', cx - pw / 2, cx + pw / 2, 0.53, 0.68, m0 + 0.04, m0 + 0.44, 0.07);
  }
  if (t !== 'bedTwin') k.box('throw', -0.22, 0.22, 0.56, 0.72, m0 + 0.42, m0 + 0.54, 0.06); // cushion
  return k;
}

/** Two twin beds on four posts, a guard rail along both sides of the upper one and a ladder at the foot. */
function bunkBed() {
  const { w, d, h } = size('bedBunk');
  const k = new Kit({ duvet: 0x7f9cb0 });
  const [hw, hd, post] = [w / 2, d / 2, 0.07];
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box('oak', x > 0 ? hw - post : -hw, x > 0 ? hw : -hw + post, 0, h, z > 0 ? hd - post : -hd, z > 0 ? hd : -hd + post, 0.008);
  for (const y of [0.24, 1.08]) {
    k.box('oak', -hw, hw, y, y + 0.12, -hd + 0.01, hd - 0.01, 0.006);
    k.box('linen', -hw + 0.05, hw - 0.05, y + 0.1, y + 0.27, -hd + 0.07, hd - 0.07, 0.04);
    k.box('duvet', -hw + 0.04, hw - 0.04, y + 0.2, y + 0.3, -hd + 0.62, hd - 0.07, 0.03);
    k.box('linen', -0.3, 0.3, y + 0.26, y + 0.38, -hd + 0.1, -hd + 0.46, 0.05);
  }
  for (const x of [-1, 1]) for (const y of [h - 0.09, h - 0.22]) k.box('oak', x > 0 ? hw - 0.03 : -hw, x > 0 ? hw : -hw + 0.03, y, y + 0.06, -hd + post, hd - post, 0.004);
  for (const y of [h - 0.09, 0.62]) k.box('oak', -hw + post, hw - post, y, y + 0.06, -hd, -hd + 0.03, 0.004);
  // ladder at the foot, within the posts
  for (const x of [-0.2, 0.2]) k.box('oak', x - 0.02, x + 0.02, 0, h - 0.02, hd - 0.035, hd, 0.004);
  for (let y = 0.3; y < h - 0.3; y += 0.28) k.box('oak', -0.2, 0.2, y, y + 0.035, hd - 0.035, hd - 0.005, 0.004);
  return k;
}

function closet() {
  const { w, d, h } = size('closet', true);
  const k = new Kit({ cabinet: 0xe8e4dc });
  const hw = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  k.box('kick', -hw + 0.03, hw - 0.03, 0, 0.08, z0 + 0.02, z1 - 0.05);
  k.box('carcass', -hw, hw, 0.08, h, z0, z1 - 0.02, 0.004);
  const doors = w > 1.2 ? 3 : 2;
  const gap = 0.004;
  const dw = w / doors;
  for (let i = 0; i < doors; i++) {
    const a = -hw + i * dw + gap;
    const b = -hw + (i + 1) * dw - gap;
    k.box('cabinet', a, b, 0.085, h - 0.004, z1 - 0.022, z1, 0.003);
    // shaker frame: a recessed centre panel is shown by raised rails and stiles
    k.box('cabinet', a + 0.07, b - 0.07, 0.25, h - 0.18, z1 - 0.002, z1 + 0.004, 0.002);
    const hx = i % 2 === 0 ? b - 0.05 : a + 0.05;
    k.barY('brushed', hx, 0.95, 1.35, z1, 0.03, 0.007);
  }
  return k;
}

/* ------------------------------------------------------------------------------- kitchen */

/** Base cabinets with drawers over doors, toe kick, quartz top; `top` false leaves the top off. */
function baseCabinets(k: Kit, x0: number, x1: number, d: number, h: number, top = true, drawers = true) {
  const z0 = -d / 2;
  const z1 = d / 2;
  const topT = 0.03;
  const bodyTop = top ? h - topT : h;
  k.box('kick', x0 + 0.01, x1 - 0.01, 0, 0.1, z0 + 0.02, z1 - 0.07);
  k.box('carcass', x0, x1, 0.1, bodyTop, z0, z1 - 0.04);
  const n = Math.max(1, Math.round((x1 - x0) / 0.6));
  const bw = (x1 - x0) / n;
  const gap = 0.003;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * bw + gap;
    const b = x0 + (i + 1) * bw - gap;
    if (drawers) {
      const dt = bodyTop - 0.17;
      k.box('cabinet', a, b, dt + gap, bodyTop - gap, z1 - 0.04, z1 - 0.02, 0.003);
      k.barX('brushed', (a + b) / 2 - 0.08, (a + b) / 2 + 0.08, (dt + bodyTop) / 2, z1 - 0.02, 0.025, 0.006);
      k.box('cabinet', a, b, 0.1 + gap, dt - gap, z1 - 0.04, z1 - 0.02, 0.003);
      k.barY('brushed', i % 2 === 0 ? b - 0.04 : a + 0.04, dt - 0.2, dt - 0.06, z1 - 0.02, 0.025, 0.006);
    } else {
      k.box('cabinet', a, b, 0.1 + gap, bodyTop - gap, z1 - 0.04, z1 - 0.02, 0.003);
      k.barY('brushed', i % 2 === 0 ? b - 0.04 : a + 0.04, bodyTop - 0.25, bodyTop - 0.08, z1 - 0.02, 0.025, 0.006);
    }
  }
  if (top) k.box('quartz', x0, x1, h - topT, h, z0, z1, 0.004);
}

function counter(type: FurnitureType = 'counter') {
  const { w, d, h } = size(type);
  const k = new Kit();
  baseCabinets(k, -w / 2, w / 2, d, h);
  // a low backsplash upstand
  k.box('quartz', -w / 2, w / 2, h, h + 0.08, -d / 2, -d / 2 + 0.015, 0.003);
  return k;
}

function island() {
  const { w, d, h } = size('island');
  const k = new Kit();
  const t = 0.04;
  // cabinets on the working side (+z), seating overhang on the back (−z), waterfall ends
  const cd = d - 0.3;
  const cz = d / 2 - cd / 2;
  k.box('kick', -w / 2 + 0.06, w / 2 - 0.06, 0, 0.1, -d / 2 + 0.32, d / 2 - 0.07);
  k.box('carcass', -w / 2 + t, w / 2 - t, 0.1, h - t, cz - cd / 2, d / 2 - 0.04);
  const n = Math.max(1, Math.round((w - 2 * t) / 0.6));
  const bw = (w - 2 * t) / n;
  for (let i = 0; i < n; i++) {
    const a = -w / 2 + t + i * bw + 0.003;
    const b = -w / 2 + t + (i + 1) * bw - 0.003;
    for (const [y0, y1] of [
      [0.103, 0.38],
      [0.383, 0.62],
      [0.623, h - t - 0.003],
    ] as const) {
      k.box('cabinet', a, b, y0, y1, d / 2 - 0.04, d / 2 - 0.02, 0.003);
      k.barX('brushed', (a + b) / 2 - 0.1, (a + b) / 2 + 0.1, y1 - 0.05, d / 2 - 0.02, 0.025, 0.006);
    }
  }
  // back panel facing the stools
  k.box('cabinet', -w / 2 + t, w / 2 - t, 0.1, h - t, cz - cd / 2 - 0.02, cz - cd / 2, 0.003);
  k.box('quartz', -w / 2, w / 2, h - t, h, -d / 2, d / 2, 0.005);
  k.box('quartz', -w / 2, -w / 2 + t, 0, h - t, -d / 2, d / 2, 0.004);
  k.box('quartz', w / 2 - t, w / 2, 0, h - t, -d / 2, d / 2, 0.004);
  return k;
}

function sink() {
  const { w, d, h } = size('sink');
  const k = new Kit();
  baseCabinets(k, -w / 2, w / 2, d, h, false, false);
  const t = 0.03;
  // top with an undermount basin: four strips around the opening, basin below
  const bx = w / 2 - 0.1;
  const bz0 = -d / 2 + 0.11;
  const bz1 = d / 2 - 0.08;
  k.box('quartz', -w / 2, w / 2, h - t, h, -d / 2, bz0);
  k.box('quartz', -w / 2, w / 2, h - t, h, bz1, d / 2);
  k.box('quartz', -w / 2, -bx, h - t, h, bz0, bz1);
  k.box('quartz', bx, w / 2, h - t, h, bz0, bz1);
  const by = h - t - 0.2;
  k.box('stainless', -bx, bx, by, by + 0.01, bz0, bz1);
  k.box('stainless', -bx, bx, by, h - t, bz0, bz0 + 0.008);
  k.box('stainless', -bx, bx, by, h - t, bz1 - 0.008, bz1);
  k.box('stainless', -bx, -bx + 0.008, by, h - t, bz0, bz1);
  k.box('stainless', bx - 0.008, bx, by, h - t, bz0, bz1);
  k.cyl('kick', 0, by + 0.01, (bz0 + bz1) / 2, 0.04, 0.003);
  // gooseneck faucet
  const fz = -d / 2 + 0.06;
  k.cyl('chrome', 0, h, fz, 0.028, 0.03, 0.03);
  k.cyl('chrome', 0, h + 0.03, fz, 0.014, 0.3);
  k.add('chrome', new THREE.TorusGeometry(0.09, 0.014, 8, 16, Math.PI), 0, h + 0.33, fz + 0.09, { y: Math.PI / 2 });
  k.cyl('chrome', 0, h + 0.2, fz + 0.18, 0.016, 0.13);
  k.rod('chrome', [0.04, h + 0.05, fz], [0.11, h + 0.13, fz], 0.006);
  return k;
}

function dishwasher() {
  const { w, d, h } = size('dishwasher');
  const k = new Kit();
  const t = 0.03;
  const z1 = d / 2;
  k.box('kick', -w / 2 + 0.01, w / 2 - 0.01, 0, 0.1, -d / 2 + 0.02, z1 - 0.07);
  k.box('carcass', -w / 2, w / 2, 0.1, h - t, -d / 2, z1 - 0.04);
  k.box('stainless', -w / 2 + 0.003, w / 2 - 0.003, 0.103, h - t - 0.003, z1 - 0.04, z1 - 0.015, 0.006);
  k.box('blackGlass', -w / 2 + 0.03, w / 2 - 0.03, h - t - 0.07, h - t - 0.02, z1 - 0.015, z1 - 0.012);
  k.barX('stainless', -w / 2 + 0.07, w / 2 - 0.07, h - t - 0.12, z1 - 0.015, 0.03, 0.009);
  k.box('quartz', -w / 2, w / 2, h - t, h, -d / 2, z1, 0.004);
  return k;
}

function fridge() {
  const { w, d, h } = size('fridge');
  const k = new Kit();
  const z1 = d / 2;
  const fd = 0.06; // door thickness
  k.box('kick', -w / 2 + 0.02, w / 2 - 0.02, 0, 0.06, -d / 2 + 0.02, z1 - fd - 0.04);
  k.box('stainless', -w / 2, w / 2, 0.04, h, -d / 2, z1 - fd, 0.02);
  // French doors over a freezer drawer
  const split = h * 0.36;
  const g = 0.005;
  k.box('stainless', -w / 2, -g, split + g, h - 0.004, z1 - fd, z1, 0.012);
  k.box('stainless', g, w / 2, split + g, h - 0.004, z1 - fd, z1, 0.012);
  k.box('stainless', -w / 2, w / 2, 0.06, split - g, z1 - fd, z1, 0.012);
  k.barY('stainless', -0.04, split + 0.2, h - 0.25, z1, 0.045, 0.011);
  k.barY('stainless', 0.04, split + 0.2, h - 0.25, z1, 0.045, 0.011);
  k.barX('stainless', -w / 2 + 0.15, w / 2 - 0.15, split - 0.07, z1, 0.045, 0.011);
  // ice and water dispenser
  k.box('blackGlass', -w / 2 + 0.1, -w / 2 + 0.3, h * 0.55, h * 0.55 + 0.3, z1, z1 + 0.006, 0.01);
  return k;
}

function stove() {
  const { w, d, h } = size('stove');
  const k = new Kit();
  const z1 = d / 2;
  const top = h - 0.02;
  k.box('kick', -w / 2 + 0.01, w / 2 - 0.01, 0, 0.08, -d / 2 + 0.02, z1 - 0.05);
  k.box('stainless', -w / 2, w / 2, 0.06, top, -d / 2, z1 - 0.04, 0.01);
  // oven door: stainless frame, dark glass window, bar handle
  const dy0 = 0.16;
  const dy1 = top - 0.14;
  k.box('stainless', -w / 2 + 0.004, w / 2 - 0.004, dy0, dy1, z1 - 0.04, z1 - 0.01, 0.008);
  k.box('darkGlass', -w / 2 + 0.08, w / 2 - 0.08, dy0 + 0.1, dy1 - 0.12, z1 - 0.01, z1 - 0.006);
  k.barX('stainless', -w / 2 + 0.06, w / 2 - 0.06, dy1 - 0.05, z1 - 0.01, 0.045, 0.01);
  // storage drawer
  k.box('stainless', -w / 2 + 0.004, w / 2 - 0.004, 0.085, dy0 - 0.006, z1 - 0.04, z1 - 0.012, 0.006);
  // control strip with knobs
  k.box('blackGlass', -w / 2 + 0.01, w / 2 - 0.01, dy1 + 0.02, top - 0.02, z1 - 0.04, z1 - 0.03);
  for (let i = 0; i < 5; i++) k.disc('brushed', -w / 2 + 0.1 + (i * (w - 0.2)) / 4, (dy1 + top) / 2, z1 - 0.015, 0.02, 0.03, 16);
  // black glass top with four burners and cast-iron grates
  k.box('blackGlass', -w / 2, w / 2, top, top + 0.012, -d / 2, z1 - 0.03, 0.004);
  const bx = w / 4;
  const bz = (d - 0.06) / 4;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * bx;
      const z = sz * bz - 0.03;
      k.cyl('castIron', x, top + 0.012, z, sx * sz > 0 ? 0.05 : 0.04, 0.025);
      k.cyl('brushed', x, top + 0.037, z, 0.03, 0.006);
    }
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? -w / 2 + 0.03 : 0.01;
    const x1 = sx < 0 ? -0.01 : w / 2 - 0.03;
    for (const zz of [-d / 2 + 0.05, -0.03, z1 - 0.1]) k.box('castIron', x0, x1, top + 0.03, top + 0.045, zz - 0.008, zz + 0.008);
    for (const xx of [x0, (x0 + x1) / 2, x1]) k.box('castIron', xx - 0.008, xx + 0.008, top + 0.03, top + 0.045, -d / 2 + 0.05, z1 - 0.1);
  }
  // back guard
  k.box('stainless', -w / 2, w / 2, top, top + 0.07, -d / 2, -d / 2 + 0.03, 0.005);
  return k;
}

/* ---------------------------------------------------------------------------- dining */

function diningTable(t: 'diningTable4' | 'diningTable6') {
  const { w, d, h } = size(t, true);
  const k = new Kit();
  const top = 0.04;
  k.box('oak', -w / 2, w / 2, h - top, h, -d / 2, d / 2, 0.01);
  const ix = w / 2 - 0.09;
  const iz = d / 2 - 0.09;
  k.box('oak', -ix, ix, h - top - 0.09, h - top, -iz + 0.02, -iz + 0.04);
  k.box('oak', -ix, ix, h - top - 0.09, h - top, iz - 0.04, iz - 0.02);
  k.box('oak', -ix + 0.02, -ix + 0.04, h - top - 0.09, h - top, -iz, iz);
  k.box('oak', ix - 0.04, ix - 0.02, h - top - 0.09, h - top, -iz, iz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl('oak', sx * ix, 0, sz * iz, 0.028, h - top, 0.02, 12);
  return k;
}

/* ------------------------------------------------------------------------------ bathroom */

function toilet() {
  const { w, d, h } = size('toilet');
  const k = new Kit();
  const z0 = -d / 2;
  // tank against the wall
  k.box('porcelain', -w / 2 + 0.03, w / 2 - 0.03, 0.42, h - 0.02, z0, z0 + 0.19, 0.03);
  k.box('porcelain', -w / 2 + 0.02, w / 2 - 0.02, h - 0.035, h, z0 - 0.005, z0 + 0.2, 0.012);
  k.cyl('chrome', 0, h, z0 + 0.1, 0.022, 0.006);
  // bowl: a tapered pedestal and an oval rim, seat and lid
  const bz = z0 + 0.19 + (d - 0.19) / 2 - 0.02;
  const ped = new THREE.CylinderGeometry(0.15, 0.11, 0.36, 24);
  ped.scale(1, 1, 1.35);
  k.add('porcelain', ped, 0, 0.18, bz);
  const bowl = new THREE.CylinderGeometry(0.19, 0.155, 0.06, 28);
  bowl.scale(1, 1, 1.32);
  k.add('porcelain', bowl, 0, 0.39, bz);
  k.box('porcelain', -0.1, 0.1, 0.05, 0.42, z0 + 0.12, bz, 0.04); // trap way
  const seat = new THREE.CylinderGeometry(0.19, 0.19, 0.02, 28);
  seat.scale(1, 1, 1.32);
  k.add('enamel', seat, 0, 0.43, bz + 0.005);
  const lid = new THREE.CylinderGeometry(0.182, 0.182, 0.018, 28);
  lid.scale(1, 1, 1.3);
  k.add('enamel', lid, 0, 0.449, bz + 0.005);
  return k;
}

function shower(t: 'shower' | 'showerMedium' = 'shower') {
  const { w, d, h } = size(t);
  const k = new Kit();
  const hw = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  // low tray, drain, tiled back wall and side wall, glass on the open sides
  k.box('porcelain', -hw, hw, 0, 0.06, z0, z1, 0.01);
  k.cyl('chrome', 0, 0.06, 0, 0.045, 0.003);
  k.box('tile', -hw, hw, 0.06, h, z0, z0 + 0.012);
  k.box('tile', -hw, -hw + 0.012, 0.06, h, z0, z1);
  // tile joints on the back wall
  for (let y = 0.36; y < h; y += 0.3) k.box('carcass', -hw + 0.012, hw, y, y + 0.003, z0 + 0.012, z0 + 0.0135);
  const g = 0.008;
  k.box('glass', -hw + 0.012, hw - 0.01, 0.06, h - 0.1, z1 - g - 0.01, z1 - 0.01);
  k.box('glass', hw - g - 0.01, hw - 0.01, 0.06, h - 0.1, z0 + 0.012, z1 - 0.01);
  // chrome profiles and the door handle
  k.box('chrome', -hw + 0.012, hw - 0.01, h - 0.11, h - 0.095, z1 - 0.022, z1 - 0.005);
  k.box('chrome', hw - 0.025, hw - 0.005, h - 0.11, h - 0.095, z0 + 0.012, z1 - 0.01);
  k.box('chrome', hw - 0.025, hw - 0.005, 0.06, h - 0.1, z1 - 0.025, z1 - 0.005);
  k.barY('chrome', 0.05, 0.85, 1.25, z1 - 0.01, 0.035, 0.008);
  // rain head on an arm, hand shower, mixer
  k.rod('chrome', [0, h - 0.25, z0 + 0.012], [0, h - 0.25, z0 + 0.3], 0.011);
  k.cyl('chrome', 0, h - 0.27, z0 + 0.32, 0.11, 0.015);
  k.disc('chrome', 0, 1.05, z0 + 0.03, 0.04, 0.03);
  k.rod('chrome', [0, 1.05, z0 + 0.04], [0.06, 1.05, z0 + 0.07], 0.007);
  k.rod('chrome', [-0.22, 0.9, z0 + 0.03], [-0.22, 1.7, z0 + 0.03], 0.009);
  return k;
}

function bathtub() {
  const { w, d, h } = size('bathtub', true);
  const k = new Kit();
  const rim = 0.07;
  const top = h - 0.02;
  // apron and rim, a recessed basin
  k.box('porcelain', -w / 2 + rim, w / 2 - rim, 0, 0.24, -d / 2 + rim, d / 2 - rim);
  k.box('porcelain', -w / 2, w / 2, 0, top, d / 2 - rim, d / 2, 0.02);
  k.box('porcelain', -w / 2, w / 2, 0, top, -d / 2, -d / 2 + rim, 0.02);
  k.box('porcelain', -w / 2, -w / 2 + rim + 0.05, 0, top, -d / 2, d / 2, 0.02);
  k.box('porcelain', w / 2 - rim, w / 2, 0, top, -d / 2, d / 2, 0.02);
  k.box('porcelain', -w / 2 + rim + 0.05, w / 2 - rim, 0.22, 0.27, -d / 2 + rim, d / 2 - rim, 0.03);
  k.cyl('chrome', w / 2 - rim - 0.12, 0.27, 0, 0.025, 0.004);
  // spout and handles at the foot
  const fx = -w / 2 + 0.06;
  k.rod('chrome', [fx, top + 0.12, 0], [fx + 0.16, top + 0.12, 0], 0.014);
  k.cyl('chrome', fx, top, 0, 0.018, 0.13);
  k.cyl('chrome', fx, top, -0.12, 0.022, 0.06);
  k.cyl('chrome', fx, top, 0.12, 0.022, 0.06);
  return k;
}

function vanity() {
  const { w, d } = size('vanity', true);
  const h = FURNITURE_DEFS.vanity.heightMm / 1000;
  const k = new Kit({ cabinet: 0x8a6a4a, carcass: 0x7a5c40 });
  // wall-hung look: a kick recess, two drawers, a stone top with a vessel basin, a mirror over
  const z0 = -d / 2;
  const z1 = d / 2;
  k.box('kick', -w / 2 + 0.03, w / 2 - 0.03, 0, 0.12, z0 + 0.02, z1 - 0.08);
  k.box('carcass', -w / 2, w / 2, 0.12, h - 0.03, z0, z1 - 0.03);
  const mid = (0.12 + h - 0.03) / 2;
  for (const [y0, y1] of [
    [0.123, mid - 0.002],
    [mid + 0.002, h - 0.033],
  ] as const) {
    k.box('cabinet', -w / 2 + 0.003, w / 2 - 0.003, y0, y1, z1 - 0.03, z1 - 0.01, 0.004);
    k.barX('brushed', -0.15, 0.15, y1 - 0.06, z1 - 0.01, 0.022, 0.006);
  }
  k.box('quartz', -w / 2, w / 2, h - 0.03, h, z0, z1, 0.004);
  const basin = new THREE.CylinderGeometry(0.2, 0.16, 0.13, 32, 1, true);
  basin.scale(1, 1, 0.8);
  k.add('porcelain', basin, 0, h + 0.065, 0.03);
  const inner = new THREE.CylinderGeometry(0.185, 0.185, 0.005, 32);
  inner.scale(1, 1, 0.8);
  k.add('porcelain', inner, 0, h + 0.03, 0.03);
  k.cyl('chrome', 0, h, z0 + 0.06, 0.018, 0.24);
  k.rod('chrome', [0, h + 0.23, z0 + 0.06], [0, h + 0.23, z0 + 0.16], 0.012);
  // mirror on the wall, framed
  const mw = Math.min(w - 0.1, 0.9);
  k.box('walnut', -mw / 2, mw / 2, h + 0.27, h + 1.02, z0, z0 + 0.025, 0.006);
  k.box('mirror', -mw / 2 + 0.025, mw / 2 - 0.025, h + 0.295, h + 0.995, z0 + 0.025, z0 + 0.03);
  return k;
}

/** a walk-in shower: a level tiled floor with a linear drain, a tiled back and side, one fixed glass panel, two heads, a niche */
function walkInShower(t: 'showerWalkIn' | 'showerLarge' | 'showerExtraLarge') {
  const { w, d, h } = size(t);
  const k = new Kit();
  const hw = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  k.box('tile', -hw, hw, 0, 0.02, z0, z1);
  k.box('chrome', -hw + 0.15, hw - 0.15, 0.02, 0.024, z0 + 0.05, z0 + 0.12);
  k.box('tile', -hw, hw, 0.02, h, z0, z0 + 0.012);
  k.box('tile', -hw, -hw + 0.012, 0.02, h, z0, z1);
  for (let y = 0.6; y < h; y += 0.6) k.box('carcass', -hw + 0.012, hw, y, y + 0.003, z0 + 0.012, z0 + 0.0135);
  // the way in is the open right half of the front
  k.box('glass', -hw + 0.012, hw * 0.3, 0.02, h - 0.12, z1 - 0.018, z1 - 0.01);
  k.box('chrome', -hw + 0.012, hw * 0.3, h - 0.13, h - 0.115, z1 - 0.022, z1 - 0.005);
  for (const x of [-hw * 0.5, hw * 0.45]) {
    k.rod('chrome', [x, h - 0.2, z0 + 0.012], [x, h - 0.2, z0 + 0.35], 0.011);
    k.cyl('chrome', x, h - 0.22, z0 + 0.36, 0.13, 0.015);
    k.disc('chrome', x, 1.05, z0 + 0.03, 0.04, 0.03);
  }
  k.box('kick', -0.2, 0.2, 1.15, 1.45, z0 + 0.012, z0 + 0.016);
  k.box('walnut', -hw + 0.02, -hw + 0.38, 0.42, 0.47, z0 + 0.02, z1 - 0.1, 0.01); // bench
  return k;
}

function vanityDouble() {
  const { w, d, h } = size('vanityDouble');
  const k = new Kit({ cabinet: 0x8a6a4a, carcass: 0x7a5c40 });
  const z0 = -d / 2;
  const z1 = d / 2;
  k.box('kick', -w / 2 + 0.03, w / 2 - 0.03, 0, 0.12, z0 + 0.02, z1 - 0.08);
  k.box('carcass', -w / 2, w / 2, 0.12, h - 0.03, z0, z1 - 0.03);
  for (let i = 0; i < 4; i++) {
    const x0 = -w / 2 + (i * w) / 4;
    k.box('cabinet', x0 + 0.003, x0 + w / 4 - 0.003, 0.123, h - 0.033, z1 - 0.03, z1 - 0.01, 0.004);
    k.barX('brushed', x0 + w / 8 - 0.07, x0 + w / 8 + 0.07, h - 0.09, z1 - 0.01, 0.022, 0.006);
  }
  k.box('quartz', -w / 2, w / 2, h - 0.03, h, z0, z1, 0.004);
  for (const x of [-w / 4, w / 4]) {
    const basin = new THREE.CylinderGeometry(0.2, 0.16, 0.13, 32, 1, true);
    basin.scale(1, 1, 0.8);
    k.add('porcelain', basin, x, h + 0.065, 0.03);
    const inner = new THREE.CylinderGeometry(0.185, 0.185, 0.005, 32);
    inner.scale(1, 1, 0.8);
    k.add('porcelain', inner, x, h + 0.03, 0.03);
    k.cyl('chrome', x, h, z0 + 0.06, 0.018, 0.24);
    k.rod('chrome', [x, h + 0.23, z0 + 0.06], [x, h + 0.23, z0 + 0.16], 0.012);
    k.box('walnut', x - 0.32, x + 0.32, h + 0.27, h + 1.02, z0, z0 + 0.025, 0.006);
    k.box('mirror', x - 0.295, x + 0.295, h + 0.295, h + 0.995, z0 + 0.025, z0 + 0.03);
  }
  return k;
}

/** a basin on the wall, with its trap in sight below */
function vanityWall() {
  const { w, d, h } = size('vanityWall');
  const k = new Kit();
  const z0 = -d / 2;
  k.box('porcelain', -w / 2, w / 2, h - 0.16, h - 0.13, z0, d / 2, 0.01);
  for (const x of [-w / 2, w / 2 - 0.03]) k.box('porcelain', x, x + 0.03, h - 0.14, h, z0, d / 2, 0.01);
  k.box('porcelain', -w / 2, w / 2, h - 0.14, h, d / 2 - 0.03, d / 2, 0.01);
  k.box('porcelain', -w / 2, w / 2, h - 0.14, h + 0.02, z0, z0 + 0.09, 0.01);
  k.cyl('chrome', 0, h + 0.02, z0 + 0.05, 0.016, 0.12);
  k.rod('chrome', [0, h + 0.13, z0 + 0.05], [0, h + 0.13, z0 + 0.14], 0.011);
  k.cyl('chrome', 0, h - 0.38, z0 + 0.14, 0.018, 0.22);
  k.rod('chrome', [0, h - 0.37, z0 + 0.14], [0, h - 0.37, z0], 0.016);
  k.box('mirror', -w / 2, w / 2, h + 0.27, h + 0.95, z0, z0 + 0.01);
  return k;
}
/** a deep tub on legs, as beside a washer or in a workroom */
const deepSink = (type: 'sinkLaundry' | 'sinkUtility', stuff: 'porcelain' | 'stainless') => () => {
  const { w, d, h } = size(type);
  const k = new Kit();
  const [y, t] = [h - 0.34, 0.02];
  k.box(stuff, -w / 2, w / 2, y, y + t, -d / 2, d / 2);
  for (const x of [-w / 2, w / 2 - t]) k.box(stuff, x, x + t, y, h, -d / 2, d / 2);
  for (const z of [-d / 2, d / 2 - t]) k.box(stuff, -w / 2, w / 2, y, h, z, z + t);
  for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) for (const z of [-d / 2 + 0.03, d / 2 - 0.03]) k.cyl('brushed', x, 0, z, 0.016, y);
  k.cyl('chrome', 0, h, -d / 2 + 0.03, 0.015, 0.16);
  k.rod('chrome', [0, h + 0.15, -d / 2 + 0.03], [0, h + 0.15, -d / 2 + 0.2], 0.012);
  return k;
};
/** a small basin in a counter of its own */
function sinkBar() {
  const { w, d, h } = size('sinkBar');
  const k = new Kit();
  baseCabinets(k, -w / 2, w / 2, d, h, false, false);
  k.box('quartz', -w / 2, w / 2, h - 0.03, h, -d / 2, d / 2);
  k.cyl('stainless', 0, h, 0.03, 0.15, 0.004);
  k.cyl('chrome', 0, h, -d / 2 + 0.07, 0.014, 0.28);
  k.rod('chrome', [0, h + 0.27, -d / 2 + 0.07], [0, h + 0.27, -d / 2 + 0.2], 0.011);
  return k;
}
/** an alcove tub with a shower over it: panels on three sides, a glass screen at the front */
function bathtubShower() {
  const { w, d, h } = size('bathtubShower');
  const k = new Kit();
  const [rim, top] = [0.07, 0.5];
  k.box('porcelain', -w / 2 + rim, w / 2 - rim, 0, 0.24, -d / 2 + rim, d / 2 - rim);
  for (const z of [-d / 2, d / 2 - rim]) k.box('porcelain', -w / 2, w / 2, 0, top, z, z + rim, 0.02);
  for (const x of [-w / 2, w / 2 - rim]) k.box('porcelain', x, x + rim, 0, top, -d / 2, d / 2, 0.02);
  k.box('porcelain', -w / 2, w / 2, top, h, -d / 2, -d / 2 + 0.012);
  for (const x of [-w / 2, w / 2 - 0.012]) k.box('porcelain', x, x + 0.012, top, h, -d / 2, d / 2);
  const x = -w / 2 + 0.03;
  k.rod('chrome', [x, h - 0.12, 0], [x + 0.2, h - 0.16, 0], 0.011);
  k.cyl('chrome', x + 0.2, h - 0.2, 0, 0.06, 0.025);
  k.cyl('chrome', x + 0.02, 1.05, 0, 0.035, 0.03);
  k.rod('chrome', [x, top + 0.14, 0], [x + 0.15, top + 0.14, 0], 0.014);
  k.box('glass', -w / 2 + 0.02, 0, top, h - 0.25, d / 2 - 0.04, d / 2 - 0.032);
  return k;
}
function vanitySmall() {
  const { w, d, h } = size('vanitySmall');
  const k = new Kit({ cabinet: 0x8a6a4a, carcass: 0x7a5c40 });
  const z0 = -d / 2;
  const z1 = d / 2;
  k.box('kick', -w / 2 + 0.03, w / 2 - 0.03, 0, 0.12, z0 + 0.02, z1 - 0.08);
  k.box('carcass', -w / 2, w / 2, 0.12, h - 0.03, z0, z1 - 0.03);
  for (const x0 of [-w / 2, 0]) {
    k.box('cabinet', x0 + 0.003, x0 + w / 2 - 0.003, 0.123, h - 0.033, z1 - 0.03, z1 - 0.01, 0.004);
    k.barX('brushed', x0 + w / 4 - 0.05, x0 + w / 4 + 0.05, h - 0.09, z1 - 0.01, 0.022, 0.006);
  }
  k.box('quartz', -w / 2, w / 2, h - 0.03, h, z0, z1, 0.004);
  const basin = new THREE.CylinderGeometry(0.17, 0.14, 0.12, 32, 1, true);
  basin.scale(1, 1, 0.75);
  k.add('porcelain', basin, 0, h + 0.06, 0.03);
  const inner = new THREE.CylinderGeometry(0.157, 0.157, 0.005, 32);
  inner.scale(1, 1, 0.75);
  k.add('porcelain', inner, 0, h + 0.03, 0.03);
  k.cyl('chrome', 0, h, z0 + 0.05, 0.016, 0.22);
  k.rod('chrome', [0, h + 0.21, z0 + 0.05], [0, h + 0.21, z0 + 0.14], 0.011);
  k.box('walnut', -0.26, 0.26, h + 0.27, h + 0.97, z0, z0 + 0.025, 0.006);
  k.box('mirror', -0.235, 0.235, h + 0.295, h + 0.945, z0 + 0.025, z0 + 0.03);
  return k;
}

function tubFreestanding() {
  const { w, d, h } = size('tubFreestanding');
  const k = new Kit();
  // an oval shell, wider at the rim, with its water line
  const r = d / 2;
  const oval = (g: THREE.CylinderGeometry) => g.scale(w / d, 1, 1);
  const shell = new THREE.CylinderGeometry(r, r * 0.8, h, 40, 1, true);
  oval(shell);
  k.add('porcelain', shell, 0, h / 2, 0);
  const inside = new THREE.CylinderGeometry(r * 0.92, r * 0.92, 0.01, 40);
  oval(inside);
  k.add('enamel', inside, 0, h * 0.55, 0);
  const rim = new THREE.TorusGeometry(r * 0.97, r * 0.03, 8, 40);
  rim.scale(w / d, 1, 1);
  k.add('porcelain', rim, 0, h - 0.015, 0, { x: Math.PI / 2 });
  return k;
}

function sauna() {
  const { w, d, h } = size('sauna');
  const k = new Kit();
  const hw = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  // timber cabin with a glass front, two benches and a stove
  k.box('oak', -hw, hw, 0, 0.06, z0, z1);
  k.box('oak', -hw, hw, h - 0.08, h, z0, z1);
  k.box('oak', -hw, hw, 0.06, h - 0.08, z0, z0 + 0.05);
  k.box('oak', -hw, -hw + 0.05, 0.06, h - 0.08, z0, z1);
  k.box('oak', hw - 0.05, hw, 0.06, h - 0.08, z0, z1);
  k.box('darkGlass', -hw + 0.05, hw - 0.05, 0.06, h - 0.08, z1 - 0.02, z1 - 0.01);
  k.box('oak', 0.24, 0.3, 0.06, h - 0.08, z1 - 0.04, z1);
  k.barY('walnut', 0.18, 0.9, 1.3, z1 - 0.01, 0.03, 0.012);
  for (let i = 0; i < 4; i++) k.box('oak', -hw + 0.06, hw - 0.06, 0.88, 0.91, z0 + 0.07 + i * 0.12, z0 + 0.17 + i * 0.12);
  for (let i = 0; i < 3; i++) k.box('oak', -hw + 0.06, hw - 0.5, 0.44, 0.47, z0 + 0.56 + i * 0.1, z0 + 0.64 + i * 0.1);
  k.box('castIron', hw - 0.45, hw - 0.1, 0.06, 0.65, z1 - 0.45, z1 - 0.12, 0.02);
  return k;
}

function pantry() {
  const { w, d, h } = size('pantry');
  const k = new Kit();
  const z1 = d / 2;
  k.box('kick', -w / 2 + 0.02, w / 2 - 0.02, 0, 0.1, -d / 2, z1 - 0.06);
  k.box('carcass', -w / 2, w / 2, 0.1, h, -d / 2, z1 - 0.02);
  for (const s of [-1, 1]) {
    k.box('cabinet', s < 0 ? -w / 2 + 0.003 : 0.002, s < 0 ? -0.002 : w / 2 - 0.003, 0.103, h - 0.003, z1 - 0.02, z1, 0.004);
    k.barY('brushed', s * 0.04, 0.9, 1.3, z1, 0.022, 0.006);
  }
  return k;
}

/** Two pedal bins side by side: one for trash, one for recycling. */
function trashBins() {
  const { w, d, h } = size('trashBins');
  const k = new Kit();
  const z1 = d / 2;
  for (const s of [-1, 1]) {
    const [x0, x1] = s < 0 ? [-w / 2, -0.01] : [0.01, w / 2];
    k.box(s < 0 ? 'stainless' : 'plastic', x0, x1, 0.03, h - 0.06, -d / 2, z1 - 0.03, 0.02);
    k.box('kick', x0 + 0.01, x1 - 0.01, 0, 0.03, -d / 2 + 0.01, z1 - 0.04);
    k.box('kick', x0, x1, h - 0.055, h, -d / 2, z1 - 0.03, 0.015);
    k.box('brushed', (x0 + x1) / 2 - 0.05, (x0 + x1) / 2 + 0.05, 0.02, 0.035, z1 - 0.03, z1, 0.004);
  }
  return k;
}

function barStool() {
  const { w, d, h } = size('barStool');
  const k = new Kit();
  const r = Math.min(w, d) / 2;
  k.box('upholstery', -r, r, h - 0.07, h, -r, r, 0.03);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod('walnut', [x * r * 0.92, 0, z * r * 0.92], [x * r * 0.7, h - 0.06, z * r * 0.7], 0.014, 8);
  for (const z of [-1, 1]) k.rod('brushed', [-r * 0.85, 0.25, z * r * 0.85], [r * 0.85, 0.25, z * r * 0.85], 0.009, 8);
  return k;
}

function theaterSeats() {
  const { w, d, h } = size('theaterSeats');
  const k = new Kit({ upholstery: 0x4a2326 });
  const z0 = -d / 2;
  const z1 = d / 2;
  const arm = 0.14;
  const seat = (w - 4 * arm) / 3;
  for (let i = 0; i < 4; i++) {
    const x = -w / 2 + i * (seat + arm);
    k.box('upholstery', x, x + arm, 0.05, 0.62, z0 + 0.1, z1, 0.03);
    k.cyl('plastic', x + arm / 2, 0.62, z1 - 0.15, 0.045, 0.01);
  }
  for (let i = 0; i < 3; i++) {
    const x = -w / 2 + arm + i * (seat + arm);
    k.box('upholstery', x, x + seat, 0.05, 0.46, z0 + 0.2, z1 - 0.02, 0.04);
    k.box('upholstery', x, x + seat, 0.4, h, z0, z0 + 0.24, 0.05);
    k.box('upholstery', x + 0.04, x + seat - 0.04, h - 0.26, h - 0.04, z0 + 0.22, z0 + 0.3, 0.03);
  }
  return k;
}

function theaterScreen() {
  const { w, d, h } = size('theaterScreen');
  const k = new Kit();
  const z0 = -d / 2;
  const low = 0.75;
  k.box('plastic', -w / 2, w / 2, low, h, z0, z0 + 0.03, 0.005);
  k.box('linen', -w / 2 + 0.05, w / 2 - 0.05, low + 0.05, h - 0.05, z0 + 0.03, z0 + 0.034);
  // speakers and a low shelf under the screen
  k.box('walnut', -w / 2, w / 2, 0.1, 0.4, z0, d / 2, 0.006);
  for (const x of [-w / 2 + 0.2, 0, w / 2 - 0.2]) k.box('mesh', x - 0.12, x + 0.12, 0.14, 0.36, d / 2 - 0.004, d / 2);
  return k;
}

/* -------------------------------------------------------------------------------- office */

function officeChair() {
  const { w, d } = size('officeChair');
  const k = new Kit({ upholstery: 0x3b4148 });
  // five-star base on casters, gas column, seat, mesh back, arms
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const r = Math.min(w, d) / 2 - 0.04;
    const ex = Math.sin(a) * r;
    const ez = Math.cos(a) * r;
    k.rod('plastic', [0, 0.1, 0], [ex, 0.07, ez], 0.018, 8);
    k.sphere('rubber', ex, 0.03, ez, 0.03);
  }
  k.cyl('plastic', 0, 0.08, 0, 0.04, 0.05, 0.05);
  k.cyl('chrome', 0, 0.13, 0, 0.022, 0.3);
  k.box('plastic', -0.12, 0.12, 0.42, 0.45, -0.12, 0.12, 0.01);
  k.box('upholstery', -0.25, 0.25, 0.45, 0.52, -0.22, 0.24, 0.035);
  k.box('plastic', -0.03, 0.03, 0.45, 0.62, -0.27, -0.21, 0.01);
  k.box('mesh', -0.23, 0.23, 0.58, 1.12, -0.29, -0.25, 0.05);
  k.box('plastic', -0.235, 0.235, 0.56, 1.14, -0.3, -0.28, 0.04);
  for (const sx of [-1, 1]) {
    k.rod('plastic', [sx * 0.23, 0.47, -0.02], [sx * 0.23, 0.66, -0.02], 0.014, 8);
    k.box('plastic', sx * 0.23 - 0.035, sx * 0.23 + 0.035, 0.66, 0.685, -0.14, 0.12, 0.012);
  }
  return k;
}

function filingCab() {
  const { w, d, h } = size('filingCab');
  const k = new Kit();
  const z1 = d / 2;
  k.box('steel', -w / 2, w / 2, 0, h, -d / 2, z1 - 0.015, 0.006);
  const n = 4;
  const dh = (h - 0.04) / n;
  for (let i = 0; i < n; i++) {
    const y0 = 0.02 + i * dh + 0.003;
    const y1 = 0.02 + (i + 1) * dh - 0.003;
    k.box('steel', -w / 2 + 0.006, w / 2 - 0.006, y0, y1, z1 - 0.015, z1, 0.004);
    k.barX('brushed', -0.07, 0.07, y1 - 0.08, z1, 0.02, 0.006);
    k.box('brushed', -0.04, 0.04, y1 - 0.05, y1 - 0.025, z1, z1 + 0.003);
  }
  return k;
}

/** open steel shelving: four posts and five decks */
function storageShelves() {
  const { w, d, h } = size('storageShelves');
  const k = new Kit();
  for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) for (const z of [-d / 2 + 0.02, d / 2 - 0.02]) k.box('steel', x - 0.02, x + 0.02, 0, h, z - 0.02, z + 0.02);
  for (let i = 0; i < 5; i++) {
    const y = 0.08 + (i * (h - 0.13)) / 4;
    k.box('steel', -w / 2, w / 2, y, y + 0.035, -d / 2, d / 2, 0.003);
  }
  return k;
}

/** a closed safe: body, one door with hinges, a dial and a handle */
function gunSafe() {
  const { w, d, h } = size('gunSafe');
  const k = new Kit();
  const z1 = d / 2;
  k.box('blackGlass', -w / 2, w / 2, 0.03, h, -d / 2, z1 - 0.05, 0.012);
  k.box('steel', -w / 2 + 0.03, w / 2 - 0.03, 0.07, h - 0.04, z1 - 0.05, z1 - 0.02, 0.008);
  for (const y of [h * 0.2, h * 0.8]) k.box('brushed', -w / 2 + 0.005, -w / 2 + 0.03, y - 0.05, y + 0.05, z1 - 0.05, z1 - 0.015, 0.004);
  k.disc('chrome', w * 0.22, h * 0.62, z1 - 0.02, 0.045, 0.02);
  k.barX('chrome', w * 0.12, w * 0.32, h * 0.5, z1 - 0.02, 0.05, 0.01);
  return k;
}

/* ------------------------------------------------------------------------------- utility */

function laundry(t: 'washer' | 'dryer') {
  const { w, d, h } = size(t);
  const k = new Kit();
  const z1 = d / 2;
  k.box('rubber', -w / 2 + 0.04, w / 2 - 0.04, 0, 0.03, -d / 2 + 0.04, z1 - 0.06);
  k.box('enamel', -w / 2, w / 2, 0.03, h, -d / 2, z1, 0.025);
  // control panel: display, dial, buttons
  const cy = h - 0.08;
  k.box('blackGlass', -w / 2 + 0.02, w / 2 - 0.02, cy - 0.06, cy + 0.06, z1 - 0.004, z1 + 0.003, 0.006);
  k.disc('chrome', 0.05, cy, z1 + 0.01, 0.035, 0.03);
  k.box('darkGlass', -w / 2 + 0.06, -w / 2 + 0.22, cy - 0.025, cy + 0.025, z1 + 0.003, z1 + 0.005);
  // round door: chrome ring, glass (washer) or white (dryer)
  const dy = 0.03 + (cy - 0.06 - 0.03) / 2;
  k.ring('chrome', 0, dy, z1 + 0.02, 0.2, 0.03);
  k.disc(t === 'washer' ? 'darkGlass' : 'enamel', 0, dy, z1 + 0.018, 0.18, 0.02);
  k.disc('kick', 0, dy, z1 + 0.003, 0.23, 0.006);
  k.box('chrome', 0.17, 0.2, dy - 0.05, dy + 0.05, z1 + 0.02, z1 + 0.05, 0.008);
  return k;
}

function waterHeater() {
  const { w, h } = size('waterHeater');
  const k = new Kit();
  const r = w / 2 - 0.04;
  const body = h - 0.2;
  k.cyl('enamel', 0, 0.02, 0, r, body, r, 32);
  k.cyl('enamel', 0, 0.02 + body, 0, r * 0.82, 0.05, r, 32);
  k.cyl('rubber', 0, 0, 0, r - 0.02, 0.02, r - 0.02, 24);
  // pipes, relief valve, control box with its label
  for (const sx of [-1, 1]) {
    k.cyl('copper', sx * 0.1, 0.07 + body, 0, 0.012, h - body - 0.07);
    k.cyl('brushed', sx * 0.1, 0.07 + body, 0, 0.02, 0.03);
  }
  k.rod('brushed', [r * 0.7, body - 0.15, r * 0.7], [r * 0.95, body - 0.15, r * 0.95], 0.012);
  k.rod('copper', [r * 0.95, body - 0.15, r * 0.95], [r * 0.95, 0.15, r * 0.95], 0.01);
  k.box('steel', -0.08, 0.08, 0.25, 0.4, r - 0.02, r + 0.04, 0.01);
  k.box('chrome', -0.03, 0.03, 0.3, 0.35, r + 0.04, r + 0.05);
  return k;
}

function hvac() {
  const { w, d, h } = size('hvac');
  const k = new Kit();
  const hw = w / 2;
  const hd = d / 2;
  k.box('castIron', -hw + 0.02, hw - 0.02, 0, 0.06, -hd + 0.02, hd - 0.02);
  // corner posts, louvred coil guards on the sides, top with a fan grille
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('steel', sx * hw - (sx > 0 ? 0.05 : 0), sx * hw + (sx < 0 ? 0.05 : 0), 0.06, h - 0.06, sz * hd - (sz > 0 ? 0.05 : 0), sz * hd + (sz < 0 ? 0.05 : 0), 0.006);
  k.box('grille', -hw + 0.04, hw - 0.04, 0.08, h - 0.08, -hd + 0.04, hd - 0.04);
  for (let y = 0.1; y < h - 0.08; y += 0.035) {
    k.box('steel', -hw + 0.05, hw - 0.05, y, y + 0.012, hd - 0.04, hd - 0.025);
    k.box('steel', -hw + 0.05, hw - 0.05, y, y + 0.012, -hd + 0.025, -hd + 0.04);
    k.box('steel', hw - 0.04, hw - 0.025, y, y + 0.012, -hd + 0.05, hd - 0.05);
    k.box('steel', -hw + 0.025, -hw + 0.04, y, y + 0.012, -hd + 0.05, hd - 0.05);
  }
  k.box('steel', -hw, hw, h - 0.06, h - 0.03, -hd, hd, 0.01);
  k.cyl('grille', 0, h - 0.03, 0, Math.min(hw, hd) - 0.06, 0.02, Math.min(hw, hd) - 0.06, 32);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI;
    const r = Math.min(hw, hd) - 0.06;
    k.rod('steel', [Math.cos(a) * r, h - 0.005, Math.sin(a) * r], [-Math.cos(a) * r, h - 0.005, -Math.sin(a) * r], 0.005, 6);
  }
  for (const rr of [Math.min(hw, hd) - 0.15, Math.min(hw, hd) - 0.06]) k.add('steel', new THREE.TorusGeometry(rr, 0.007, 6, 32), 0, h - 0.005, 0, { x: Math.PI / 2 });
  // service panel
  k.box('steel', hw - 0.3, hw - 0.06, h - 0.4, h - 0.1, hd - 0.03, hd - 0.015, 0.004);
  return k;
}

/* --------------------------------------------------------------------------------- index */

const BUILDERS: Partial<Record<FurnitureType, () => Kit>> = {
  bedQueen: () => bed('bedQueen', 0xb9c3cb),
  bedKing: () => bed('bedKing', 0xc9b8a4),
  bedTwin: () => bed('bedTwin', 0x8fa79a),
  bedFull: () => bed('bedFull', 0xa9b3a0),
  bedBunk: bunkBed,
  closet,
  fridge,
  stove,
  counter,
  counterMedium: () => counter('counterMedium'),
  counterSmall: () => counter('counterSmall'),
  island,
  sink,
  dishwasher,
  diningTable4: () => diningTable('diningTable4'),
  diningTable6: () => diningTable('diningTable6'),
  toilet,
  shower: () => shower(),
  showerMedium: () => shower('showerMedium'),
  bathtub,
  vanity,
  showerWalkIn: () => walkInShower('showerWalkIn'),
  showerLarge: () => walkInShower('showerLarge'),
  showerExtraLarge: () => walkInShower('showerExtraLarge'),
  vanityDouble,
  vanitySmall,
  vanityWall,
  sinkLaundry: deepSink('sinkLaundry', 'porcelain'),
  sinkUtility: deepSink('sinkUtility', 'stainless'),
  sinkBar,
  bathtubShower,
  tubFreestanding,
  sauna,
  pantry,
  trashBins,
  barStool,
  theaterSeats,
  theaterScreen,
  officeChair,
  filingCab,
  storageShelves,
  gunSafe,
  washer: () => laundry('washer'),
  dryer: () => laundry('dryer'),
  waterHeater,
  hvac,
};

/** Furniture types with a procedural model. */
export const PROCEDURAL_FURNITURE: readonly FurnitureType[] = Object.keys(BUILDERS) as FurnitureType[];

/**
 * A procedural model for a furniture type, as a group of meshes (one per material) in metres,
 * front towards +z: hand it to `normaliseModel`. Null for types drawn otherwise.
 */
export function proceduralFurniture(type: string): THREE.Group | null {
  const b = BUILDERS[type as FurnitureType];
  return b ? b().group() : null;
}
