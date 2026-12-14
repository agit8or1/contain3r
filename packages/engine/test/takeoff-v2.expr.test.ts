import { describe, expect, it } from 'vitest';
import { ASSEMBLY_LIST, ExprError, evaluateFormula, formulaVariables, parseFormula } from '../src/index.js';

const ev = (s: string, v: Record<string, number> = {}) => evaluateFormula(parseFormula(s), v);

describe('assembly formula language', () => {
  it('arithmetic, precedence, powers and functions', () => {
    expect(ev('1 + 2*3')).toBe(7);
    expect(ev('(1 + 2)*3')).toBe(9);
    expect(ev('-2^2')).toBe(-4);
    expect(ev('2^3^2')).toBe(512);
    expect(ev('10/4')).toBe(2.5);
    expect(ev('ceil(7.5) + floor(7.5) + round(7.5)')).toBe(8 + 7 + 8);
    expect(ev('max(1, x, 3) - min(y, 2)', { x: 5, y: -1 })).toBe(6);
    expect(ev('sqrt(1 + (4/12)^2)')).toBeCloseTo(1.0540925534, 9);
  });
  it('ceil and floor tolerate floating-point noise', () => {
    expect(ev('ceil(x)', { x: 0.1 + 0.2 - 0.3 + 3 })).toBe(3);
    expect(ev('floor(x)', { x: 2.9999999999999996 })).toBe(3);
  });
  it('rejects anything outside the language', () => {
    for (const bad of ['constructor', 'x.y', 'alert(1)', 'x[0]', '1 +', '(1', '1 2', 'a = 1', '`x`', "'s'", 'ceil()', 'sqrt(1, 2)', 'x;y'])
      expect(() => ev(bad, { x: 1, y: 1 }), bad).toThrow(ExprError);
    expect(() => ev('__proto__', {})).toThrow(ExprError);
    expect(() => ev('toString', {})).toThrow(ExprError);
    expect(() => ev('1/0')).toThrow(/division by zero/);
    expect(() => parseFormula('1+'.repeat(300) + '1')).toThrow(/too long/);
    expect(() => parseFormula('('.repeat(60) + '1' + ')'.repeat(60))).toThrow(/nested/);
  });
  it('every assembly line reads only its subject’s facts and its own parameters', () => {
    const FACTS: Record<string, string[]> = {
      container: ['L', 'W', 'H', 'wallGross', 'openingArea', 'removedArea', 'wallNet', 'ceiling', 'floor', 'skinWalls', 'skinRoof'],
      wall: ['L', 'H', 'nOpenings', 'nWide', 'openingWidth', 'openingArea'],
      opening: ['w', 'h', 'exterior', 'casingSides'],
      join: ['Lr', 'La', 'Lb', 'Hc'],
      outdoor: ['A', 'long', 'short'],
      room: ['A', 'P', 'nToilet', 'nShower', 'nBathtub', 'nVanity'],
    };
    for (const a of ASSEMBLY_LIST) {
      const allowed = new Set([...FACTS[a.subject]!, ...Object.keys(a.params)]);
      for (const l of a.lines) {
        expect(!!l.formula !== !!l.gap, `${a.id} ${l.item}: a line has a formula or is a gap`).toBe(true);
        for (const f of [l.formula, l.when]) if (f) for (const v of formulaVariables(parseFormula(f))) expect(allowed.has(v), `${a.id} ${l.item} reads ${v}`).toBe(true);
        if (l.waste) expect(a.params[l.waste], `${a.id} ${l.item} waste param`).toBeDefined();
        if (l.confidence === 'preliminary-engineering') expect(l.engineering, `${a.id} ${l.item}`).toBeDefined();
      }
      for (const [k, p] of Object.entries(a.params)) expect(p.source.length, `${a.id}.${k} needs a source`).toBeGreaterThan(10);
    }
  });
  it('assembly ids are unique and versioned', () => {
    const ids = ASSEMBLY_LIST.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ASSEMBLY_LIST.every((a) => a.version >= 1)).toBe(true);
  });
});
