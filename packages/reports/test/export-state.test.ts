/** What the plans say about the state of the design they were made from (directive 2026-12-27, phase 18). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateDesign, type Design } from '@contain3r/model/v4';
import { correctAll, exportState, findings, planCost, stateLines, stateSections } from '../src/index.js';

const v = validateDesign(JSON.parse(readFileSync(new URL('./fixtures/reference-pinwheel.json', import.meta.url), 'utf8')));
const d = (v as { design: Design }).design;
const n = (x: Design, id: string) => exportState(x).groups.find((g) => g.id === id)!.items.length;

describe('the state of a design when its plans are made', () => {
  it('is the same list the Checks tab shows, by group', () => {
    const all = findings(d);
    expect(n(d, 'critical')).toBe(all.filter((x) => x.severity === 'critical').length);
    expect(n(d, 'critical')).toBeGreaterThan(0);
    expect(n(d, 'correctable')).toBeGreaterThan(3);
    expect(n(d, 'systems')).toBeGreaterThan(2);
    expect(n(d, 'engineering')).toBeGreaterThan(0);
    expect(n(d, 'costs')).toBe(planCost(d).excluded.length);
  });
  it('the first page says preliminary, and never that a design is approved or complies', () => {
    for (const x of [d, correctAll(d).next]) {
      const text = [...stateLines(exportState(x)).flat(), ...stateSections(exportState(x)).flatMap((s) => s.paragraphs ?? [])].join(' ');
      expect(text).toContain('Preliminary. Not approved');
      expect(text).not.toMatch(/(?<!not |Not |would not mean that the design is safe, )(is approved|compliant|permit.ready|ready to build)/);
    }
    expect(stateLines(exportState(d))[1]![1]).toMatch(/^\d+ points? will not work as drawn/);
    expect(stateLines(exportState(correctAll(d).next))[1]![1]).toMatch(/^nothing found that will not work/);
  }, 60_000);
  it('lists every open point with its name, and every correction that was applied', () => {
    const c = { at: '2026-12-27T10:00:00.000Z', finding: 'Toilet too close', findingId: 'F-ABC123', label: 'Move the toilet', beforeMm: 259, afterMm: 438, requiredMm: 381 };
    const s = stateSections(exportState({ ...d, corrections: [c] }));
    // open points and notes together: none is left out, none is in both
    expect([...s[0]!.table!.rows, ...(s.find((x) => x.heading === 'Notes')?.table!.rows ?? [])].map((r) => r[0]).sort()).toEqual(findings(d).map((x) => x.id).sort());
    expect(s[1]!.table!.rows).toEqual([['2026-12-27', 'F-ABC123', 'Toilet too close', 'Move the toilet', 'Not recorded', '0\'-10 3/16"', '1\'-5 1/4"', null]]);
    // what it added to the estimate: a figure, no change, or not recorded
    const cost = (costCents?: number) => stateSections(exportState({ ...d, corrections: [{ ...c, ...(costCents === undefined ? {} : { costCents }) }] }))[1]!.table!.rows[0]!.at(-1);
    expect([cost(12300), cost(0), cost()]).toEqual([12300, 0, null]);
    expect(stateSections(exportState(d))[1]!.table).toBeUndefined();
  });
});
