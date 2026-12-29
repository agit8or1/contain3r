/** Can it be built the way it is drawn: by step, from the drawing, without a claim (directive R1 2026-12-27, phase 28). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, SampleBuilder, sampleDesign, starterFoundation, type Design } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { feasibility, type FeasibilityStep } from '../src/index.js';

const NOW = new Date(0);
const at = (d: Design, s: FeasibilityStep) => feasibility(d).find((r) => r.step === s);

describe('building it', () => {
  it('every sample: whole sentences, parts that exist, nothing called safe or approved', () => {
    for (const { id } of SAMPLE_DESIGNS) {
      const d = withHvac(withElectrical(sampleDesign(id, NOW)!));
      const rows = feasibility(d);
      expect(rows.length, id).toBeGreaterThan(7);
      expect(new Set(rows.map((r) => r.step)).size).toBe(rows.length);
      for (const r of rows) {
        expect(r.text, `${id} ${r.step}`).toMatch(/^[A-Z0-9].*\.$/s);
        expect(r.text).not.toMatch(/undefined|NaN|is safe|approved|complies/);
        expect(r.ids.every((q) => d.entities[q]), `${id} ${r.step}`).toBe(true);
      }
    }
  });
  it('three in a row: the middle one is not left for last; two are free to be set in any order', () => {
    const row = (n: number) => {
      const b = new SampleBuilder('Row', ['Ground'], NOW);
      for (let i = 0; i < n; i++) b.box(`c${i}`, 0, '40hc', 0, i * 2438, `Box ${i + 1}`);
      return b.d;
    };
    expect(at(row(3), 'order')!.ids).toEqual(['c1']);
    expect(at(row(3), 'order')!.text).toContain('Box 2');
    expect(at(row(2), 'order')!.state).toBe('clear');
    expect(at(row(3), 'welding')!.text).toContain('2 walls');
    expect(at(row(1), 'welding')!.state).toBe('clear');
    // half of three widths in, from either long side
    expect(at(row(3), 'crane')!.text).toMatch(/Box 2 is 12'-0/);
    // 20 ft from the home to the crane, and half of three widths more
    const near = at({ ...row(3), conditions: { craneFt: { value: 20, source: 'own' } } }, 'crane')!.text;
    expect(near).toMatch(/crane 20'-0" away it is lifted 32'-0/);
    expect(near).not.toContain('farther out still');
  });
  it('a closed courtyard is named, an open one is not', () => {
    expect(at(sampleDesign('courtyard-six', NOW)!, 'yard')!.text).toContain('closed on all sides');
    expect(at(sampleDesign('two-bedroom', NOW)!, 'yard')).toBeUndefined();
  });
  it('a gate narrower than a container, or a wire lower than it, is a problem; more room is still for the hauler', () => {
    const d = sampleDesign('two-bedroom', NOW)!;
    const own = (value: number) => ({ value, source: 'own' as const });
    const r = at({ ...d, conditions: { gateFt: own(7), overheadFt: own(9) } }, 'access')!;
    expect(r.state).toBe('problem');
    expect(r.text).toMatch(/7'-0.*8'-0.*9'-0.*9'-6/s);
    const ok = at({ ...d, conditions: { gateFt: own(12) } }, 'access')!;
    expect(ok.state).toBe('settle');
    expect(ok.text).toContain('need more than that');
  });
  it('a site entry is repeated, and nothing is made up without one', () => {
    const d = sampleDesign('two-bedroom', NOW)!;
    expect(at(d, 'access')!.text).toContain('not entered');
    expect(at({ ...d, conditions: { access: { value: 'Gate 12 ft wide', source: 'own' } } }, 'access')!.text).toContain('Gate 12 ft wide');
    expect(at({ ...d, foundation: { ...starterFoundation(), system: 'slab' } }, 'pipes')!.text).toContain('cast in');
  });
});
