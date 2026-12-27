/** Furniture models in the instanced scene (realistic-renderer directive §6, §9, §14). */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { emptyDesign, furnitureDims, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { DesignScene, entityParts, furnitureModelParts, normaliseModel, partsContext, type FurnitureModel } from '../src/index.js';

/** A small "sofa": seat and back (two materials on one mesh) plus a separate cushion mesh, in metres. */
function fakeModel(): THREE.Object3D {
  const root = new THREE.Group();
  const seat = new THREE.BoxGeometry(2, 0.4, 0.9);
  const back = new THREE.BoxGeometry(2, 0.5, 0.2).translate(0, 0.45, -0.35);
  const merged = new THREE.BufferGeometry();
  const a = seat.toNonIndexed();
  const b = back.toNonIndexed();
  for (const name of ['position', 'normal', 'uv']) {
    const x = a.getAttribute(name) as THREE.BufferAttribute;
    const y = b.getAttribute(name) as THREE.BufferAttribute;
    const arr = new Float32Array(x.array.length + y.array.length);
    arr.set(x.array as Float32Array);
    arr.set(y.array as Float32Array, x.array.length);
    merged.setAttribute(name, new THREE.BufferAttribute(arr, x.itemSize));
  }
  merged.addGroup(0, a.getAttribute('position').count, 0);
  merged.addGroup(a.getAttribute('position').count, b.getAttribute('position').count, 1);
  const body = new THREE.Mesh(merged, [new THREE.MeshStandardMaterial({ color: 0xff0000 }), new THREE.MeshStandardMaterial({ color: 0x00ff00 })]);
  body.position.set(5, 0.2, 3); // off-centre in its file
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.5), new THREE.MeshStandardMaterial());
  cushion.position.set(5.6, 0.48, 3.1);
  root.add(body, cushion);
  return root;
}

describe('normaliseModel', () => {
  it('bakes every part into the unit box, keeps their layout, and splits material groups', () => {
    const m = normaliseModel(fakeModel());
    expect(m.parts).toHaveLength(3);
    const all = new THREE.Box3();
    for (const p of m.parts) {
      p.geometry.computeBoundingBox();
      all.union(p.geometry.boundingBox!);
    }
    for (const v of [all.min.x, all.min.y, all.min.z]) expect(v).toBeCloseTo(-0.5, 6);
    for (const v of [all.max.x, all.max.y, all.max.z]) expect(v).toBeCloseTo(0.5, 6);
    expect(m.sizeMm[0]).toBeCloseTo(2000, 3);
    expect(m.sizeMm[1]).toBeCloseTo(900, 3); // seat bottom 0 to back top 0.9 m
    expect(m.sizeMm[2]).toBeCloseTo(900, 3);
    // the back stays behind (−z) the seat centre
    const back = m.parts[1]!.geometry.boundingBox!;
    expect(back.max.z).toBeLessThan(0);
    expect(m.triangles).toBe(36);
    // turned 90°: width and depth swap
    expect(normaliseModel(fakeModel(), 90).sizeMm[0]).toBeCloseTo(900, 3);
    expect(() => normaliseModel(new THREE.Group())).toThrow();
  });
});

describe('furnitureModelParts', () => {
  const model: FurnitureModel = { parts: [{ geometry: new THREE.BufferGeometry(), material: new THREE.MeshBasicMaterial() }], sizeMm: [2000, 800, 900], triangles: 0 };
  it('fills the footprint, keeps the model proportions in height, and faces plan −y at rotation 0', () => {
    const e = { type: 'sofa' as const, cx: 1000, cy: 2000, rot: 0 as const };
    const d = furnitureDims(e);
    const [p] = furnitureModelParts(e, model, 150);
    expect([p!.sx, p!.sz]).toEqual([d.lengthMm, d.widthMm]);
    expect(p!.y0).toBe(150);
    expect(p!.sy).toBe(Math.round(800 * ((d.lengthMm / 2000 + d.widthMm / 900) / 2)));
    expect(p!.shape).toBe('model:sofa:0');
    // model front +z → plan −y (scene −z): a half turn
    const front = (rot: 0 | 90 | 180 | 270) => {
      const q = furnitureModelParts({ ...e, rot }, model, 0)[0]!;
      return [Math.round(Math.sin(q.rotY)) + 0, Math.round(Math.cos(q.rotY)) + 0];
    };
    expect(front(0)).toEqual([0, -1]);
    expect(front(180)).toEqual([0, 1]);
    expect(front(90)[0]).not.toBe(0);
    expect(front(270)[0]).toBe(-front(90)[0]!);
  });
  it('long side along the long side: an item longer in y (a desk) turns the model and faces +x at rotation 0', () => {
    const e = { type: 'desk' as const, cx: 0, cy: 0, rot: 0 as const };
    const d = furnitureDims(e);
    expect(d.lengthMm).toBeLessThan(d.widthMm); // the desk's long side is its catalog "length"
    const [p] = furnitureModelParts(e, model, 0);
    expect(p!.sx).toBe(d.widthMm); // the model's width across the desk's long side
    expect(p!.sz).toBe(d.lengthMm);
    expect([Math.round(Math.sin(p!.rotY)) + 0, Math.round(Math.cos(p!.rotY)) + 0]).toEqual([1, 0]);
    // drawn footprint (rotated) still matches the plan footprint
    const w = Math.abs(Math.cos(p!.rotY)) * p!.sx + Math.abs(Math.sin(p!.rotY)) * p!.sz;
    const h = Math.abs(Math.sin(p!.rotY)) * p!.sx + Math.abs(Math.cos(p!.rotY)) * p!.sz;
    expect([Math.round(w), Math.round(h)]).toEqual([d.lengthMm, d.widthMm]);
  });
});

describe('models in the scene', () => {
  const design = (): Design => {
    const d = emptyDesign('m');
    d.levels = [{ id: 'g', name: 'Ground' }] as Design['levels'];
    d.entities.s1 = { id: 's1', levelId: 'g', kind: 'furniture', type: 'sofa', cx: 0, cy: 0, rot: 0 } as FurnitureEntity;
    d.entities.s2 = { id: 's2', levelId: 'g', kind: 'furniture', type: 'sofa', cx: 4000, cy: 0, rot: 90 } as FurnitureEntity;
    d.entities.t1 = { id: 't1', levelId: 'g', kind: 'furniture', type: 'coffeeTable', cx: 0, cy: 2000, rot: 0 } as FurnitureEntity;
    return d;
  };
  const keys = (s: DesignScene) => {
    const out = new Map<string, number>();
    s.root.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (m.isInstancedMesh && m.count) out.set(o.userData.key as string, m.count);
    });
    return out;
  };

  it('a model replaces the boxes of its type only; footprints, picking and shell parts unchanged; Design mode keeps boxes', () => {
    const d = design();
    const s = new DesignScene();
    s.sync(d);
    expect(keys(s).get('furniture')).toBe(3);
    const box0 = s.entityBoxMm('s2')!;
    const model = normaliseModel(fakeModel());
    s.setFurnitureModel('sofa', model);
    const k = keys(s);
    expect(k.get('furniture')).toBe(1); // the coffee table
    expect(k.get('furniture|model:sofa:0')).toBe(2);
    expect(k.get('furniture|model:sofa:2')).toBe(2);
    expect(s.modelTypes).toEqual(['sofa']);
    // same footprint as the box (rot 90 swaps it), height from the model
    const box1 = s.entityBoxMm('s2')!;
    for (const a of ['x', 'z'] as const) {
      expect(box1.min[a]).toBeCloseTo(box0.min[a], 0);
      expect(box1.max[a]).toBeCloseTo(box0.max[a], 0);
    }
    // the model's meshes are picked as their item
    const mesh = s.root.getObjectByName('bucket:furniture|model:sofa:0') as THREE.InstancedMesh;
    expect(mesh.material).toBe(model.parts[0]!.material);
    expect(mesh.castShadow).toBe(true);
    // collision and quantities read the shell parts: identical
    expect(JSON.stringify(entityParts(d, d.entities.s1!, 2896, partsContext(d)))).toBe(JSON.stringify(entityParts(design(), design().entities.s1!, 2896, partsContext(design()))));
    // Design mode: boxes again; Realistic: the model again (the same one, not rebuilt)
    s.setMaterialOptions({ useTextures: false });
    expect(keys(s).get('furniture')).toBe(3);
    s.setMaterialOptions({ useTextures: true });
    expect(keys(s).get('furniture|model:sofa:1')).toBe(2);
    expect(s.root.getObjectByName('bucket:furniture|model:sofa:0')).toBeTruthy();
    // a material swap leaves model materials alone
    expect((s.root.getObjectByName('bucket:furniture|model:sofa:0') as THREE.InstancedMesh).material).toBe(model.parts[0]!.material);
    s.dispose();
  });

  it('replacing or removing a model frees the old one and its meshes', () => {
    const s = new DesignScene();
    s.sync(design());
    const a = normaliseModel(fakeModel());
    let freed = 0;
    for (const p of a.parts) p.geometry.addEventListener('dispose', () => freed++);
    s.setFurnitureModel('sofa', a);
    const b = normaliseModel(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
    s.setFurnitureModel('sofa', b);
    expect(freed).toBe(3);
    expect(keys(s).get('furniture|model:sofa:0')).toBe(2);
    expect(keys(s).has('furniture|model:sofa:1')).toBe(false);
    expect(s.root.getObjectByName('bucket:furniture|model:sofa:1')).toBeUndefined();
    s.setFurnitureModel('sofa', null);
    expect(keys(s).get('furniture')).toBe(3);
    expect(s.modelTypes).toEqual([]);
    // edits after a model is set keep drawing it
    s.setFurnitureModel('coffeeTable', normaliseModel(fakeModel()));
    const d = design();
    (d.entities.t1 as FurnitureEntity).cx = 500;
    s.sync(d, ['t1']);
    expect(keys(s).get('furniture|model:coffeeTable:0')).toBe(1);
    s.dispose();
  });
});

describe('vendored furniture models', () => {
  it('every model in the manifest is present, matches its SHA-256, is CC0 from Poly Haven, and is a valid GLB', async () => {
    const { readFileSync, existsSync } = await import('node:fs');
    const { createHash } = await import('node:crypto');
    const { resolve } = await import('node:path');
    const dir = resolve(__dirname, '../../../apps/web/assets/models');
    const man = JSON.parse(readFileSync(resolve(dir, 'manifest.json'), 'utf8')) as { models: Record<string, { file: string; sha256: string; licence: string; url: string; retrieved: string; triangles: number }> };
    const { FURNITURE_DEFS } = await import('@contain3r/model/v4');
    expect(Object.keys(man.models).length).toBeGreaterThanOrEqual(8);
    for (const [type, m] of Object.entries(man.models)) {
      expect(type in FURNITURE_DEFS, type).toBe(true);
      expect(m.licence).toBe('CC0-1.0');
      expect(m.url).toMatch(/^https:\/\/polyhaven\.com\/a\//);
      expect(m.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const p = resolve(dir, m.file);
      expect(existsSync(p), p).toBe(true);
      const buf = readFileSync(p);
      expect(createHash('sha256').update(buf).digest('hex')).toBe(m.sha256);
      expect(buf.readUInt32LE(0)).toBe(0x46546c67); // 'glTF'
      expect(buf.readUInt32LE(4)).toBe(2);
      expect(buf.readUInt32LE(8)).toBe(buf.length);
      const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
      expect(json.buffers).toHaveLength(1);
      expect(json.buffers[0].uri).toBeUndefined(); // nothing external
      for (const img of json.images ?? []) expect(img.uri).toBeUndefined();
      expect(m.triangles).toBeLessThan(30_000);
    }
  });
});
