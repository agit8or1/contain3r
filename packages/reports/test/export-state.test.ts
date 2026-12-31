/** What the plans say about the state of the design they were made from (directive 2026-12-27, phase 18). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { setEnergy, startInsulation } from '@contain3r/editor-core';
import { computeTakeoffV2 } from '@contain3r/engine';
import { answerEffect, correctAll, corrections, finishHome, exportState, findings, planCost, stateLines, stateSections, stateSummary } from '../src/index.js';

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
    expect([...s[0]!.table!.rows, ...s.filter((x) => x.heading === 'Not confirmed' || x.heading === 'Advice').flatMap((x) => x.table!.rows)].map((r) => r[0]).sort()).toEqual(findings(d).map((x) => x.id).sort());
    expect(s[1]!.table!.rows).toEqual([['2026-12-27', 'F-ABC123', 'Toilet too close', 'Move the toilet', 'Not recorded', '0\'-10 3/16"', '1\'-5 1/4"', null]]);
    // what it added to the estimate: a figure, no change, or not recorded
    const cost = (costCents?: number) => stateSections(exportState({ ...d, corrections: [{ ...c, ...(costCents === undefined ? {} : { costCents }) }] }))[1]!.table!.rows[0]!.at(-1);
    expect([cost(12300), cost(0), cost()]).toEqual([12300, 0, null]);
    expect(stateSections(exportState(d))[1]!.table).toBeUndefined();
  });
});

describe('what is still open in a finished home', () => {
  const home = finishHome(wizardDesign({}, new Date(0)), { electrical: true, hvac: true }).design;
  const o = (x: Design) => ({ takeoff: computeTakeoffV2(x) });
  const answered = (m: { recipe(d: never): void }) => {
    const x = structuredClone(home);
    m.recipe(x as never);
    return x;
  };
  const group = (x: Design, id: string) => exportState(x, o(x)).groups.find((g) => g.id === id)!;
  it('what could not be confirmed is not called advice, and nothing is called settled', () => {
    const home = finishHome(sampleDesign('pinwheel-eight')!, { electrical: true, hvac: true, space: false }).design;
    const x = exportState(home, { takeoff: computeTakeoffV2(home) });
    const of = (h: string) => stateSections(x).find((s) => s.heading === h)!;
    expect(of('Not confirmed').table!.rows.some((r) => /outlet and switch boxes|lining is fastened/.test(String(r[2])))).toBe(true);
    expect(of('Advice').table!.rows.some((r) => /dining chairs/.test(String(r[2])))).toBe(true);
    expect(of('Advice').table!.rows.some((r) => /^Not confirmed/.test(String(r[2])))).toBe(false);
    expect(JSON.stringify(stateSections(x))).not.toMatch(/nothing has to be decided/i);
    expect(stateSummary(x).find(([k]) => k === 'Not confirmed')![1]).toMatch(/^\d+\. /);
  });
  it('never says that the program can correct what only the owner can choose', () => {
    expect(group(home, 'systems').of.map((x) => x.rule)).toEqual(['electrical.no-circuit']);
    expect(group(home, 'correctable').items).toEqual([]);
    // and whatever it does say that of, the corrections do not send back to the owner
    for (const x of [d, home]) for (const f of group(x, 'correctable').of) expect(f.correction, f.rule).not.toBe('information');
  });
  it('every entry of the checks carries the finding it comes from', () => {
    for (const g of exportState(home, o(home)).groups) if (g.id !== 'costs') expect(g.of.map((x) => x.text), g.id).toEqual(g.items);
  });
  it('gas chosen after a circuit was drawn: laid out again by the correction', () => {
    const drawn = finishHome(wizardDesign({}, new Date(0)), { electrical: true, hvac: true }).design;
    const gas = { ...drawn, energy: { range: 'gas' } } as Design;
    const f = findings(gas).find((x) => x.rule === 'electrical.energy')!;
    expect(f.correction).toBe('auto');
    const p = corrections(gas, f, {}).proposals[0]!;
    expect(findings(p.next).some((x) => x.rule === 'electrical.energy')).toBe(false);
  });
  it('says what a choice settles and brings, and leaves the design alone', () => {
    const was = JSON.stringify(home);
    const effect = (m: { recipe(d: never): void }) => { const x = answered(m); return answerEffect(home, x, { now: o(home), then: o(x) }); };
    const gas = effect(setEnergy('water', 'gas'));
    expect(gas.settles).toBeGreaterThan(0);
    expect(gas.brings.critical).toEqual([]);
    expect(gas.brings.professional.join()).toMatch(/gas/i);
    // insulation inside takes room: what no longer fits is said before it is chosen
    expect(effect(startInsulation('A')).brings.critical).toEqual([]);
    expect(effect(startInsulation('B')).brings.critical.length).toBeGreaterThan(0);
    expect(JSON.stringify(home)).toBe(was);
  }, 60_000);
});
