import { describe, expect, it } from 'vitest';
import { presetDesign, sampleDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { ASSUMED_BUILD, finishedRect, interiorRect } from '@contain3r/geometry';
import { designSnapshot, faceBuilds } from '@contain3r/engine';
import { DesignScene, buildCollisionWorld, entityParts, partPlanRect, partsContext, type Part } from '../src/index.js';
import { changedBuilds } from '../src/builds.js';

const home = wizardDesign({ bedrooms: 2 }, new Date(0));
const bare: Design = { ...home };
delete (bare as { insulation?: unknown }).insulation;
const presets = ['A', 'B'] as const;
const withIt = (d: Design, id: (typeof presets)[number]): Design => ({ ...d, insulation: presetDesign(id) });
const boxes = (d: Design) => Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [e] : []));
const shell = (d: Design, id: string) => entityParts(d, d.entities[id]!, 2896, partsContext(d)) as Part[];

describe('the 3D walls stand where the plans say', () => {
  it.each(presets)('design %s: the lining of every wall is as deep as its build-up', (id) => {
    const d = withIt(home, id);
    const builds = faceBuilds(d);
    for (const c of boxes(d)) {
      const [I, F] = [interiorRect(c), finishedRect(c, builds.get(c.id))];
      const parts = shell(d, c.id);
      const lining = parts.filter((p) => p.bucket === 'lining').map(partPlanRect);
      for (const r of lining) {
        // each piece starts at the steel and ends at the finished face
        const on = [Math.abs(r.minY - I.minY) < 0.01 && Math.abs(r.maxY - F.minY) < 0.01, Math.abs(r.maxY - I.maxY) < 0.01 && Math.abs(r.minY - F.maxY) < 0.01, Math.abs(r.minX - I.minX) < 0.01 && Math.abs(r.maxX - F.minX) < 0.01, Math.abs(r.maxX - I.maxX) < 0.01 && Math.abs(r.minX - F.maxX) < 0.01];
        expect(on.some(Boolean), `${c.id} ${JSON.stringify(r)}`).toBe(true);
      }
      const b = builds.get(c.id)!;
      if (b.minX > 1 || b.maxX > 1 || b.minY > 1 || b.maxY > 1) expect(lining.length).toBeGreaterThan(0);
      const { floor, ceiling } = partsContext(d).floorAt(c.levelId, c.cx, c.cy)!;
      const snap = designSnapshot(d);
      expect(ceiling - floor).toBeGreaterThan(2000);
      expect(snap.rooms.length).toBeGreaterThan(0);
    }
  });
  it('without a design the assumed lining is drawn', () => {
    const c = boxes(bare)[0]!;
    expect(partsContext(bare).buildOf!(c.id)).toEqual(ASSUMED_BUILD);
  });
  it('a change of insulation, an undo and a neighbour that goes redraw what they touch: the same scene as a fresh one', () => {
    const colliders = (d: Design) => {
      const w = buildCollisionWorld(d);
      return JSON.stringify([...w.entityIds()].sort().map((id) => w.colliders(id)));
    };
    const [a, b] = [withIt(home, presets[0]), withIt(home, presets[1])];
    expect(changedBuilds(a, b).length).toBeGreaterThan(0);
    expect(changedBuilds(a, a)).toEqual([]);
    expect(colliders(a)).not.toBe(colliders(b));
    const gone: Design = { ...b, entities: Object.fromEntries(Object.entries(b.entities).filter(([id]) => id !== boxes(b)[0]!.id)) };
    const live = new DesignScene();
    live.sync(bare);
    const print = (s: DesignScene) => {
      const out: string[] = [];
      s.root.updateMatrixWorld(true);
      s.root.traverse((o) => {
        const m = o as unknown as { isInstancedMesh?: boolean; count: number; instanceMatrix: { array: ArrayLike<number> }; name: string };
        if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) out.push(Array.from({ length: 16 }, (_, k) => Math.round(m.instanceMatrix.array[i * 16 + k]! * 1000)).join());
      });
      return out.sort().join('\n');
    };
    // `gone` still has openings of the removed box: only what an edit marks as changed is passed
    for (const [d, dirty] of [[a, []], [b, []], [gone, [boxes(b)[0]!.id]], [bare, [boxes(b)[0]!.id]]] as const) {
      live.sync(d, dirty);
      const fresh = new DesignScene();
      fresh.sync(d);
      expect(print(live)).toBe(print(fresh));
      fresh.dispose();
    }
    live.dispose();
  });
  it('a sample home without insulation is drawn as before', () => {
    const d = sampleDesign('garden-studio')!;
    if (!d.insulation) for (const c of boxes(d)) expect(partsContext(d).buildOf!(c.id)).toBe(ASSUMED_BUILD);
  });
});
