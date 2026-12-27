/**
 * Structural visualisation (3D overlay). A PRELIMINARY GEOMETRIC SCREEN, not a structural analysis:
 * it shows where corner castings bear on castings below, where they bear on a roof (needs an
 * engineer), where nothing is below (unsupported), the vertical load path from aligned castings
 * to the ground, ground support points (symbols only — no footing size is implied), and combined
 * containers whose shared wall is removed (preliminary-engineering).
 *
 * Corner fitting size used for the markers: ISO 1161 corner fitting, nominal 178 mm × 162 mm ×
 * 118 mm (length × width × height). Marker sizes are drawing symbols, not construction data.
 */
import * as THREE from 'three';
import { containerDims, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { CASTING_TOL, containerCorners, containerRect, joinCut, type SupportResult } from '@contain3r/geometry';
import { buildsOf } from './builds.js';
import { shellDims } from './shell.js';
import { M } from './scene.js';

export const CASTING_MM = { length: 178, width: 162, height: 118 } as const;
/** Size of the ground support symbol (drawing symbol only, not a footing size). */
export const SUPPORT_SYMBOL_MM = 400;

export const STRUCTURE_COLORS = {
  ground: 0x3b82f6,
  casting: 0x16a34a,
  roof: 0xf59e0b,
  none: 0xdc2626,
  loadPath: 0x22c55e,
  support: 0x94a3b8,
  join: 0xef4444,
} as const;

/** The parts of the overlay that can be switched off one by one; each is a child of its group with that name. */
export const STRUCTURE_PARTS = ['castings', 'load-paths', 'support-points', 'wall-removals'] as const;
export type StructurePart = (typeof STRUCTURE_PARTS)[number];

export interface StructureSummary {
  /** bottom corner castings by status */
  castings: { ground: number; casting: number; roof: number; none: number };
  /** distinct ground support points (castings of ground-level boxes, shared corners merged) */
  supportPoints: number;
  /** wall removals (all preliminary-engineering until an engineer specifies them) */
  joins: number;
  engineeringItems: number;
}

export interface StructureOverlay {
  group: THREE.Group;
  summary: StructureSummary;
  dispose(): void;
}

export function buildStructureOverlay(doc: Design, support: readonly SupportResult[], elevationsMm: readonly number[]): StructureOverlay {
  const group = new THREE.Group();
  group.name = 'structure';
  const elevOf = new Map(doc.levels.map((l, i) => [l.id, elevationsMm[i] ?? 0]));
  const levelIndex = new Map(doc.levels.map((l, i) => [l.id, i]));
  const summary: StructureSummary = { castings: { ground: 0, casting: 0, roof: 0, none: 0 }, supportPoints: 0, joins: 0, engineeringItems: 0 };
  const disposables: { dispose(): void }[] = [];

  const castings: { m: THREE.Matrix4; color: number }[] = [];
  const lines: number[] = [];
  const supports: THREE.Vector3[] = [];
  const q = new THREE.Quaternion();
  for (const r of support) {
    const c = doc.entities[r.id] as ContainerEntity | undefined;
    if (!c || c.kind !== 'container') continue;
    const y = (elevOf.get(c.levelId) ?? 0) + CASTING_MM.height / 2;
    const corners = containerCorners(c);
    const rr = containerRect(c);
    const cx = (rr.minX + rr.maxX) / 2;
    const cy = (rr.minY + rr.maxY) / 2;
    const ground = levelIndex.get(c.levelId) === 0;
    if (r.status === 'bearing-needs-engineering' || r.status === 'unsupported') summary.engineeringItems++;
    corners.forEach((k, i) => {
      const status = ground ? 'ground' : r.corners[i]!;
      summary.castings[status]++;
      // marker centred on the casting, inset from the external corner
      const along = (rr.maxX - rr.minX) >= (rr.maxY - rr.minY);
      const ix = (along ? CASTING_MM.length : CASTING_MM.width) / 2;
      const iy = (along ? CASTING_MM.width : CASTING_MM.length) / 2;
      const px = k.x + (k.x < cx ? ix : -ix);
      const py = k.y + (k.y < cy ? iy : -iy);
      const s = new THREE.Vector3((along ? CASTING_MM.length : CASTING_MM.width) * 1.6 * M, CASTING_MM.height * 1.6 * M, (along ? CASTING_MM.width : CASTING_MM.length) * 1.6 * M);
      castings.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(px * M, y * M, py * M), q, s), color: STRUCTURE_COLORS[status] });
      if (ground) supports.push(new THREE.Vector3(k.x, 0, k.y));
      else if (status === 'casting') lines.push(px * M, y * M, py * M, px * M, 0, py * M);
    });
  }
  if (castings.length) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.95 });
    const im = new THREE.InstancedMesh(geo, mat, castings.length);
    castings.forEach((c, i) => {
      im.setMatrixAt(i, c.m);
      im.setColorAt(i, new THREE.Color(c.color));
    });
    im.name = 'castings';
    im.renderOrder = 10;
    im.frustumCulled = false;
    group.add(im);
    disposables.push(geo, mat, im);
  }
  if (lines.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    const mat = new THREE.LineBasicMaterial({ color: STRUCTURE_COLORS.loadPath, depthTest: false, transparent: true, opacity: 0.8 });
    const ls = new THREE.LineSegments(geo, mat);
    ls.name = 'load-paths';
    ls.renderOrder = 9;
    ls.frustumCulled = false;
    group.add(ls);
    disposables.push(geo, mat);
  }
  // merge ground support points that coincide (shared corners of adjacent boxes)
  const merged: THREE.Vector3[] = [];
  for (const p of supports) if (!merged.some((m) => Math.hypot(m.x - p.x, m.z - p.z) <= CASTING_TOL)) merged.push(p);
  summary.supportPoints = merged.length;
  if (merged.length) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: STRUCTURE_COLORS.support, transparent: true, opacity: 0.9 });
    const im = new THREE.InstancedMesh(geo, mat, merged.length);
    const s = new THREE.Vector3(SUPPORT_SYMBOL_MM * M, 0.04, SUPPORT_SYMBOL_MM * M);
    merged.forEach((p, i) => im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(p.x * M, -0.015, p.z * M), q, s)));
    im.name = 'support-points';
    im.frustumCulled = false;
    group.add(im);
    disposables.push(geo, mat, im);
  }
  // wall removals: a red outline round the opening in the shared face. Not a filled panel: a
  // translucent panel there sat between the two rooms, so from inside one container the room
  // next door looked filtered red (owner report 2026-12-17).
  const joinMat = new THREE.LineBasicMaterial({ color: STRUCTURE_COLORS.join });
  const joinGeo = new THREE.BufferGeometry();
  // unit rectangle in the xy plane (scaled to the opening, less 10 mm a side so the lines clear the lining)
  joinGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  disposables.push(joinMat, joinGeo);
  const removals = new THREE.Group();
  removals.name = 'wall-removals';
  group.add(removals);
  const buildOf = buildsOf(doc);
  for (const id in doc.entities) {
    const j = doc.entities[id]!;
    if (j.kind !== 'join') continue;
    const a = doc.entities[j.a];
    const b = doc.entities[j.b];
    if (a?.kind !== 'container' || b?.kind !== 'container') continue;
    const f = joinCut(a, b, j);
    if (!f) continue;
    summary.joins++;
    summary.engineeringItems++;
    // the outline of what is removed: the whole wall, or the partial removal from its sill to its head
    const full = Math.min(containerDims(a).heightMm, containerDims(b).heightMm);
    const floor = Math.max(shellDims(a, buildOf(a.id)).floorTopMm, shellDims(b, buildOf(b.id)).floorTopMm);
    const y0 = f.full ? 0 : floor + (f.sillMm ?? 0);
    const y1 = f.full ? full : Math.min(full, floor + (f.headMm ?? full));
    const h = y1 - y0;
    const m = new THREE.LineLoop(joinGeo, joinMat);
    const mid = (f.from + f.to) / 2;
    m.scale.set((f.to - f.from) * M - 0.02, h * M - 0.02, 1);
    if (f.axis === 'x') {
      m.rotation.y = Math.PI / 2;
      m.position.set(f.at * M, ((elevOf.get(a.levelId) ?? 0) + y0 + h / 2) * M, mid * M);
    } else m.position.set(mid * M, ((elevOf.get(a.levelId) ?? 0) + y0 + h / 2) * M, f.at * M);
    m.name = `join:${id}`;
    m.renderOrder = 8;
    removals.add(m);
  }
  return {
    group,
    summary,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
