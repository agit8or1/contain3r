/**
 * The 3D model of a home as a file for other programs (cost directive, section 74): GLB (glTF 2.0) and OBJ. Metres,
 * y up, x to plan east, z to plan south, as on screen. One object for each part of the design under its storey, named by
 * its id. Shapes and plain colors only: no textures, lights, hidden framing or materials by name.
 */
import * as THREE from 'three';
import type { Design } from '@contain3r/model/v4';
import { DesignScene } from './scene.js';

/** counted up when what is in the files changes */
export const MODEL_EXPORT_VERSION = 1;
export interface ModelSurface { color: readonly [number, number, number]; opacity: number; metal: number; rough: number }
export interface ModelMesh { surface: number; positions: Float32Array; normals: Float32Array; indices: Uint32Array }
export interface ModelObject { id: string; kind: string; type?: string; levelId: string; parts: ModelMesh[] }
export interface ModelData { surfaces: ModelSurface[]; levels: { id: string; name: string }[]; objects: ModelObject[]; triangles: number }

/** What the 3D view draws, gathered by part of the design and by color. */
export function modelData(d: Design, detail: 'full' | 'simple' = 'full'): ModelData {
  const scene = new DesignScene();
  scene.detailMode = detail;
  scene.sync(d);
  scene.root.updateMatrixWorld(true);
  const surfaces: ModelSurface[] = [];
  const known = new Map<string, number>();
  const of = (m: THREE.Material, tint: THREE.Color | null): number => {
    const s = m as THREE.MeshStandardMaterial;
    const c = (s.color ?? new THREE.Color(0xffffff)).clone();
    if (tint) c.multiply(tint);
    const r = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
    const x: ModelSurface = { color: [r(c.r), r(c.g), r(c.b)], opacity: s.transparent ? r(s.opacity) : 1, metal: r(s.metalness ?? 0), rough: r(s.roughness ?? 1) };
    const key = JSON.stringify(x);
    if (!known.has(key)) known.set(key, surfaces.push(x) - 1);
    return known.get(key)!;
  };
  const found = new Map<string, Map<number, { p: number[]; n: number[]; i: number[] }>>();
  let triangles = 0;
  const add = (id: string, surface: number, geo: THREE.BufferGeometry, m: THREE.Matrix4) => {
    const e = d.entities[id];
    const [pos, nor] = [geo.getAttribute('position'), geo.getAttribute('normal')];
    if (!e || !pos) return;
    const own = found.get(id) ?? new Map<number, { p: number[]; n: number[]; i: number[] }>();
    found.set(id, own);
    const to = own.get(surface) ?? { p: [], n: [], i: [] };
    own.set(surface, to);
    const at = new Map<number, number>();
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const v = new THREE.Vector3();
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const flip = m.determinant() < 0;
    const count = geo.index ? geo.index.count : pos.count;
    const point = (k: number) => {
      const hit = at.get(k);
      if (hit !== undefined) return hit;
      const i = to.p.length / 3;
      v.fromBufferAttribute(pos, k).applyMatrix4(m);
      to.p.push(v.x, v.y, v.z);
      if (nor) v.fromBufferAttribute(nor, k).applyMatrix3(nm).normalize();
      if (!nor || !(v.lengthSq() > 0.5)) v.set(0, 1, 0);
      to.n.push(v.x, v.y, v.z);
      at.set(k, i);
      return i;
    };
    for (let k = 0; k + 2 < count; k += 3) {
      const t = [0, 1, 2].map((j) => (geo.index ? geo.index.getX(k + j) : k + j)) as [number, number, number];
      a.fromBufferAttribute(pos, t[0]).applyMatrix4(m); b.fromBufferAttribute(pos, t[1]).applyMatrix4(m); c.fromBufferAttribute(pos, t[2]).applyMatrix4(m);
      // no surface: a program that checks the file would call it a fault
      if (b.sub(a).cross(c.sub(a)).lengthSq() < 1e-16) continue;
      to.i.push(point(t[0]), point(flip ? t[2] : t[1]), point(flip ? t[1] : t[2]));
      triangles++;
    }
  };
  const [im, tint] = [new THREE.Matrix4(), new THREE.Color()];
  scene.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.fixtures) return;
    const mat = Array.isArray(m.material) ? m.material[0]! : m.material;
    const many = o as THREE.InstancedMesh;
    if (many.isInstancedMesh) {
      const owners = m.userData.owners as string[];
      for (let k = 0; k < many.count; k++) {
        many.getMatrixAt(k, im);
        if (many.instanceColor) many.getColorAt(k, tint);
        add(owners[k]!, of(mat, many.instanceColor ? tint : null), m.geometry, im.premultiply(m.matrixWorld));
      }
    } else if (m.userData.entityId) add(m.userData.entityId as string, of(mat, null), m.geometry, m.matrixWorld);
  });
  scene.dispose();
  const objects = [...found].sort(([a], [b]) => a.localeCompare(b)).flatMap(([id, own]): ModelObject[] => {
    const e = d.entities[id]!;
    const parts = [...own].filter(([, q]) => q.i.length).map(([surface, q]) => ({ surface, positions: new Float32Array(q.p), normals: new Float32Array(q.n), indices: new Uint32Array(q.i) }));
    return parts.length ? [{ id, kind: e.kind, ...('type' in e ? { type: e.type } : {}), levelId: e.levelId, parts }] : [];
  });
  return { surfaces, levels: d.levels.map((l) => ({ id: l.id, name: l.name })), objects, triangles };
}

/** glTF 2.0 in one file. */
export function modelGlb(d: Design, maker: string, data: ModelData = modelData(d)): Uint8Array {
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  const views: object[] = [], accessors: object[] = [], meshes: object[] = [];
  const put = (a: Float32Array | Uint32Array, target: number) => { chunks.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); views.push({ buffer: 0, byteOffset: bytes, byteLength: a.byteLength, target }); bytes += a.byteLength; return views.length - 1; };
  const access = (view: number, componentType: number, count: number, type: string, more = {}) => accessors.push({ bufferView: view, componentType, count, type, ...more }) - 1;
  const nodes: Record<string, unknown>[] = data.levels.map((l) => ({ name: l.name, extras: { id: l.id } }));
  const under = new Map<string, number[]>();
  for (const o of data.objects) {
    const primitives = o.parts.map((p) => {
      const [min, max] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
      for (let i = 0; i < p.positions.length; i++) { min[i % 3] = Math.min(min[i % 3]!, p.positions[i]!); max[i % 3] = Math.max(max[i % 3]!, p.positions[i]!); }
      const count = p.positions.length / 3;
      return { attributes: { POSITION: access(put(p.positions, 34962), 5126, count, 'VEC3', { min, max }), NORMAL: access(put(p.normals, 34962), 5126, count, 'VEC3') }, indices: access(put(p.indices, 34963), 5125, p.indices.length, 'SCALAR'), material: p.surface };
    });
    meshes.push({ name: o.id, primitives });
    under.set(o.levelId, [...(under.get(o.levelId) ?? []), nodes.push({ name: o.id, mesh: meshes.length - 1, extras: { id: o.id, kind: o.kind, ...(o.type ? { type: o.type } : {}) } }) - 1]);
  }
  data.levels.forEach((l, i) => { const c = under.get(l.id); if (c) nodes[i]!.children = c; });
  const json = {
    asset: { version: '2.0', generator: `${maker}, model export version ${MODEL_EXPORT_VERSION}`, extras: { design: d.name, designFormat: d.schemaVersion, units: 'metres', notice: 'Planning information only. Not for construction, not engineering.' } },
    scene: 0,
    scenes: [{ name: d.name, nodes: data.levels.map((_, i) => i) }],
    nodes,
    ...(meshes.length ? { meshes, accessors, bufferViews: views, buffers: [{ byteLength: bytes }], materials: data.surfaces.map((s, i) => ({ name: `surface-${i}`, doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [...s.color, s.opacity], metallicFactor: s.metal, roughnessFactor: s.rough }, ...(s.opacity < 1 ? { alphaMode: 'BLEND' } : {}) })) } : {}),
  };
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jl = Math.ceil(text.length / 4) * 4;
  const total = 12 + 8 + jl + (bytes ? 8 + bytes : 0);
  const out = new Uint8Array(total);
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, total, true);
  v.setUint32(12, jl, true); v.setUint32(16, 0x4e4f534a, true);
  out.fill(32, 20, 20 + jl); out.set(text, 20);
  if (bytes) { let at = 20 + jl; v.setUint32(at, bytes, true); v.setUint32(at + 4, 0x004e4942, true); at += 8; for (const c of chunks) { out.set(c, at); at += c.length; } }
  return out;
}

/** Wavefront OBJ with its colors in a second file. */
export function modelObj(d: Design, maker: string, mtlName: string, data: ModelData = modelData(d)): { obj: string; mtl: string } {
  const word = (s: string) => s.replace(/[^\w.-]+/g, '_') || 'part';
  const r = (v: number) => String(Math.round(v * 1e5) / 1e5);
  const out = [`# ${maker.replace(/\s+/g, ' ')}, model export version ${MODEL_EXPORT_VERSION}. Metres, y up. Planning information only.`, `mtllib ${word(mtlName)}`];
  let base = 1;
  for (const o of data.objects) {
    out.push(`o ${word(o.id)}`);
    for (const p of o.parts) {
      for (let i = 0; i < p.positions.length; i += 3) out.push(`v ${r(p.positions[i]!)} ${r(p.positions[i + 1]!)} ${r(p.positions[i + 2]!)}`);
      for (let i = 0; i < p.normals.length; i += 3) out.push(`vn ${r(p.normals[i]!)} ${r(p.normals[i + 1]!)} ${r(p.normals[i + 2]!)}`);
      out.push(`usemtl surface-${p.surface}`);
      for (let i = 0; i < p.indices.length; i += 3) out.push(`f ${[0, 1, 2].map((k) => { const q = p.indices[i + k]! + base; return `${q}//${q}`; }).join(' ')}`);
      base += p.positions.length / 3;
    }
  }
  return { obj: `${out.join('\n')}\n`, mtl: `${data.surfaces.map((s, i) => `newmtl surface-${i}\nKd ${s.color.join(' ')}\nd ${s.opacity}\nillum 2`).join('\n')}\n` };
}
