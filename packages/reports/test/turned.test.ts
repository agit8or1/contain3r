/** The way a home faces on the plan changes nothing that is said about it (directive section 17). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { findings } from '../src/checks/findings.js';
import { EditorStore, rotateEntities } from '@contain3r/editor-core';
import { turned } from './turned.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const homes: [string, Design][] = [['the owner’s home', r2], ...SAMPLE_DESIGNS.map((x) => [x.id, sampleDesign(x.id)!] as [string, Design])];
const said = (d: Design) => {
  const n: Record<string, number> = {};
  for (const x of findings(d, { takeoff: computeTakeoffV2(d) })) n[`${x.rule} ${x.severity}`] = (n[`${x.rule} ${x.severity}`] ?? 0) + 1;
  return Object.fromEntries(Object.entries(n).sort());
};
const amounts = (d: Design) => Object.fromEntries(computeTakeoffV2(d).items.map((x) => [x.itemKey, Math.round(x.withWaste * 10) / 10]).sort());

describe('a home turned a quarter', () => {
  it.each(homes)('%s: the same findings and the same quantities', (_, d) => {
    const t = turned(d);
    expect(validateDesign(JSON.parse(JSON.stringify(t))).ok).toBe(true);
    expect(said(t)).toEqual(said(d));
    expect(amounts(t)).toEqual(amounts(d));
  }, 30_000);
});

describe('the Rotate command', () => {
  const SHAPES = ['cabin-loft', 'three-storey', 'cantilever', 'pinwheel-sixteen', 'courtyard-ten', 'townhouse'];
  it.each(SHAPES)('%s: the whole home turned either way keeps its stairs and its wall openings', (id) => {
    const d = sampleDesign(id)!;
    const store = new EditorStore(structuredClone(d));
    const all = Object.values(d.entities).filter((e) => e.kind !== 'join' && !(e.kind === 'opening' && e.hostId)).map((e) => e.id);
    expect(store.execute(rotateEntities(all)).ok).toBe(true);
    const want = turned(d);
    const first = Object.values(d.entities).find((e) => e.kind === 'container')!.id;
    const at = (x: Design) => x.entities[first] as { cx: number; cy: number };
    const [dx, dy] = [at(store.doc).cx - at(want).cx, at(store.doc).cy - at(want).cy];
    for (const e of Object.values(store.doc.entities)) {
      const w = want.entities[e.id]!;
      if (e.kind === 'join') expect(e.removal?.offsetMm ?? null).toBe(w.kind === 'join' ? (w.removal?.offsetMm ?? null) : null);
      else if (e.kind === 'wall' && w.kind === 'wall') expect([e.x1 - dx, e.y1 - dy, e.x2 - dx, e.y2 - dy]).toEqual([w.x1, w.y1, w.x2, w.y2]);
      else if ('rot' in e && 'rot' in w && 'cx' in e && 'cx' in w) expect([e.id, e.cx - dx, e.cy - dy, e.rot]).toEqual([w.id, w.cx, w.cy, w.rot]);
    }
    expect(store.execute(rotateEntities(all, true)).ok).toBe(true);
    expect(store.doc.entities).toEqual(d.entities);
  });
  it('a partial wall removal stays where it is in the wall, whichever way the wall runs', () => {
    let seen = 0;
    for (const id of SHAPES) {
      const d = structuredClone(sampleDesign(id)!);
      for (const j of Object.values(d.entities)) if (j.kind === 'join') j.removal = { offsetMm: 400, widthMm: 1200, sillMm: 0, headMm: 2100 };
      const store = new EditorStore(d);
      const before = said(d);
      const all = Object.values(d.entities).filter((e) => e.kind !== 'join' && !(e.kind === 'opening' && e.hostId)).map((e) => e.id);
      expect(store.execute(rotateEntities(all)).ok).toBe(true);
      for (const j of Object.values(store.doc.entities)) if (j.kind === 'join' && j.removal!.offsetMm !== 400) seen++;
      const after = said(store.doc);
      for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) if (/^(access|openings|layout)/.test(k)) expect([id, k, after[k]]).toEqual([id, k, before[k]]);
    }
    expect(seen).toBeGreaterThan(0);
  }, 40_000);
});
