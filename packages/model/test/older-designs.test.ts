/** Designs saved before the 4 ft and 2 ft counters (689221a, 2026-12-29) open as they were. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, parseDesignFile, serializeDesignV4, type FurnitureEntity } from '../src/v4/index.js';

const at = (f: string) => readFileSync(new URL(`../../reports/test/fixtures/${f}.json`, import.meta.url), 'utf8');

describe('designs saved before the shorter counters', () => {
  // the first and the last have the counter of 8 ft
  it.each(['courtyard-r2', 'reference-pinwheel', 'ramp-home'])('%s opens unchanged and is saved unchanged', (name) => {
    const text = at(name);
    expect(text).not.toMatch(/counterMedium|counterSmall/);
    const r = parseDesignFile(text);
    if (!r.ok) throw new Error(JSON.stringify(r.issues));
    expect(r.format).toBe('contain3r-v4');
    expect(r.issues).toEqual([]);
    expect(r.design).toEqual(JSON.parse(text));
    expect(JSON.parse(serializeDesignV4(r.design))).toEqual(JSON.parse(text));
  });
  it('the counter they have is still 8 ft long', () => {
    const r = parseDesignFile(at('courtyard-r2'));
    if (!r.ok) throw new Error('not opened');
    const tops = Object.values(r.design.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.type.startsWith('counter'));
    expect(tops.map((e) => e.type)).toEqual(['counter']);
    expect(FURNITURE_DEFS.counter.widthMm).toBeCloseTo(8 * 304.8, 0);
  });
});
