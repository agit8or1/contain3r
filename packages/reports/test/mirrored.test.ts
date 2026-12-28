/** A home and its mirror image have the same faults and need the same material (directive 2026-12-27, section 17). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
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
