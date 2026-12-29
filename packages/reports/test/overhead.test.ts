/** The height left under ducts and beams (directive 2026-12-27, sections 6.3, 26.3 and 26.6), worked out by hand. */
import { describe, expect, it } from 'vitest';
import { presetDesign, sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { EditorStore, setOverhead } from '@contain3r/editor-core';
import { designSnapshot, withElectrical, withHvac } from '@contain3r/engine';
import { conflicts, findings } from '../src/index.js';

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
