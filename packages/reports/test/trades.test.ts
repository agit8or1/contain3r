/** Conflicts between trades: what is drawn for them, and another place for what causes them (directive R1 2026-12-27, phase 26). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, SampleBuilder, sampleDesign, validateDesign, type Design, type DeviceEntity, type JoinEntity } from '@contain3r/model/v4';
import { EditorStore, mirrorEntities, rotateEntities, setProps } from '@contain3r/editor-core';
import { hvacPlan, withElectrical, withHvac } from '@contain3r/engine';
import { containerRect } from '@contain3r/geometry';
import { conflicts, corrections, findingOverlay, findings } from '../src/index.js';
import { drawnBefore } from './drawn-before.js';

const NOW = new Date(0);
const full = (id: string) => withHvac(withElectrical(id === 'great-room-spa' ? drawnBefore(id) : sampleDesign(id, NOW)!));

describe('ducts', () => {
  const d = full('great-room-spa');
  const list = findings(d);
  const x = list.find((q) => q.rule === 'trades.duct-and-beam-line')!;
  it('one that crosses the line of a beam is drawn itself, not only the fan it belongs to', () => {
    expect(x.paths!.length).toBeGreaterThan(0);
    const o = findingOverlay(d, x);
    const runs = o.parts.filter((p) => p.id.startsWith('run-'));
    expect(runs).toHaveLength(x.paths!.length);
    for (const r of runs) for (const b of r.boxes) expect(Math.min(b.hx, b.hy)).toBeGreaterThan(0);
  });
  it('another place in the same room is offered, from where its duct no longer crosses it', () => {
    const r = corrections(d, x, {}, list);
    expect(r.proposals.length).toBeGreaterThan(0);
    for (const p of r.proposals) expect(conflicts(p.next).some((c) => c.kind === 'Duct and beam line' && c.ids[0] === x.ids[0]), p.label).toBe(false);
  });
});
describe('the wall a duct leaves through', () => {
  const d = full('great-room-spa');
  const hood = Object.values(d.entities).find((e): e is DeviceEntity => e.kind === 'device' && e.type === 'rangeHood')!;
  const side = (q: Design) => { const h = hvacPlan(q); return h.ends.find((e) => e.mark === h.units.find((u) => u.id === hood.id)!.mark)!.side; };
  const set = (outRot: number): Design => { const s = new EditorStore(d); s.execute(setProps(hood.id, { outRot })); return s.doc; };
  it('is the nearest, or the one chosen, and survives saving', () => {
    for (const [rot, name] of [[0, 'North'], [90, 'East'], [180, 'South'], [270, 'West']] as const) {
      const v = validateDesign(JSON.parse(JSON.stringify(set(rot))));
      expect(v.ok && side(v.design), name).toBe(name);
    }
    const s = new EditorStore(set(90));
    s.execute(setProps(hood.id, { outRot: '' }));
    expect(side(s.doc)).toBe(side(d));
  });
  it('turns and mirrors with the home', () => {
    const boxes = Object.values(d.entities).filter((e) => e.kind === 'container').map((e) => e.id);
    const s = new EditorStore(set(90));
    s.execute(mirrorEntities(boxes));
    expect(side(s.doc)).toBe('West');
    s.execute(rotateEntities(boxes));
    expect(side(s.doc)).toBe('North');
  });
});
describe('a lamp on the line of a beam', () => {
  it('is said, and moved to its side', () => {
    const base = full('two-bedroom');
    const join = Object.values(base.entities).find((e): e is JoinEntity => e.kind === 'join')!;
    const [a, b] = [join.a, join.b].map((id) => containerRect(base.entities[id] as never));
    const y = a!.maxY < b!.maxY ? a!.maxY : b!.maxY;
    const lamp = Object.values(base.entities).find((e): e is DeviceEntity => e.kind === 'device' && e.type.startsWith('light') && e.levelId === base.levels[0]!.id)!;
    const tried = [0.3, 0.4, 0.5, 0.6, 0.7].map((t): Design => ({ ...base, entities: { ...base.entities, [lamp.id]: { ...lamp, cx: Math.round(a!.minX + (a!.maxX - a!.minX) * t), cy: Math.round(y) } } })).find((d) => conflicts(d).some((c) => c.kind === 'Ceiling fixture and beam line'))!;
    const list = findings(tried);
    const x = list.find((q) => q.rule === 'trades.ceiling-fixture-and-beam-line')!;
    const r = corrections(tried, x, {}, list);
    expect(r.proposals.length).toBeGreaterThan(0);
    for (const p of r.proposals) expect(findings(p.next).some((q) => q.id === x.id)).toBe(false);
  });
});
describe('where air and water leave', () => {
  it('is never through a corner post, in any sample', () => {
    for (const { id } of SAMPLE_DESIGNS) {
      const d = full(id);
      expect(conflicts(d).filter((c) => c.kind === 'Air conditioning and corner post').map((c) => c.text), id).toEqual([]);
      for (const e of hvacPlan(d).ends)
        for (const c of Object.values(d.entities)) {
          if (c.kind !== 'container' || c.levelId !== e.levelId) continue;
          const r = containerRect(c);
          const [x, y] = [Math.min(Math.abs(e.at.x - r.minX), Math.abs(e.at.x - r.maxX)), Math.min(Math.abs(e.at.y - r.minY), Math.abs(e.at.y - r.maxY))];
          expect(Math.max(x, y), `${id} ${e.mark}`).toBeGreaterThan(178);
        }
    }
  });
});

describe('the vents of drains', () => {
  const home = (more: (b: SampleBuilder) => void) => {
    const b = new SampleBuilder('Two', ['Ground', 'Upper'], NOW);
    for (const l of [0, 1] as const) { b.box(`a${l}`, l, '40hc', 0, 0); b.box(`b${l}`, l, '40hc', 0, 2438); }
    b.furn('a0', 'bedQueen', 90, 1000, 200);
    more(b);
    return b.d;
  };
  const kinds = (d: Design) => conflicts(d).filter((c) => c.kind.startsWith('Drain vent'));
  const sinkAt = (d: Design, cy: number) => {
    const id = 'sink-1';
    d.entities[id] = { id, levelId: d.levels[0]!.id, kind: 'furniture', type: 'sink', cx: 0, cy, rot: 0 };
    return d;
  };
  it('a sink near an outside wall has a wall above; one in the middle of an open floor has none', () => {
    const open = (d: Design) => {
      const up = Object.values(d.entities).filter((e) => e.kind === 'container' && e.levelId === d.levels[1]!.id).map((e) => e.id);
      expect(up).toHaveLength(2);
      return d;
    };
    expect(kinds(sinkAt(open(home(() => {})), -900))).toEqual([]);
    const mid = kinds(sinkAt(home(() => {}), 0));
    expect(mid.map((c) => c.kind)).toEqual(['Drain vent and room above']);
    expect(mid[0]!.text).toContain('no wall near');
  });
  it('under a deck on the roof the vent cannot end; a refrigerator has no drain', () => {
    const x = kinds(drawnBefore('entertainer-two-storey'));
    expect(x.map((c) => c.kind)).toEqual(['Drain vent and deck above']);
    expect(x[0]!.text).toContain('sink');
    expect(x[0]!.text).not.toContain('fridge');
  });
});

describe('pipes at the opening over a stair', () => {
  it('the bathroom upstairs is offered along its opposite wall, where the pipes go down beside the hole', () => {
    const d = drawnBefore('entertainer-two-storey');
    d.entities.st = { id: 'st', levelId: d.levels[0]!.id, kind: 'outdoor', type: 'stairsInterior', cx: 5028, cy: 6822, rot: 0, widthMm: 914, depthMm: 1800 };
    const list = findings(d);
    const x = list.find((q) => q.rule === 'trades.pipes-and-stair-opening' && q.ids[0] === 'st')!;
    const r = corrections(d, x, {}, list);
    expect(r.proposals.map((p) => p.label)).toContain('Put the fixtures of Bathroom 2 (Upper) along the opposite wall');
    for (const p of r.proposals) {
      expect(p.asks).toBe(true);
      expect(conflicts(p.next).some((c) => c.kind === 'Pipes and stair opening' && c.ids[0] === 'st')).toBe(false);
      expect(validateDesign(JSON.parse(JSON.stringify(p.next))).ok).toBe(true);
    }
  });
});
