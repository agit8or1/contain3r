/**
 * Site and landscaping models (realistic-renderer directive §8): trees, shrubs, a hedge, a garden
 * bed and a post light, built in code from simple parts with physically based materials, in the
 * same way as the procedural furnishings (furnishings.ts): each model is built at the catalog size
 * of its type (metres; width along x, depth along z, front towards +z, ground at y = 0) and
 * returned as a THREE.Group for `normaliseModel`, so it is drawn inside the instanced meshes,
 * baked into the item's box. Crowns are cut-out leaf cards shaded as soft volumes (foliage.ts); their
 * places come from a fixed seed per type, so a model is the same on every load.
 *
 * Fences, driveways and walkways are not models: they are drawn from parts (site.ts), so a fence
 * of any length keeps its post spacing and a paved area its texture scale. Drawing only: never a
 * quantity, never a structural or planting specification.
 */
import * as THREE from 'three';
import { OUTDOOR_DEFS, type OutdoorType } from '@contain3r/model/v4';
import { Kit } from './furnishings.js';
import { crownPoints, leafCards, rng } from './foliage.js';

/** Catalog size in metres: width (x), depth (z), height (y). */
function size(t: OutdoorType) {
  const d = OUTDOOR_DEFS[t];
  return { w: d.widthMm / 1000, d: d.depthMm / 1000, h: d.heightMm / 1000 };
}

/** A crown of leaf cards in two greens, filling an ellipsoid centred at (x, cy, z). */
function crown(k: Kit, c: readonly [number, number, number], r: readonly [number, number, number], count: number, lobes: number, card: number, seed: number) {
  const pts = crownPoints(count, lobes, c, r, card, seed);
  const heart = [c[0], c[1] - r[1] * 0.35, c[2]] as const;
  k.add('sprayLeaf', leafCards(pts.filter((_, i) => i % 5 < 3), heart, seed + 1), 0, 0, 0);
  k.add('sprayLight', leafCards(pts.filter((_, i) => i % 5 >= 3), heart, seed + 2), 0, 0, 0);
}

/* ------------------------------------------------------------------------------- trees */

function shadeTree() {
  const { w, d, h } = size('treeShade');
  const k = new Kit();
  const trunkH = h * 0.4;
  k.cyl('bark', 0, 0, 0, 0.15, trunkH, 0.22, 14);
  k.cyl('bark', 0, 0, 0, 0.22, 0.3, 0.38, 14);
  const r = rng(11);
  // limbs, each with two branches, reaching into the crown
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r() * 0.6;
    const len = w * (0.15 + r() * 0.07);
    const y0 = trunkH * (0.8 + r() * 0.18);
    const end: [number, number, number] = [Math.cos(a) * len, trunkH + h * (0.12 + r() * 0.12), Math.sin(a) * len];
    k.rod('bark', [0, y0, 0], end, 0.065, 7);
    for (const s of [-0.5, 0.5]) k.rod('bark', end, [end[0] + Math.cos(a + s) * len * 0.8, end[1] + h * (0.06 + r() * 0.08), end[2] + Math.sin(a + s) * len * 0.8], 0.035, 5);
  }
  crown(k, [0, h * 0.66, 0], [w * 0.47, h * 0.33, d * 0.47], 1500, 13, w * 0.1, 101);
  return k;
}

function conifer() {
  const { w, h } = size('treeConifer');
  const k = new Kit();
  k.cyl('bark', 0, 0, 0, 0.03, h * 0.94, 0.15, 10);
  const r = rng(23);
  const pts: { x: number; y: number; z: number; s: number }[] = [];
  // whorls of drooping boughs, shorter towards the top
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const y = h * (0.1 + 0.86 * t);
    const rad = (w / 2) * (1 - t) ** 0.85 * (0.88 + r() * 0.2) + 0.08;
    const n = Math.max(3, Math.round(15 * (1 - t * 0.6)));
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + i * 1.3 + r() * 0.3;
      for (const u of rad > 0.7 ? [0.35, 0.65, 0.92] : [0.6]) pts.push({ x: Math.cos(a) * rad * u, y: y - rad * u * 0.32, z: Math.sin(a) * rad * u, s: Math.max(0.62, rad * 0.62) * (0.85 + r() * 0.3) });
    }
  }
  k.add('sprayNeedle', leafCards(pts, [0, h * 0.25, 0], 24), 0, 0, 0);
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
  for (let i = 0; i < 7; i++) k.rod('bark', [0, 0, 0], [Math.cos(i * 0.9) * w * 0.22, h * 0.5, Math.sin(i * 0.9) * d * 0.22], 0.012, 5);
  crown(k, [0, h * 0.5, 0], [w * 0.5, h * 0.5, d * 0.5], 260, 6, w * 0.24, 53);
  return k;
}

function hedge() {
  const { w, d, h } = size('hedge');
  const k = new Kit();
  // a dark core, and leaves over its trimmed faces
  k.box('leaf', -w / 2 + 0.12, w / 2 - 0.12, 0.03, h - 0.12, -d / 2 + 0.12, d / 2 - 0.12, 0.1);
  const r = rng(71);
  const faces = [w * h, w * h, w * d, d * h, d * h];
  const total = faces.reduce((a, b) => a + b, 0);
  const pts = faces.flatMap((area, f) =>
    Array.from({ length: Math.round((620 * area) / total) }, () => {
      const [u, v] = [r() - 0.5, r()];
      const at = 0.42;
      const p = f < 2 ? [u * w * 0.94, v * h * 0.94, (f ? 1 : -1) * d * at] : f === 2 ? [u * w * 0.94, h * 0.93, (v - 0.5) * d * 0.85] : [(f === 3 ? 1 : -1) * (w / 2 - d * 0.08), v * h * 0.94, u * d * 0.85];
      return { x: p[0]!, y: p[1]!, z: p[2]!, s: 0.26 * (0.8 + r() * 0.4) };
    }),
  );
  k.add('sprayLeaf', leafCards(pts.filter((_, i) => i % 3), [0, h * 0.3, 0], 72), 0, 0, 0);
  k.add('sprayLight', leafCards(pts.filter((_, i) => i % 3 === 0), [0, h * 0.3, 0], 73), 0, 0, 0);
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
  // a back row of low shrubs, a front row of grasses and flowering perennials
  const r = rng(89);
  const nBack = Math.max(2, Math.round(w / 0.75));
  for (let i = 0; i < nBack; i++) crown(k, [-w / 2 + (w * (i + 0.5)) / nBack, eh + (h - eh) * 0.42, -d * 0.18], [0.34, (h - eh) * 0.44, 0.32], 90, 4, 0.24, 90 + i * 5);
  const nFront = Math.max(3, Math.round(w / 0.45));
  const row = Array.from({ length: nFront }, (_, i) => ({ x: -w / 2 + (w * (i + 0.5)) / nFront, y: eh - 0.03, z: d * 0.2 }));
  k.add('sprayBlade', leafCards(row.flatMap((p) => [0, 1, 2].map(() => ({ x: p.x + (r() - 0.5) * 0.14, y: p.y, z: p.z + (r() - 0.5) * 0.14, s: 0.26 + r() * 0.08 }))), [0, -1, 0], 120, true), 0, 0, 0);
  for (const [m, odd] of [['sprayBloomA', 0], ['sprayBloomB', 1]] as const)
    k.add(m, leafCards(row.filter((_, i) => i % 2 === odd).flatMap((p) => [0, 1, 2].map(() => ({ x: p.x + (r() - 0.5) * 0.12, y: eh + 0.2 + r() * 0.05, z: p.z + (r() - 0.5) * 0.12, s: 0.18 }))), [0, -1, 0], 130 + odd), 0, 0, 0);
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
