/** A home and its mirror image have the same faults and need the same material (directive 2026-12-27, section 17). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, furnitureFront, openingFrame, sampleDesign, validateDesign, type Design, type HostedOpening } from '@contain3r/model/v4';
import { EditorStore, mirrorEntities, rotateEntities } from '@contain3r/editor-core';
import { computeTakeoffV2 } from '@contain3r/engine';
import { designFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { mirrored } from './random-designs.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const homes: [string, Design][] = [['the owner’s home', r2], ...SAMPLE_DESIGNS.map((x) => [x.id, sampleDesign(x.id)!] as [string, Design])];
const said = (d: Design) => {
  const n: Record<string, number> = {};
  for (const x of findings(d, { takeoff: computeTakeoffV2(d) })) n[`${x.rule} ${x.severity}`] = (n[`${x.rule} ${x.severity}`] ?? 0) + 1;
  return Object.fromEntries(Object.entries(n).sort());
};
const amounts = (d: Design) => Object.fromEntries(computeTakeoffV2(d).items.map((x) => [x.itemKey, Math.round(x.withWaste * 10) / 10]).sort());

describe('a home and its mirror image', () => {
  it.each(homes)('%s: the same findings and the same quantities', (_, d) => {
    const m = mirrored(d);
    expect(validateDesign(JSON.parse(JSON.stringify(m))).ok).toBe(true);
    expect(said(m)).toEqual(said(d));
    expect(amounts(m)).toEqual(amounts(d));
  }, 30_000);
});

describe('the Mirror command', () => {
  const everything = (d: Design) => Object.values(d.entities).filter((e) => e.kind !== 'join' && !(e.kind === 'opening' && e.hostId)).map((e) => e.id);
  /** where everything is and which way it looks, seen in a mirror (`m` −1) or not, from the middle of the first container */
  const places = (d: Design, mx: 1 | -1, my: 1 | -1) => {
    const o = Object.values(d.entities).find((e) => e.kind === 'container') as { cx: number; cy: number };
    const p = (x: number, y: number) => [Math.round((x - o.cx) * mx) + 0, Math.round((y - o.cy) * my) + 0];
    const v = (x: number, y: number) => [Math.round(x * mx) + 0, Math.round(y * my) + 0];
    return Object.fromEntries(Object.values(d.entities).map((e) => {
      if (e.kind === 'wall') return [e.id, [p(e.x1, e.y1), p(e.x2, e.y2)]];
      if (e.kind === 'furniture') { const f = furnitureFront(e.type, e.rot); return [e.id, [p(e.cx, e.cy), v(f.x, f.y)]]; }
      if (e.kind === 'opening' && e.hostId) {
        const f = openingFrame(d, e as HostedOpening)!;
        const s = d.entities[e.hostId]!.kind === 'wall' && e.side === 'S' ? -1 : 1;
        const h = e.door?.hinge === 'end' ? 1 : -1;
        return [e.id, [p(f.cx, f.cy), v(f.nx * s, f.ny * s), e.type === 'door' ? v(f.dx * h, f.dy * h) : 0]];
      }
      return [e.id, 'cx' in e ? p(e.cx, e.cy) : 0];
    }));
  };
  // rooms without a name are numbered in reading order, which a mirror changes
  const names = (d: Design) => designFacts(d).rooms.map((r) => `${r.name.replace(/ \d+/, '')} ${Math.round(r.areaMm2 / 1e4)}`).sort();

  it.each(homes)('%s: mirrored either way it is its mirror image, and mirrored again it is what it was', (_, d) => {
    for (const down of [false, true]) {
      const store = new EditorStore(structuredClone(d));
      expect(store.execute(mirrorEntities(everything(d), down)).ok).toBe(true);
      expect(places(store.doc, 1, 1)).toEqual(places(d, down ? 1 : -1, down ? -1 : 1));
      expect(names(store.doc)).toEqual(names(d));
      if (!down) expect(said(store.doc)).toEqual(said(d));
      expect(amounts(store.doc)).toEqual(amounts(d));
      expect(store.execute(mirrorEntities(everything(d), down)).ok).toBe(true);
      expect(places(store.doc, 1, 1)).toEqual(places(d, 1, 1));
      expect(said(store.doc)).toEqual(said(d));
    }
  }, 60_000);
  it('the side a roof drains to goes round with the home, mirrored and rotated', () => {
    const d = structuredClone(sampleDesign('two-bedroom')!);
    const id = Object.values(d.entities).find((e) => e.kind === 'container')!.id;
    d.roofing = { ...(d.roofing ?? ({ system: 'membrane', config: 'flat', openings: {} } as never)), roofs: { [id]: { low: 'minX' } } } as Design['roofing'];
    const after = (...m: ReturnType<typeof mirrorEntities>[]) => { const s = new EditorStore(structuredClone(d)); for (const x of m) expect(s.execute(x).ok).toBe(true); return s.doc.roofing!.roofs[id]!.low; };
    const all = everything(d);
    expect([after(mirrorEntities(all)), after(mirrorEntities(all, true)), after(rotateEntities(all)), after(rotateEntities(all, true)), after(rotateEntities(all), rotateEntities(all))]).toEqual(['maxX', 'minX', 'minY', 'maxY', 'maxX']);
  });
  it('leaves what is locked, and says so when nothing can be mirrored', () => {
    const d = structuredClone(sampleDesign('two-bedroom')!);
    for (const e of Object.values(d.entities)) e.locked = true;
    expect(new EditorStore(d).execute(mirrorEntities(everything(d))).ok).toBe(false);
  });
});
