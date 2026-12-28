/**
 * Site and landscaping (realistic-renderer directive §8): the catalog, drawing only (never a
 * quantity), fence and paving parts, procedural models, default finishes and the finish schedule.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OUTDOOR_DEFS, SITE_TYPES, emptyDesign, finishSurfacesOf, isSiteItem, sampleDesign, siteItemHeightMm, type Design, type OutdoorEntity, type OutdoorType } from '@contain3r/model/v4';
import { computeTakeoff, TakeoffV2Engine } from '@contain3r/engine';
import { EditorStore, addEntities, makeOutdoor, setProps } from '@contain3r/editor-core';
import { entityRect } from '@contain3r/geometry';
import {
  DesignScene,
  entityParts,
  FENCE_SPAN_MM,
  SITE_MODEL_TYPES,
  finishSchedule,
  meshKey,
  normaliseModel,
  proceduralSite,
  siteFarParts,
  siteParts,
  surfaceFinish,
  partPlanRect,
} from '../src/index.js';

const site = (type: OutdoorType, extra: Partial<OutdoorEntity> = {}): OutdoorEntity => {
  const d = OUTDOOR_DEFS[type];
  return { id: type, levelId: 'L', kind: 'outdoor', type, cx: 1000, cy: 2000, rot: 0, widthMm: d.widthMm, depthMm: d.depthMm, ...extra };
};

describe('site catalog', () => {
  it('trees, shrubs, hedge, bed, fences, paving and a post light, all drawn only', () => {
    expect([...SITE_TYPES].sort()).toEqual(['driveway', 'fencePicket', 'fencePrivacy', 'gardenBed', 'hedge', 'postLight', 'ramp', 'shrub', 'treeConifer', 'treePalm', 'treeShade', 'walkway']);
    for (const t of SITE_TYPES) {
      expect(OUTDOOR_DEFS[t].kind).toBe('site');
      expect(OUTDOOR_DEFS[t].site).toBeTruthy();
      expect(isSiteItem(site(t))).toBe(true);
    }
    expect(isSiteItem(site('deck' as OutdoorType))).toBe(false);
  });

  it('trees and shrubs grow with their canopy (0.4–3×); the rest keep the catalog height', () => {
    const d = OUTDOOR_DEFS.treeShade;
    expect(siteItemHeightMm(site('treeShade'))).toBeCloseTo(d.heightMm, -1);
    expect(siteItemHeightMm(site('treeShade', { widthMm: d.widthMm * 2, depthMm: d.depthMm * 2 }))).toBeCloseTo(d.heightMm * 2, -1);
    expect(siteItemHeightMm(site('treeShade', { widthMm: 10, depthMm: 10 }))).toBe(Math.round(d.heightMm * 0.4));
    expect(siteItemHeightMm(site('treeShade', { widthMm: 1e6, depthMm: 1e6 }))).toBeCloseTo(d.heightMm * 3, -1);
    expect(siteItemHeightMm(site('fencePrivacy', { widthMm: 30000 }))).toBe(OUTDOOR_DEFS.fencePrivacy.heightMm);
  });

  it('never a quantity: takeoffs are the same with and without landscaping', () => {
    const d = sampleDesign('demonstration-home', new Date(0))!;
    const bare: Design = structuredClone(d);
    for (const [id, e] of Object.entries(bare.entities)) if (isSiteItem(e)) delete bare.entities[id];
    expect(Object.keys(d.entities).length - Object.keys(bare.entities).length).toBeGreaterThan(10);
    const t1 = computeTakeoff(d);
    const t0 = computeTakeoff(bare);
    expect(t1.lines).toEqual(t0.lines);
    expect(t1.lines.some((l) => l.key.startsWith('outdoor.deck'))).toBe(true);
    const q = (x: Design) =>
      new TakeoffV2Engine()
        .update(x)
        .records.map((r) => `${r.id}:${r.required}`)
        .sort();
    expect(q(d)).toEqual(q(bare));
  });

  it('finish surfaces: paving has a floor finish, fences an exterior one, plants none', () => {
    expect(finishSurfacesOf(site('driveway'))).toEqual(['floor']);
    expect(finishSurfacesOf(site('fencePrivacy'))).toEqual(['exterior']);
    expect(finishSurfacesOf(site('treeShade'))).toEqual([]);
    expect(finishSurfacesOf(site('postLight'))).toEqual([]);
  });

  it('a site item changes type only to another site item', () => {
    const d = emptyDesign('site', new Date(0));
    const store = new EditorStore(d);
    const tree = makeOutdoor('treeShade', { levelId: d.levels[0]!.id, cx: 0, cy: 0 });
    const deck = makeOutdoor('deck', { levelId: d.levels[0]!.id, cx: 20000, cy: 0 });
    expect(store.execute(addEntities([tree, deck])).ok).toBe(true);
    expect(store.execute(setProps(tree.id, { type: 'treePalm' })).ok).toBe(true);
    expect(store.execute(setProps(tree.id, { type: 'deck' })).error).toMatch(/site item/);
    expect(store.execute(setProps(deck.id, { type: 'driveway' })).error).toMatch(/site item/);
  });
});

describe('site parts', () => {
  it('a fence has a post at least every 8 ft at any length, inside its footprint, turning with the item', () => {
    for (const len of [1000, FENCE_SPAN_MM, 4877, 12000, 33333]) {
      for (const rot of [0, 90] as const) {
        const e = site('fencePrivacy', { widthMm: len, rot });
        const parts = siteParts(e);
        const r = entityRect({ entities: { [e.id]: e } } as unknown as Design, e)!;
        const posts = parts.filter((p) => p.sy > OUTDOOR_DEFS.fencePrivacy.heightMm);
        expect(posts.length).toBe(Math.max(1, Math.ceil(len / FENCE_SPAN_MM)) + 1);
        const at = posts.map((p) => (rot === 0 ? p.cx : p.cz)).sort((a, b) => a - b);
        for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeLessThanOrEqual(FENCE_SPAN_MM);
        for (const p of parts) {
          const b = partPlanRect(p);
          expect(b.minX).toBeGreaterThanOrEqual(r.minX - 1);
          expect(b.maxX).toBeLessThanOrEqual(r.maxX + 1);
          expect(b.minY).toBeGreaterThanOrEqual(r.minY - 1);
          expect(b.maxY).toBeLessThanOrEqual(r.maxY + 1);
          expect(p.bucket).toBe('fence');
        }
      }
    }
  });

  it('a picket fence keeps its picket spacing when it gets longer', () => {
    const n = (len: number) => siteParts(site('fencePicket', { widthMm: len })).filter((p) => p.sx === 70).length;
    expect(n(4877)).toBeGreaterThan(30);
    expect(n(9754) / n(4877)).toBeCloseTo(2, 0);
  });

  it('paving is a thin slab in the paving bucket; plants and lights are masses in the site bucket', () => {
    const p = siteParts(site('driveway'));
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ bucket: 'paving', sx: OUTDOOR_DEFS.driveway.widthMm, sz: OUTDOOR_DEFS.driveway.depthMm });
    expect(p[0]!.sy).toBeLessThan(100);
    // flush with the ground: its top is the datum, so the walker stays at 0 on a path
    expect(p[0]!.y0 + p[0]!.sy).toBe(0);
    for (const t of ['treeShade', 'treeConifer', 'treePalm', 'shrub', 'hedge', 'gardenBed', 'postLight'] as const) {
      const parts = siteParts(site(t));
      expect(parts.length).toBeGreaterThan(0);
      expect(parts.every((x) => x.bucket === 'site')).toBe(true);
      expect(Math.max(...parts.map((x) => x.y0 + x.sy))).toBeCloseTo(siteItemHeightMm(site(t)), -1);
    }
    expect(siteParts(site('deck' as OutdoorType))).toEqual([]);
  });
});

describe('a ramp of two runs', () => {
  it('climbs from the ground over a lower landing to the floor, and is drawn anew when one of its runs goes', () => {
    const d = emptyDesign();
    const L = d.levels[0]!.id;
    const put = (id: string, type: OutdoorType, cx: number, cy: number, widthMm: number, depthMm: number): OutdoorEntity => ({ id, levelId: L, kind: 'outdoor', type, cx, cy, rot: 0, widthMm, depthMm });
    // both rise down the plan: the lower one first, 3 m, a landing, the upper one, 6 m, the deck at the door
    d.entities = Object.fromEntries([put('low', 'ramp', 0, 1500, 1200, 3000), put('rest', 'deck', 0, 3750, 1500, 1500), put('high', 'ramp', 0, 7500, 1200, 6000), put('door', 'deck', 0, 11250, 1500, 1500)].map((e) => [e.id, e]));
    const top = (x: Design, id: string) => Math.max(...entityParts(x, x.entities[id]!, 2896).map((p) => p.y0 + (p as { sy: number }).sy));
    const h = siteItemHeightMm(d.entities.low as OutdoorEntity);
    expect(top(d, 'low')).toBeCloseTo(h / 3, 5);
    expect(top(d, 'high')).toBeCloseTo(h, 5);
    expect(top(d, 'rest')).toBeCloseTo(top(d, 'door') / 3, 5);
    const alone = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([k]) => k !== 'high')) };
    expect(top(alone, 'low')).toBeCloseTo(h, 5);
    expect(top(alone, 'rest')).toBeCloseTo(top(d, 'door'), 5);
    const s = new DesignScene();
    s.sync(d);
    const box = () => s.entityBoxMm('low')!.max.y;
    const was = box();
    const rest = Object.fromEntries(Object.entries(d.entities).filter(([k]) => k !== 'high'));
    s.sync({ ...d, entities: rest }, new Set(['high']));
    expect(box()).toBeGreaterThan(was * 2.5);
  });
});

describe('site models', () => {
  it('each planted type and the post light builds a small, repeatable model', () => {
    expect([...SITE_MODEL_TYPES].sort()).toEqual(['gardenBed', 'hedge', 'postLight', 'shrub', 'treeConifer', 'treePalm', 'treeShade']);
    for (const t of SITE_MODEL_TYPES) {
      const a = proceduralSite(t)!;
      const m = normaliseModel(a);
      expect(m.parts.length, t).toBeGreaterThan(0);
      expect(m.parts.length, t).toBeLessThanOrEqual(8);
      expect(m.triangles, t).toBeLessThan(12000);
      // built at the catalog size (within the lumps of a canopy)
      const d = OUTDOOR_DEFS[t];
      expect(m.sizeMm[0] / d.widthMm, t).toBeGreaterThan(0.7);
      expect(m.sizeMm[0] / d.widthMm, t).toBeLessThan(1.35);
      expect(m.sizeMm[1] / d.heightMm, t).toBeGreaterThan(0.7);
      expect(m.sizeMm[1] / d.heightMm, t).toBeLessThan(1.35);
      // the same model on every load (seeded jitter)
      const b = normaliseModel(proceduralSite(t)!);
      expect(Array.from(b.parts[0]!.geometry.getAttribute('position').array.slice(0, 60))).toEqual(Array.from(m.parts[0]!.geometry.getAttribute('position').array.slice(0, 60)));
    }
    expect(proceduralSite('fencePrivacy')).toBeNull();
    expect(proceduralSite('driveway')).toBeNull();
    expect(proceduralSite('sofa')).toBeNull();
  });

  it('the scene draws a site model in place of its masses, in the site bucket, and back', () => {
    const d = sampleDesign('demonstration-home', new Date(0))!;
    const s = new DesignScene();
    s.sync(d);
    const keys = () => {
      const out = new Map<string, number>();
      s.root.traverse((o) => {
        const m = o as THREE.InstancedMesh;
        if (m.isInstancedMesh && m.count) out.set(o.userData.key as string, m.count);
      });
      return out;
    };
    const k0 = keys();
    expect(k0.get(meshKey('paving', 'box', 'asphalt'))).toBe(1);
    expect(k0.get(meshKey('paving', 'box', 'paving'))).toBe(1);
    expect(k0.get(meshKey('fence', 'box', 'timber-cladding'))).toBeGreaterThan(10);
    expect(k0.get(meshKey('fence', 'box', 'vinyl-siding'))).toBeGreaterThan(50);
    const trees = Object.values(d.entities).filter((e) => e.kind === 'outdoor' && e.type === 'treeConifer');
    expect(trees).toHaveLength(2);
    const model = normaliseModel(proceduralSite('treeConifer')!);
    s.setFurnitureModel('treeConifer', model);
    const k1 = keys();
    model.parts.forEach((_, i) => expect(k1.get(meshKey('site', `model:treeConifer:${i}`))).toBe(2));
    s.setFurnitureModel('treeConifer', null);
    expect([...keys().keys()].some((k) => k.includes('model:treeConifer'))).toBe(false);
    s.dispose();
  });

  it('default finishes: asphalt driveway, paving-stone walkway, timber and vinyl fences; listed in the finish schedule', () => {
    expect(surfaceFinish(site('driveway'), 'floor')).toEqual({ choice: { id: 'asphalt' }, chosen: false });
    expect(surfaceFinish(site('walkway'), 'floor').choice.id).toBe('paving');
    expect(surfaceFinish(site('fencePicket'), 'exterior').choice.id).toBe('vinyl-siding');
    expect(surfaceFinish(site('fencePrivacy'), 'exterior').choice.id).toBe('timber-cladding');
    const rows = finishSchedule(sampleDesign('demonstration-home', new Date(0))!);
    expect(rows.some((r) => r.finish === 'Asphalt' && !r.chosen && r.items.some((i) => /Driveway/.test(i.name)))).toBe(true);
  });
});

describe('site and the camera', () => {
  it('far fences are one box; framing bounds leave landscaping out', () => {
    const far = siteFarParts(site('fencePicket', { widthMm: 20000 }));
    expect(far).toHaveLength(1);
    expect(far[0]).toMatchObject({ bucket: 'fence', sx: 20000 });
    expect(siteFarParts(site('treeShade'))).toEqual(siteParts(site('treeShade')));
    const d = sampleDesign('demonstration-home', new Date(0))!;
    const s = new DesignScene();
    s.sync(d);
    const all = s.boundsM();
    const building = s.boundsM({ building: true });
    expect(building.max.x - building.min.x).toBeLessThan(all.max.x - all.min.x - 5);
    // the house (containers −6.1…15.5 m in x) is all inside the building bounds
    expect(building.min.x).toBeLessThan(-6);
    expect(building.max.x).toBeGreaterThan(15.4);
    s.dispose();
  });
});
