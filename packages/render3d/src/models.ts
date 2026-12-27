/**
 * Furniture models (realistic-renderer directive §6, §9): vendored CC0 glTF models drawn in place
 * of the plain furniture boxes, inside the same instanced meshes. A model is baked into the unit
 * box (its parts keep their layout), so an item's instance matrix — footprint from the design —
 * places it exactly where the box was. Collision, bounds for the plan and quantities still use
 * the item's box (parts.ts); a model only changes the drawing.
 */
import * as THREE from 'three';
import { rotateQ } from '@contain3r/geometry';
import { furnitureDims, siteItemHeightMm, type FurnitureEntity, type OutdoorEntity } from '@contain3r/model/v4';
import type { VisualPart } from './detail.js';

export interface ModelPart {
  /** inside the unit box (−0.5…0.5 on each axis), model front towards +z */
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}
export interface FurnitureModel {
  parts: ModelPart[];
  /** natural size in mm: width (x), height (y), depth (z) */
  sizeMm: [number, number, number];
  /** triangles, all parts */
  triangles: number;
}

/** Shape id of part `i` of a furniture type's model. */
export const modelShape = (type: string, i: number) => `model:${type}:${i}` as const;
export const isModelShape = (s: string): s is `model:${string}` => s.startsWith('model:');

/**
 * Bake a loaded model into unit-box parts. `yawDeg` turns it first, for models whose front is not
 * +z. Multi-material meshes become one part per material group. Geometries are copied: the source
 * can be disposed.
 */
export function normaliseModel(root: THREE.Object3D, yawDeg = 0): FurnitureModel {
  root.updateMatrixWorld(true);
  const turn = new THREE.Matrix4().makeRotationY((yawDeg * Math.PI) / 180);
  const parts: ModelPart[] = [];
  const box = new THREE.Box3();
  const m4 = new THREE.Matrix4();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const groups = Array.isArray(mesh.material) && mesh.geometry.groups.length ? mesh.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    for (const g of groups) {
      let geo = mesh.geometry.clone();
      if (groups.length > 1) {
        // keep only this group's triangles
        const src = geo.index ? geo.toNonIndexed() : geo;
        const count = Math.min(g.count, src.getAttribute('position').count - g.start);
        const out = new THREE.BufferGeometry();
        for (const [name, attr] of Object.entries(src.attributes)) {
          const a = attr as THREE.BufferAttribute;
          out.setAttribute(name, new THREE.BufferAttribute(a.array.slice(g.start * a.itemSize, (g.start + count) * a.itemSize), a.itemSize, a.normalized));
        }
        geo = out;
      }
      geo.applyMatrix4(m4.multiplyMatrices(turn, mesh.matrixWorld));
      geo.computeBoundingBox();
      box.union(geo.boundingBox!);
      parts.push({ geometry: geo, material: mats[g.materialIndex ?? 0] ?? mats[0]! });
    }
  });
  if (!parts.length || box.isEmpty()) throw new Error('The model has no meshes.');
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  let triangles = 0;
  for (const p of parts) {
    p.geometry.translate(-c.x, -c.y, -c.z);
    p.geometry.scale(1 / Math.max(size.x, 1e-6), 1 / Math.max(size.y, 1e-6), 1 / Math.max(size.z, 1e-6));
    if (!p.geometry.getAttribute('normal')) p.geometry.computeVertexNormals();
    p.geometry.computeBoundingBox();
    p.geometry.computeBoundingSphere();
    triangles += (p.geometry.index ? p.geometry.index.count : p.geometry.getAttribute('position').count) / 3;
  }
  return { parts, sizeMm: [size.x * 1000, size.y * 1000, size.z * 1000], triangles: Math.round(triangles) };
}

/**
 * Whether a model is turned a quarter to fit an item's footprint: its long side goes along the
 * footprint's long side. Footprints within 15 % of square never turn, so square items (chairs,
 * ranges, showers) always face plan −y at rotation 0, whatever the model's own proportions.
 */
export function furnitureTurned(d: { lengthMm: number; widthMm: number }, modelSizeMm: readonly number[]): boolean {
  const ratio = Math.max(d.lengthMm, d.widthMm) / Math.max(1, Math.min(d.lengthMm, d.widthMm));
  if (ratio < 1.15) return false;
  return modelSizeMm[0]! >= modelSizeMm[2]! !== d.lengthMm >= d.widthMm;
}

/**
 * Where an item's model is drawn: its long side along the footprint's long side, width and depth
 * filling the footprint (the design is the source of truth), the height keeping the model's
 * proportions. At rotation 0 the front faces plan −y, or +x when the model is turned (see
 * furnitureTurned); it turns with the item: 90° → +x, 180° → +y, 270° → −x (plus the quarter).
 */
export function furnitureModelParts(e: Pick<FurnitureEntity, 'type' | 'cx' | 'cy' | 'rot'>, model: FurnitureModel, floorMm: number): VisualPart[] {
  const d = furnitureDims(e); // footprint at rotation 0: lengthMm along x, widthMm along y
  // the catalog names sides inconsistently (a sofa's long side is its width, a desk's its length):
  // the model's long side goes along the footprint's long side; an item long in y faces +x
  const turn = furnitureTurned(d, model.sizeMm);
  const across = turn ? d.widthMm : d.lengthMm; // along the model's x (its front)
  const deep = turn ? d.lengthMm : d.widthMm;
  const kx = across / Math.max(1, model.sizeMm[0]);
  const kz = deep / Math.max(1, model.sizeMm[2]);
  const sy = Math.round(model.sizeMm[1] * ((kx + kz) / 2));
  const f = rotateQ(0, -1, ((e.rot + (turn ? 90 : 0)) % 360) as FurnitureEntity['rot']);
  const rotY = Math.atan2(f.x, f.y);
  return model.parts.map((_, i) => ({ bucket: 'furniture' as const, shape: modelShape(e.type, i), cx: e.cx, cz: e.cy, y0: floorMm, sx: across, sy, sz: deep, rotY, color: 0xffffff }));
}

/**
 * Where a site item's model is drawn (trees, shrubs, hedges, beds, post lights): filling its
 * footprint (width along the item's width), as tall as its drawn height (siteItemHeightMm), on the
 * ground, turning with the item like furniture. Drawn in the 'site' bucket.
 */
export function siteModelParts(e: Pick<OutdoorEntity, 'type' | 'cx' | 'cy' | 'rot' | 'widthMm' | 'depthMm'>, model: FurnitureModel): VisualPart[] {
  const f = rotateQ(0, -1, e.rot);
  const rotY = Math.atan2(f.x, f.y);
  const sy = siteItemHeightMm(e);
  return model.parts.map((_, i) => ({ bucket: 'site' as const, shape: modelShape(e.type, i), cx: e.cx, cz: e.cy, y0: 0, sx: e.widthMm, sy, sz: e.depthMm, rotY, color: 0xffffff }));
}

/** Free a model's geometries, materials and textures. */
export function disposeModel(m: FurnitureModel) {
  for (const p of m.parts) {
    p.geometry.dispose();
    const mat = p.material as THREE.MeshStandardMaterial;
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'] as const) mat[k]?.dispose();
    mat.dispose();
  }
}
