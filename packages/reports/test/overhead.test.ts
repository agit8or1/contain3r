/** The height left under ducts and beams (directive 2026-12-27, sections 6.3, 26.3 and 26.6), worked out by hand. */
import { describe, expect, it } from 'vitest';
import { presetDesign, sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { EditorStore, setOverhead } from '@contain3r/editor-core';
import { designSnapshot, plumbingPlan, withElectrical, withHvac } from '@contain3r/engine';
import { conflicts, findings } from '../src/index.js';
import { drawnBefore } from './drawn-before.js';

const home = (): Design => withHvac(withElectrical(sampleDesign('great-room-spa', new Date(0))!));
const with_ = (d: Design, overhead: NonNullable<Design['overhead']>): Design => ({ ...d, overhead });
const low = (d: Design, what: string) => conflicts(d).filter((c) => c.kind === `${what} and ceiling height`);

describe('what hangs under the ceiling', () => {
  it('is not guessed: nothing is said until a height is entered', () => {
    expect(low(home(), 'Duct')).toEqual([]);
    expect(low(home(), 'Beam')).toEqual([]);
  });
  it.each(['Duct', 'Beam'] as const)('%s: named from the millimetre where less than 7 ft is left, and only in rooms it crosses', (what) => {
    const d = home();
    const id = what === 'Duct' ? 'ductMm' : 'beamMm';
    const all = low(with_(d, { [id]: 900 }), what);
    expect(all.length).toBeGreaterThan(0);
    expect(all.length).toBeLessThan(designSnapshot(d).rooms.length + 1);
    // the ceiling of the lowest of them, less 7 ft, is what may hang down
    const H = Math.min(...designSnapshot(d).rooms.map((r) => r.ceilingMm));
    const most = Math.floor(H - 2134);
    expect(low(with_(d, { [id]: most }), what)).toEqual([]);
    expect(low(with_(d, { [id]: most + 2 }), what).length).toBeGreaterThan(0);
    expect(findings(with_(d, { [id]: 900 })).some((x) => x.rule === `trades.${what.toLowerCase()}-and-ceiling-height` && x.severity === 'warning')).toBe(true);
  });
  it('what lies above the finished ceiling does not hang down: a beam behind the build-up, a duct only in a service cavity', () => {
    const d = { ...home(), insulation: presetDesign('B') };
    const text = low(with_(d, { beamMm: 900 }), 'Beam')[0]!.text;
    expect(text).toMatch(/of it above the ceiling/);
    const H = Math.min(...designSnapshot(d).rooms.map((r) => r.ceilingMm));
    // the same beam in front of the finish would be too low
    expect(low(with_(d, { beamMm: Math.max(50, Math.floor(H - 2134) + 10) }), 'Beam')).toEqual([]);
  });
  it('is one undo step, stays in the file, and what is out of range is refused', () => {
    const s = new EditorStore(home());
    expect(s.execute(setOverhead('ductMm', 250)).ok).toBe(true);
    const v = validateDesign(JSON.parse(JSON.stringify(s.doc)));
    expect(v.ok && v.design.overhead).toEqual({ ductMm: 250 });
    expect(s.execute(setOverhead('beamMm', 5000)).ok).toBe(false);
    s.undo();
    expect(s.doc.overhead).toBeUndefined();
    const bad = validateDesign({ ...JSON.parse(JSON.stringify(home())), overhead: { ductMm: -4, x: 1 } });
    expect(bad.ok && bad.design.overhead).toBeUndefined();
  });
});

describe('a drain of the floor above', () => {
  const said = (d: Design) => low(d, 'Drain');
  it('one that runs far leaves too little under it; the text gives the figures of the plan', () => {
    const d = drawnBefore('courtyard-ten');
    const deepest = Math.max(...plumbingPlan(d).runs.filter((r) => r.system === 'drain' && r.levelId !== d.levels[0]!.id).map((r) => Math.max(r.belowMm!.from, r.belowMm!.to)));
    // 114 mm of pipe and 1/4 in for each foot of its way: more than the ceiling can give
    expect(designSnapshot(d).rooms[0]!.ceilingMm - deepest).toBeLessThan(2134);
    const all = said(d);
    expect(all.length).toBeGreaterThan(0);
    for (const c of all) {
      expect(c).toMatchObject({ severity: 'note', levelId: d.levels[0]!.id });
      expect(c.text).toMatch(/is left under a drain of the Upper floor/);
      expect(c.fix).toMatch(/second stack/);
      expect(c.paths!.every((p) => p.levelId === d.levels[1]!.id)).toBe(true);
    }
    expect(findings(d).some((x) => x.rule === 'trades.drain-and-ceiling-height')).toBe(true);
    // a duct is measured from what the owner entered, a drain needs nothing entered
    expect(d.overhead).toBeUndefined();
  });
  it('a short one is not mentioned, and neither is a drain of the ground floor', () => {
    for (const id of ['roof-terrace', 'large-residence', 'three-storey', 'pinwheel-sixteen', 'stacked-duplex', 'two-bedroom', 'courtyard-six']) expect(said(sampleDesign(id, new Date(0))!), id).toEqual([]);
  });
  it('under a lower ceiling the same drain is too low, in the rooms it crosses only', () => {
    const d = sampleDesign('large-residence', new Date(0))!;
    // standard containers in place of high ones: a foot less
    const std: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([k, e]) => [k, e.kind === 'container' && e.levelId === d.levels[0]!.id ? { ...e, spec: e.spec.replace('hc', 'std') as typeof e.spec } : e])) };
    const all = said(std);
    expect(all.length).toBeGreaterThan(0);
    expect(all.length).toBeLessThan(designSnapshot(std).rooms.filter((r) => r.levelId === d.levels[0]!.id).length);
  });
});
