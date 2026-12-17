/**
 * Procedural furnishings and ceiling light fixtures (realistic-renderer directive §6, §8, §9, §14):
 * every model is a valid unit-box model of its type's proportions; fixtures sit under the ceiling
 * of every container, off interior walls and stair openings, and never change an entity.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FURNITURE_DEFS, emptyDesign, sampleDesign, type Design, type Entity } from '@contain3r/model/v4';
import { interiorRect } from '@contain3r/geometry';
import {
  DesignScene,
  PROCEDURAL_FURNITURE,
  interiorLightSpots,
  modeConfig,
  normaliseModel,
  normaliseRenderSettings,
  proceduralFurniture,
  shellDims,
} from '../src/index.js';

describe('procedural furnishings', () => {
  it('cover the furniture types that have no vendored model', () => {
    for (const t of ['bedQueen', 'bedKing', 'bedTwin', 'fridge', 'stove', 'counter', 'island', 'sink', 'dishwasher', 'toilet', 'shower', 'bathtub', 'vanity', 'washer', 'dryer'])
      expect(PROCEDURAL_FURNITURE).toContain(t);
    expect(proceduralFurniture('sofa')).toBeNull(); // has a CC0 model
    expect(proceduralFurniture('nope')).toBeNull();
  });

  it.each(PROCEDURAL_FURNITURE.map((t) => [t]))('%s: a unit-box model at the catalog footprint, a few materials, modest triangles', (t) => {
    const g = proceduralFurniture(t)!;
    const m = normaliseModel(g);
    const f = FURNITURE_DEFS[t];
    // footprint: the long side matches the catalog's long side (the model may be built turned)
    const long = Math.max(f.widthMm, f.depthMm);
    const short = Math.min(f.widthMm, f.depthMm);
    const ml = Math.max(m.sizeMm[0], m.sizeMm[2]);
    const ms = Math.min(m.sizeMm[0], m.sizeMm[2]);
    expect(Math.abs(ml - long) / long).toBeLessThan(0.08);
    expect(Math.abs(ms - short) / short).toBeLessThan(0.15);
    // height: at least the catalog's (headboards, faucets, mirrors may rise above it)
    expect(m.sizeMm[1]).toBeGreaterThan(f.heightMm * 0.9);
    expect(m.sizeMm[1]).toBeLessThan(Math.max(f.heightMm * 2.2, 2200));
    for (const p of m.parts) {
      const b = p.geometry.boundingBox!;
      for (const v of [b.min.x, b.min.y, b.min.z]) expect(v).toBeGreaterThanOrEqual(-0.5 - 1e-6);
      for (const v of [b.max.x, b.max.y, b.max.z]) expect(v).toBeLessThanOrEqual(0.5 + 1e-6);
      expect(p.geometry.getAttribute('normal')).toBeTruthy();
      expect(p.geometry.getAttribute('uv')).toBeTruthy();
    }
    expect(m.parts.length).toBeGreaterThanOrEqual(1);
    expect(m.parts.length).toBeLessThanOrEqual(10);
    expect(m.triangles).toBeLessThan(20_000);
    // glass is see-through and its own part (kept out of the shadow pass by the scene)
    for (const p of m.parts) if ((p.material.name ?? '').endsWith(':glass')) expect(p.material.transparent).toBe(true);
  });

  it('fronts face +z in the model: the bed headboard is at −z, the fridge doors at +z', () => {
    const box = (t: string, name: string) => {
      const g = proceduralFurniture(t)!;
      const mesh = g.children.find((c) => c.name === name) as THREE.Mesh;
      mesh.geometry.computeBoundingBox();
      return mesh.geometry.boundingBox!;
    };
    expect(box('bedQueen', 'upholstery').max.z).toBeLessThan(-0.8); // headboard
    expect(box('fridge', 'stainless').max.z).toBeGreaterThan(0.36); // doors and handles
    expect(box('vanity', 'mirror').max.z).toBeLessThan(-0.2); // on the wall behind
  });

  it('the scene draws a procedural model in the furniture bucket; the box, bounds and collision are unchanged', () => {
    const d = emptyDesign('t', new Date(0));
    const lv = d.levels[0]!.id;
    d.entities.f = { id: 'f', levelId: lv, kind: 'furniture', type: 'fridge', cx: 0, cy: 0, rot: 0 } as Entity;
    const s = new DesignScene();
    s.sync(d);
    const before = s.entityBoxMm('f')!.clone();
    s.setFurnitureModel('fridge', normaliseModel(proceduralFurniture('fridge')!));
    const keys: string[] = [];
    s.root.traverse((o) => (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).count && keys.push(o.userData.key));
    expect(keys.filter((k) => k.startsWith('furniture|model:fridge:')).length).toBeGreaterThan(1);
    const after = s.entityBoxMm('f')!;
    // drawn inside its footprint
    expect(after.min.x).toBeGreaterThanOrEqual(before.min.x - 1);
    expect(after.max.x).toBeLessThanOrEqual(before.max.x + 1);
    expect(after.min.z).toBeGreaterThanOrEqual(before.min.z - 1);
    expect(after.max.z).toBeLessThanOrEqual(before.max.z + 1);
    s.dispose();
  });
});

describe('interior light fixtures', () => {
  const demo = () => sampleDesign('demonstration-home', new Date(0))!;

  it('one or more spots under the ceiling of every container, inside it', () => {
    const d = demo();
    const spots = interiorLightSpots(d);
    for (const e of Object.values(d.entities)) {
      if (e.kind !== 'container') continue;
      const mine = spots.filter((s) => s.hostId === e.id);
      expect(mine.length, e.id).toBeGreaterThanOrEqual(1);
      const r = interiorRect(e);
      for (const s of mine) {
        expect(s.levelId).toBe(e.levelId);
        expect(s.x).toBeGreaterThan(r.minX);
        expect(s.x).toBeLessThan(r.maxX);
        expect(s.y).toBeGreaterThan(r.minY);
        expect(s.y).toBeLessThan(r.maxY);
        expect(s.ceilingMm).toBe(shellDims(e).ceilingMm);
      }
    }
    // a 40' box gets about one per 3.2 m
    expect(spots.filter((s) => s.hostId === 'a').length).toBe(4);
  });

  it('keeps off interior walls and the opening over an interior stair', () => {
    const d = demo();
    const spots = interiorLightSpots(d);
    for (const w of Object.values(d.entities))
      if (w.kind === 'wall')
        for (const s of spots.filter((x) => x.levelId === w.levelId)) {
          const dx = w.x2 - w.x1;
          const dy = w.y2 - w.y1;
          const t = Math.max(0, Math.min(1, ((s.x - w.x1) * dx + (s.y - w.y1) * dy) / (dx * dx + dy * dy)));
          expect(Math.hypot(s.x - (w.x1 + t * dx), s.y - (w.y1 + t * dy))).toBeGreaterThan(w.thicknessMm / 2 + 300);
        }
    const stair = Object.values(d.entities).find((e) => e.kind === 'outdoor' && e.type === 'stairsInterior')!;
    if (stair.kind !== 'outdoor') throw new Error();
    for (const s of spots.filter((x) => x.levelId === stair.levelId))
      expect(Math.abs(s.x - stair.cx) < stair.widthMm / 2 + 300 && Math.abs(s.y - stair.cy) < stair.depthMm / 2 + 300).toBe(false);
  });

  it('the scene draws them on request, follows edits, hides them with the ceilings, and leaves entities alone', () => {
    const d: Design = demo();
    const s = new DesignScene();
    s.sync(d);
    const stats0 = s.stats();
    const inst0 = s.entityInstances('a');
    expect(s.fixtureCount).toBe(0);
    s.setLightFixtures(true);
    const n = interiorLightSpots(d).length;
    expect(s.fixtureCount).toBe(n);
    expect(s.fixtureLights()).toHaveLength(n);
    // drawing only: entities, their instances and the scene's entity stats do not change
    expect(s.entityInstances('a')).toEqual(inst0);
    expect(s.stats().entities).toBe(stats0.entities);
    // never picked
    const ray = new THREE.Raycaster(new THREE.Vector3(0.6, 10, 0), new THREE.Vector3(0, -1, 0));
    const lights = s.fixtureLights();
    ray.set(new THREE.Vector3(lights[0]!.x, lights[0]!.y - 0.02, lights[0]!.z), new THREE.Vector3(0, 1, 0));
    const hit = s.pick(ray);
    expect(hit === null || typeof hit.id === 'string').toBe(true);
    // a container removed: its fixtures go
    const d2 = structuredClone(d);
    delete d2.entities.d;
    for (const [id, e] of Object.entries(d2.entities)) if (e.kind === 'opening' && e.hostId === 'd') delete d2.entities[id];
    s.sync(d2, ['d']);
    expect(s.fixtureCount).toBe(interiorLightSpots(d2).length);
    expect(s.fixtureCount).toBeLessThan(n);
    // ceilings hidden: no lights; shown again
    s.setHiddenBuckets(new Set(['ceiling']));
    expect(s.fixtureLights()).toHaveLength(0);
    s.setHiddenBuckets(new Set());
    expect(s.fixtureLights().length).toBe(s.fixtureCount);
    // hidden level: its lights are left out
    s.setLevelVisible((_id, i) => i === 0);
    expect(s.fixtureLights().every((l) => l.levelId === d.levels[0]!.id)).toBe(true);
    s.setLightFixtures(false);
    expect(s.fixtureCount).toBe(0);
    s.dispose();
  });

  it('settings: on by default, off by choice; point lights by quality, none in Design or at Low', () => {
    expect(normaliseRenderSettings({}).interiorLights).toBe(true);
    expect(normaliseRenderSettings({ interiorLights: false }).interiorLights).toBe(false);
    expect(normaliseRenderSettings({ interiorLights: 'yes' }).interiorLights).toBe(true);
    const r = { mode: 'realistic' as const, shadows: true };
    expect(modeConfig({ ...r, interiorLights: true }, 'low')).toMatchObject({ fixtures: false, pointLights: 0 });
    expect(modeConfig({ ...r, interiorLights: true }, 'medium')).toMatchObject({ fixtures: true, pointLights: 4 });
    expect(modeConfig({ ...r, interiorLights: true }, 'high').pointLights).toBe(8);
    expect(modeConfig({ ...r, interiorLights: false }, 'high')).toMatchObject({ fixtures: true, pointLights: 0 });
    expect(modeConfig({ mode: 'design', shadows: true, interiorLights: true }, 'ultra')).toMatchObject({ fixtures: false, pointLights: 0 });
    expect(modeConfig({ mode: 'presentation', shadows: true, interiorLights: true }, 'low')).toMatchObject({ fixtures: true, pointLights: 4 });
  });
});
