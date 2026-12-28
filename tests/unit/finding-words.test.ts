/** Findings explained for who reads them (directive R1 2026-12-27, phase 35.5). */
import { expect, it } from 'vitest';
import { sampleDesign } from '@contain3r/model/v4';
import { FINDING_CATEGORIES, findings, type FindingCategory } from '@contain3r/reports';
import { wordsFor } from '../../apps/web/src/findingWords';

const len = (mm: number) => `${Math.round(mm)} mm`;
const one = findings({ ...sampleDesign('garden-studio', new Date(0))!, access: { level: 'wheelchair' } }).find((x) => x.measured)!;
it('every kind of finding has words for owners and other words for contractors, without names of rules', () => {
  const seen = new Set<string>();
  for (const category of Object.keys(FINDING_CATEGORIES) as FindingCategory[])
    for (const r of ['owner', 'contractor'] as const) {
      const t = wordsFor({ ...one, category }, r, len);
      expect(t.length, category).toBeGreaterThan(30);
      expect(t).not.toMatch(/undefined|\brule\b|v\d/i);
      expect(seen.has(t), t).toBe(false);
      seen.add(t);
    }
});
it('a designer reads the rule, the numbers and where the limit is from', () => {
  const t = wordsFor(one, 'designer', len);
  expect(t).toContain(one.rule);
  expect(t).toContain(`${len(one.measured!.mm)} measured, ${len(one.measured!.requiredMm)} asked for`);
  expect(t).toContain(one.source.title);
});
