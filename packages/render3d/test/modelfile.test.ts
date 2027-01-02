/** The model as GLB and OBJ for other programs (cost directive, section 74), read again with readers of three.js. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { emptyDesign, sampleDesign } from '@contain3r/model/v4';
import { designExtents } from '../../render2d/src/index.js';
import { modelData, modelGlb, modelObj } from '../src/index.js';

const read = (b: Uint8Array) => new Promise<THREE.Group>((ok, no) => new GLTFLoader().parse(b.slice().buffer, '', (g) => ok(g.scene), no));
describe('the model as a file', () => {
  const d = sampleDesign('townhouse', new Date(0))!;
  const data = modelData(d);
  it('GLB: in metres, as large as the plan, every part under its storey by its id', async () => {
    const g = await read(modelGlb(d, 'test', data));
    const names = new Set<string>();
    g.traverse((o) => { if (o.userData.kind) names.add(o.userData.id as string); });
    const shown = Object.values(d.entities).filter((e) => e.kind !== 'join').map((e) => e.id);
    expect([...names].sort()).toEqual(shown.sort());
    expect(g.children.map((c) => c.userData.id as string)).toEqual(d.levels.map((l) => l.id));
    const c = Object.values(d.entities).find((e) => e.kind === 'container')!;
    const at = new THREE.Box3();
    g.traverse((o) => { if (o.userData.id === c.id && o.userData.kind) at.setFromObject(o); });
    expect(Math.max(at.max.x - at.min.x, at.max.z - at.min.z)).toBeCloseTo(12.192, 1);
    const all = new THREE.Box3().setFromObject(g);
    const plan = designExtents(d)!;
    expect(Math.abs(all.max.x - all.min.x - (plan.maxX - plan.minX) / 1000)).toBeLessThan(1.5);
  });
  it('faces look the way their normals do, and no number is missing', () => {
    let turned = 0, n = 0;
    const v = (a: Float32Array, i: number) => new THREE.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
    for (const o of data.objects) for (const p of o.parts) {
      expect(p.positions.every(Number.isFinite) && p.normals.every(Number.isFinite), o.id).toBe(true);
      for (let i = 0; i < p.indices.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => p.indices[i + k]!) as [number, number, number];
        const f = v(p.positions, b).sub(v(p.positions, a)).cross(v(p.positions, c).sub(v(p.positions, a)));
        n++;
        if (f.dot(v(p.normals, a)) < 0) turned++;
      }
    }
    expect(n).toBe(data.triangles);
    expect(turned / n).toBeLessThan(0.01);
  });
  it('OBJ: the same triangles, by name', () => {
    const f = modelObj(d, 'test', 'model.mtl', data);
    const g = new OBJLoader().parse(f.obj);
    expect(g.children).toHaveLength(data.objects.length);
    expect(f.obj.match(/^f /gm)).toHaveLength(data.triangles);
    expect(f.mtl.match(/^newmtl /gm)).toHaveLength(data.surfaces.length);
  });
  it('the same design makes the same file; an empty one makes a file that can be read', async () => {
    expect(Buffer.from(modelGlb(d, 'test')).equals(Buffer.from(modelGlb(d, 'test', data)))).toBe(true);
    expect((await read(modelGlb(emptyDesign('x', new Date(0)), 'test'))).children.length).toBeGreaterThan(0);
  });
});
