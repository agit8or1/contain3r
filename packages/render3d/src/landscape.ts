/**
 * Site and landscaping models (realistic-renderer directive §8): trees, shrubs, a hedge, a garden
 * bed and a post light, built in code from simple parts with physically based materials, in the
 * same way as the procedural furnishings (furnishings.ts): each model is built at the catalog size
 * of its type (metres; width along x, depth along z, front towards +z, ground at y = 0) and
 * returned as a THREE.Group for `normaliseModel`, so it is drawn inside the instanced meshes,
 * baked into the item's box. Canopies are jittered low-poly clusters with flat shading; the
 * jitter comes from a fixed seed per type, so a model is the same on every load.
 *
 * Fences, driveways and walkways are not models: they are drawn from parts (site.ts), so a fence
 * of any length keeps its post spacing and a paved area its texture scale. Drawing only: never a
 * quantity, never a structural or planting specification.
 */
import * as THREE from 'three';
import { OUTDOOR_DEFS, type OutdoorType } from '@contain3r/model/v4';
import { Kit, type MatKey } from './furnishings.js';

/** Small deterministic random numbers (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Catalog size in metres: width (x), depth (z), height (y). */
function size(t: OutdoorType) {
  const d = OUTDOOR_DEFS[t];
  return { w: d.widthMm / 1000, d: d.depthMm / 1000, h: d.heightMm / 1000 };
}

/**
 * A lumpy blob: an icosahedron whose vertices are pushed in and out by a smooth function of
 * their direction (so shared corners stay together and there are no cracks), scaled to (rx, ry, rz).
 */
function blob(rx: number, ry: number, rz: number, seed: number, detail = 1, amount = 0.22): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const a = 3 + (seed % 5);
  const b = (seed * 0.37) % 6.28;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = 1 + amount * (0.55 * Math.sin(a * x + b) * Math.cos(a * z - b) + 0.45 * Math.sin(a * 1.7 * y + b * 2));
    p.setXYZ(i, x * n * rx, y * n * ry, z * n * rz);
  }
  g.computeVertexNormals();
  return g;
}

/** A cluster of blobs filling an ellipsoid centred at (0, cy, 0) with radii (rx, ry, rz). */
function canopy(k: Kit, mats: readonly MatKey[], cy: number, rx: number, ry: number, rz: number, count: number, seed: number) {
  const r = rng(seed);
  // one core blob, then lobes around it towards the surface
  k.add(mats[0]!, blob(rx * 0.72, ry * 0.72, rz * 0.72, seed), 0, cy, 0);
  for (let i = 0; i < count; i++) {
    const th = r() * Math.PI * 2;
    const ph = Math.acos(1 - 2 * (0.15 + r() * 0.75)); // keep lobes off the very bottom
    const dist = 0.45 + r() * 0.2;
    const s = 0.38 + r() * 0.18;
    const x = Math.sin(ph) * Math.cos(th) * rx * dist;
    const y = Math.cos(ph) * ry * dist;
    const z = Math.sin(ph) * Math.sin(th) * rz * dist;
    k.add(mats[i % mats.length]!, blob(rx * s, ry * s, rz * s, seed + i + 1), x, cy + y, z);
  }
}

/* ------------------------------------------------------------------------------- trees */

function shadeTree() {
  const { w, d, h } = size('treeShade');
  const k = new Kit();
  const trunkH = h * 0.42;
  k.cyl('bark', 0, 0, 0, 0.16, trunkH, 0.24, 12);
  // root flare and a few limbs into the crown
  k.cyl('bark', 0, 0, 0, 0.24, 0.25, 0.36, 12);
  const r = rng(11);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + r() * 0.6;
    const len = w * (0.16 + r() * 0.08);
    k.rod('bark', [0, trunkH * 0.85, 0], [Math.cos(a) * len, trunkH + h * (0.12 + r() * 0.1), Math.sin(a) * len], 0.07, 7);
  }
  canopy(k, ['leaf', 'leafLight', 'leaf'], h * 0.68, w * 0.4, h * 0.3, d * 0.4, 16, 101);
  return k;
}

function conifer() {
  const { w, h } = size('treeConifer');
  const k = new Kit();
  k.cyl('bark', 0, 0, 0, 0.1, h * 0.3, 0.16, 10);
  const tiers = 6;
  const r = rng(23);
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const base = h * (0.1 + t * 0.66);
    const rad = (w / 2) * (1 - t * 0.78);
    const g = new THREE.ConeGeometry(rad, h * 0.3, 9, 1);
    g.rotateY(r() * Math.PI);
    // jitter the rim so the tiers do not read as perfect cones
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let j = 0; j < p.count; j++) if (p.getY(j) < 0) p.setXYZ(j, p.getX(j) * (0.88 + 0.24 * Math.abs(Math.sin(j * 2.3 + i))), p.getY(j) + 0.06 * Math.sin(j * 1.7), p.getZ(j) * (0.88 + 0.24 * Math.abs(Math.cos(j * 1.9 + i))));
    g.computeVertexNormals();
    k.add('needle', g, 0, base + h * 0.15, 0);
  }
  return k;
}

/** A palm frond: a narrow strip that arches out and droops, along +x before turning. */
function frond(len: number, width: number, droop: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(len, width, 8, 2);
  g.rotateX(-Math.PI / 2); // lie flat, x along the frond
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) + len / 2) / len; // 0 at the crown, 1 at the tip
    const z = p.getZ(i) * (1 - u * 0.75) * (0.3 + Math.sin(Math.PI * Math.min(1, u * 1.4)) * 0.7);
    const y = len * (0.25 * u - droop * u * u) - Math.abs(z) * 0.35; // arch up, then droop; V across the midrib
    p.setXYZ(i, u * len, y, z);
  }
  g.computeVertexNormals();
  return g;
}

function palm() {
  const { w, h } = size('treePalm');
  const k = new Kit();
  // a gently leaning, ringed trunk
  const segs = 9;
  const top = h * 0.82;
  const lean = w * 0.08;
  let prev: [number, number, number] = [0, 0, 0];
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const pt: [number, number, number] = [lean * t * t, top * t, 0];
    const rad = 0.17 - 0.05 * t;
    k.rod('palmBark', prev, pt, rad, 9);
    k.add('palmBark', new THREE.TorusGeometry(rad, 0.018, 5, 12), pt[0], pt[1] - 0.05, 0, { x: Math.PI / 2 });
    prev = pt;
  }
  const r = rng(37);
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.3;
    const g = frond(w * (0.42 + r() * 0.08), 0.5 + r() * 0.15, 0.55 + r() * 0.2);
    g.rotateY(a);
    k.add('frond', g, prev[0], prev[1] - 0.05, 0);
  }
  k.sphere('palmBark', prev[0], prev[1], 0, 0.22);
  return k;
}

/* ---------------------------------------------------------------------- shrubs and beds */

function shrub() {
  const { w, d, h } = size('shrub');
  const k = new Kit();
  canopy(k, ['leaf', 'leafLight'], h * 0.5, w * 0.42, h * 0.48, d * 0.42, 7, 53);
  return k;
}

function hedge() {
  const { w, d, h } = size('hedge');
  const k = new Kit();
  // a trimmed core with soft lumps along its length
  k.box('leaf', -w / 2 + 0.1, w / 2 - 0.1, 0.05, h - 0.08, -d / 2 + 0.08, d / 2 - 0.08, 0.2);
  const n = Math.max(3, Math.round(w / 0.7));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + d * 0.45 + ((w - d * 0.9) * i) / (n - 1);
    k.add(i % 2 ? 'leafLight' : 'leaf', blob(d * 0.48, h * 0.48, d * 0.5, 70 + i, 1, 0.12), x, h * 0.5, 0);
  }
  return k;
}

function gardenBed() {
  const { w, d, h } = size('gardenBed');
  const k = new Kit();
  const t = 0.05;
  const eh = 0.2;
  // timber edging and mulch
  k.box('edging', -w / 2, w / 2, 0, eh, -d / 2, -d / 2 + t);
  k.box('edging', -w / 2, w / 2, 0, eh, d / 2 - t, d / 2);
  k.box('edging', -w / 2, -w / 2 + t, 0, eh, -d / 2 + t, d / 2 - t);
  k.box('edging', w / 2 - t, w / 2, 0, eh, -d / 2 + t, d / 2 - t);
  k.box('mulch', -w / 2 + t, w / 2 - t, 0, eh - 0.03, -d / 2 + t, d / 2 - t);
  // a back row of low shrubs, a front row of flowering perennials
  const r = rng(89);
  const nBack = Math.max(2, Math.round(w / 0.75));
  for (let i = 0; i < nBack; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / nBack;
    const rad = 0.24 + r() * 0.08;
    k.add(i % 2 ? 'leafLight' : 'leaf', blob(rad, (h - eh) * 0.5, rad, 90 + i), x, eh + (h - eh) * 0.45, -d * 0.18);
  }
  const nFront = Math.max(3, Math.round(w / 0.45));
  for (let i = 0; i < nFront; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / nFront;
    k.add('leafLight', blob(0.15, 0.13, 0.15, 120 + i), x, eh + 0.12, d * 0.2);
    for (let j = 0; j < 4; j++) k.sphere(i % 2 ? 'bloomA' : 'bloomB', x + (r() - 0.5) * 0.2, eh + 0.2 + r() * 0.08, d * 0.2 + (r() - 0.5) * 0.2, 0.035);
  }
  return k;
}

/* -------------------------------------------------------------------------------- lights */

function postLight() {
  const { w, h } = size('postLight');
  const k = new Kit();
  const hw = w / 2;
  k.cyl('castIron', 0, 0, 0, hw * 0.55, 0.12, hw * 0.75, 16);
  k.cyl('castIron', 0, 0.12, 0, 0.04, h - 0.62, 0.05, 12);
  // lantern: frame, glowing glass, cap
  const y0 = h - 0.5;
  k.box('castIron', -hw * 0.55, hw * 0.55, y0, y0 + 0.04, -hw * 0.55, hw * 0.55);
  k.box('lantern', -hw * 0.45, hw * 0.45, y0 + 0.04, y0 + 0.36, -hw * 0.45, hw * 0.45);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('castIron', sx * hw * 0.5 - 0.012, sx * hw * 0.5 + 0.012, y0 + 0.04, y0 + 0.36, sz * hw * 0.5 - 0.012, sz * hw * 0.5 + 0.012);
  const cap = new THREE.ConeGeometry(hw * 0.95, 0.14, 4, 1);
  cap.rotateY(Math.PI / 4);
  k.add('castIron', cap, 0, y0 + 0.43, 0);
  return k;
}

/* --------------------------------------------------------------------------------- index */

const BUILDERS: Partial<Record<OutdoorType, () => Kit>> = {
  treeShade: shadeTree,
  treeConifer: conifer,
  treePalm: palm,
  shrub,
  hedge,
  gardenBed,
  postLight,
};

/** Site types drawn with a model in Realistic and Presentation. */
export const SITE_MODEL_TYPES: readonly OutdoorType[] = Object.keys(BUILDERS) as OutdoorType[];
export const hasSiteModel = (type: string): boolean => type in BUILDERS;

/**
 * A procedural model for a site type, as a group of meshes (one per material) in metres: hand it
 * to `normaliseModel`. Null for types drawn from parts (fences, paving) or not site items.
 */
export function proceduralSite(type: string): THREE.Group | null {
  const b = BUILDERS[type as OutdoorType];
  return b ? b().group() : null;
}
