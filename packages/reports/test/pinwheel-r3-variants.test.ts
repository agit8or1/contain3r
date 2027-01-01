/**
 * The versions of the R3 home asked for in the directive of 2027-01-01, section 99, with one scope: the same insulation,
 * weatherproofing, foundation and factory roofs, and the same rules for wiring and air. `UPDATE_PINWHEEL=1` writes
 * docs/PINWHEEL-R3-VARIANTS.md.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, designSnapshot, withElectrical, withHvac } from '@contain3r/engine';
import { factoryRoofing, sampleDesign, type Design } from '@contain3r/model/v4';
import { comparisonSections, rankingSection, type PlanToCompare } from '../src/comparison.js';
import { saving } from '../src/checks/savings.js';
import { findings } from '../src/checks/findings.js';
import { planCost } from '../src/costs.js';

const scope = sampleDesign('pinwheel-eight-b', new Date(0))!;
const same = (d: Design): Design => withHvac(withElectrical({ ...d, roofing: factoryRoofing(), insulation: scope.insulation!, weatherproofing: scope.weatherproofing!, foundation: scope.foundation! }));
const home = (id: string) => same(sampleDesign(id, new Date(0))!);
const cheaper = (d: Design) => { const g = saving(d); for (;;) { const r = g.next(); if (r.done) return r.value; } };

const first = home('pinwheel-eight');
const steel = home('pinwheel-eight-b');
const saved = cheaper(steel)!;
const plan = (name: string, design: Design, compromises: string[]): PlanToCompare => ({ name, design, compromises, findings: findings(design, { takeoff: computeTakeoffV2(design) }) });
const plans: PlanToCompare[] = [
  plan('R3, first drawing', first, []),
  plan('A: corrected original', home('pinwheel-eight-corrected'), ['the guest toilet takes 10 in of the kitchen; the front door moves 12 in']),
  plan('B: less steel removed', steel, ['walls and doorways where the first drawing is open from wing to wing']),
  plan('C: lowest estimate', saved.next, ['as B', ...saved.changes]),
  plan('E: most for living in', home('pinwheel-eight-a'), ['as much steel is cut as in the first drawing']),
];

describe('the versions of the R3 home', () => {
  it('each keeps the eight containers, the courtyard, the rooms and the factory roofs', () => {
    const rooms = (d: Design) => designSnapshot(d).rooms.map((r) => r.use).sort();
    for (const p of plans) {
      const s = designSnapshot(p.design);
      expect(s.containers, p.name).toHaveLength(8);
      expect(s.courtyards, p.name).toHaveLength(1);
      expect(rooms(p.design), p.name).toEqual(rooms(first));
      expect(p.design.roofing, p.name).toEqual(factoryRoofing());
      expect(p.findings!.filter((f) => f.severity === 'critical').map((f) => f.text), p.name).toEqual([]);
    }
  });
  it('A puts right what the review found and cuts no more steel between the containers', () => {
    const faults = ['livable.chairs', 'livable.kitchen-way', 'livable.glare', 'livable.toilet-view', 'livable.seat-rows', 'trades.pocket-door-and-crossing-wall'];
    const has = (p: PlanToCompare, f: string) => p.findings!.some((x) => x.rule === f);
    for (const f of faults) {
      expect(has(plans[0]!, f), f).toBe(true);
      expect(has(plans[1]!, f), f).toBe(false);
    }
    const joins = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'join');
    expect(joins(plans[1]!.design)).toEqual(joins(first));
  });
  it('C has the lowest estimate of them', () => {
    const c = plans.map((p) => planCost(p.design).totalCents);
    expect(Math.min(...c)).toBe(c[3]);
  });
  it('the document is what is measured here', () => {
    const cell = (x: unknown) => String(x ?? '').replaceAll('|', '/');
    const sections = [rankingSection(plans)!, ...comparisonSections(plans)];
    const text = [
      '# Versions of the R3 pinwheel home', '',
      'Written by `packages/reports/test/pinwheel-r3-variants.test.ts` from the drawings. All have the same insulation, weatherproofing, foundation and wiring rules and keep the original factory steel roofs, so that only the layout differs. Costs are published averages for planning, not quotes, and leave out the work named as without a price. No engineer, electrician, plumber or building department has looked at any of them.', '',
      '**Version D, hybrid construction, is not drawn.** Rooms of this program are made of containers; a framed room between or beside them has no walls, roof, insulation or price of its own yet. A figure for it would be made up, so there is none.', '',
      'A, B and E are in the list of samples. C is B with the cheaper parts that the program proposes under “Optimize Design” when cost counts most. Floor plans, 3D, opening schedules and the sheets for each trade come from opening the sample and printing its plans.', '',
      ...sections.flatMap((s) => [
        `## ${s.heading}`, '', ...(s.paragraphs ?? []).flatMap((p) => [p, '']),
        `| ${s.table!.columns.map((c) => c.label).join(' | ')} |`, `|${s.table!.columns.map(() => '---').join('|')}|`,
        ...s.table!.rows.map((r) => `| ${r.map(cell).join(' | ')} |`), '',
      ]),
    ].join('\n');
    const file = new URL('../../../docs/PINWHEEL-R3-VARIANTS.md', import.meta.url);
    if (process.env.UPDATE_PINWHEEL) writeFileSync(file, text);
    expect(readFileSync(file, 'utf8')).toBe(text);
  });
});
