/** The eighteen roof configurations of the directive of 2027-01-01, section 98, each held to the same rules. */
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, drainageArrows, roofJoints, roofingSurvey, roofingWarnings } from '@contain3r/engine';
import { emptyDesign, factoryRoofing, keepsRoof, sampleDesign, starterRoofing, starterWeatherproofing, validateDesign, type Design, type FactoryRoofSurvey, type RoofingDesign } from '@contain3r/model/v4';
import { buildPlans, findings } from '../src/index.js';
import { planCost, roofQuantities } from '../src/costs.js';
import { envelopeRemarks } from '../src/checks/surroundings.js';

const row = (n: number): Design => {
  const d = emptyDesign();
  const levelId = d.levels[0]!.id;
  for (let i = 0; i < n; i++) d.entities[`c${i}`] = { id: `c${i}`, kind: 'container', levelId, spec: '40hc', cx: 0, cy: i * 2438, rot: 0, label: `C${i + 1}` };
  return d;
};
const home = sampleDesign('pinwheel-eight', new Date(0))!;
const terrace = sampleDesign('roof-terrace', new Date(0))!;
const factory = (more: Partial<RoofingDesign> = {}): RoofingDesign => ({ ...factoryRoofing(), ...more });
const fresh = (more: Partial<RoofingDesign>): RoofingDesign => ({ ...starterRoofing(), pitchIn12: 0.25, ...more });
const surveyed = (d: Design, v: Omit<FactoryRoofSurvey, 'source'>) => Object.fromEntries(Object.values(d.entities).filter((e) => e.kind === 'container').map((e) => [e.id, { ...v, source: 'owner, after rain' }]));
const canopy = (d: Design): Design => ({ ...d, entities: { ...d.entities, canopy: { id: 'canopy', kind: 'outdoor', type: 'roofFlat', levelId: d.levels[0]!.id, cx: 0, cy: 12000, widthMm: 3000, depthMm: 3000, heightMm: 300, rot: 0 } as never } });

interface Case { name: string; d: Design; roofing?: RoofingDesign; codes?: string[]; not?: string[]; rules?: string[] }
const CASES: Case[] = [
  { name: '1 one container, original roof', d: row(1), roofing: factory() },
  { name: '2 two beside each other, original roofs', d: row(2), roofing: factory() },
  { name: '3 courtyard of eight, original roofs', d: home, roofing: factory() },
  { name: '4 original roofs with a coating', d: home, roofing: { ...factory(), system: 'container-upgrade', pitchIn12: 0.1 } },
  { name: '5 original roofs with the joints sealed', d: { ...home, weatherproofing: starterWeatherproofing() }, roofing: factory() },
  { name: '6 original roofs, water runs off a free edge', d: row(1), roofing: factory({ surveys: surveyed(row(1), { water: 'maxY' }) }), not: ['factory-water', 'wall-drainage', 'valley'] },
  { name: '7 drainage not known', d: row(2), roofing: factory(), codes: ['factory-unknown'] },
  { name: '8 a known low spot', d: row(1), roofing: factory({ surveys: surveyed(row(1), { water: 'stands', lowSpotIn: 1 }) }), codes: ['factory-water'] },
  { name: '9 blocked', d: row(1), roofing: factory({ surveys: surveyed(row(1), { water: 'blocked' }) }), codes: ['factory-water'] },
  { name: '10 original roofs, insulated outside', d: home, roofing: factory({ insulation: { enabled: true, thicknessIn: 3 } }), codes: ['factory-layers'] },
  { name: '11 another roof, one slope', d: home, roofing: fresh({ system: 'over-roof', config: 'shed', pitchIn12: 1 }), codes: ['uplift'] },
  { name: '12 another roof with a ridge', d: home, roofing: fresh({ system: 'over-roof', config: 'gable', pitchIn12: 3 }), codes: ['uplift'] },
  { name: '13 a canopy over a part', d: canopy(row(2)), roofing: factory() },
  { name: '14 covered courtyard', d: home, roofing: factory({ courtyards: { covered: true } }), codes: ['courtyard-roof'] },
  { name: '15 a deck on the roof, not engineered', d: terrace, roofing: factory(), rules: ['weather.deck-on-roof', 'structure.deck.design'] },
  { name: '16 solar panels, nothing said about strength', d: { ...home, power: { mount: 'roof' } }, roofing: factory(), rules: ['structure.solar-roof'] },
  { name: '17 two original roofs, six new', d: home, roofing: fresh({ roofs: { na: { keep: true }, nb: { keep: true } } }), codes: ['mixed', 'uplift', 'factory-unknown'] },
  { name: '18 none chosen', d: home },
];
const FULL = 1e-6;

describe('roof configurations', () => {
  it.each(CASES)('$name', ({ d: plain, roofing, codes = [], not = [], rules = [] }) => {
    const bare = { ...plain };
    delete bare.roofing;
    const d: Design = roofing ? { ...bare, roofing } : bare;
    expect(validateDesign(JSON.parse(JSON.stringify(d)))).toMatchObject({ ok: true });
    // any choice is a choice, the original roofs too; none is none
    expect(envelopeRemarks(d).some((x) => x.rule === 'roof.none')).toBe(!roofing);
    // seams are there whatever lies over them
    expect(roofJoints(d).joints.map((j) => [j.id, Math.round(j.lengthMm)])).toEqual(roofJoints(bare).joints.map((j) => [j.id, Math.round(j.lengthMm)]));
    const said = findings(d, { takeoff: computeTakeoffV2(d) });
    for (const r of rules) expect(said.find((f) => f.rule === r)?.severity, r).toBe('professional');
    if (!roofing) {
      expect(roofQuantities(d)).toMatchObject({ sf: 0, gutterFt: 0 });
      return;
    }
    const s = roofingSurvey(d)!;
    const had = roofingWarnings(d).map((w) => w.code);
    for (const c of codes) expect(had, c).toContain(c);
    for (const c of not) expect(had, c).not.toContain(c);

    // one roof area: survey, quantities and the sheet
    const keyed = computeTakeoffV2(d).records.filter((r) => /^roof\.area-/.test(r.itemKey));
    const old = s.plans.filter((p) => keepsRoof(roofing, p.part.containerId));
    const sf = (ps: typeof s.plans) => ps.reduce((n, p) => n + p.part.planMm2 / 92903.04, 0);
    expect(sf(s.plans)).toBeCloseTo(s.planSf, 3);
    const counted = (re: RegExp) => keyed.filter((r) => re.test(r.itemKey)).reduce((n, r) => n + (r.required ?? 0), 0);
    expect(counted(/-factory$/)).toBeCloseTo(sf(old), 1);
    // a roof over the courtyard is new, and is not called original steel
    if (roofing.courtyards?.covered) expect(counted(/-courtyard$/)).toBeGreaterThan(0.9 * s.coveredYardSf);

    // nothing new is priced on a roof that stays; what is new is
    const priced = roofQuantities(d).sf - s.coveredYardSf;
    if (old.length === s.plans.length) expect(Math.abs(priced)).toBeLessThan(FULL);
    else expect(priced).toBeGreaterThan(0.9 * (sf(s.plans) - sf(old)) * (d === terrace ? 0 : 1));
    if (old.length === s.plans.length && !roofing.courtyards?.covered && !Object.values(d.entities).some((e) => e.kind === 'outdoor' && /^roof/.test(e.type))) expect(planCost(d).rows.some((r) => /^plan\.(roof|gutter)/.test(r.key))).toBe(false);

    // a way nobody found is not drawn
    const arrows = new Set(drainageArrows(d).map((a) => a.containerId));
    for (const p of old) expect(arrows.has(p.part.containerId)).toBe(!p.auto);
    // no upgrade is asked for where every roof stays
    if (old.length === s.plans.length) for (const c of ['uplift', 'ponding', 'min-slope', 'no-gutters']) if (!(c === 'no-gutters' && old.some((p) => !p.auto))) expect(had, c).not.toContain(c);
  });
  it('a roof that changes, changes quantities, drawing and estimate together', () => {
    const at = (r: RoofingDesign) => { const d = { ...home, roofing: r }; const sheet = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['roof'] }); return { sf: roofQuantities(d).sf, cost: planCost(d).totalCents, text: JSON.stringify(sheet.doc.sections), drawing: JSON.stringify([...sheet.sheets.values()]) }; };
    const [all, some, none] = [at(fresh({})), at(fresh({ roofs: { na: { keep: true }, nb: { keep: true } } })), at(factory())];
    expect(all.sf).toBeGreaterThan(some.sf);
    expect(some.sf / all.sf).toBeCloseTo(6 / 8, 1);
    expect(some.sf).toBeGreaterThan(none.sf);
    expect(all.cost).toBeGreaterThan(some.cost);
    expect(some.cost).toBeGreaterThan(none.cost);
    expect(some.text).toMatch(/keep their original steel roofs/);
    expect(new Set([all.drawing, some.drawing, none.drawing]).size).toBe(3);
  });
});
