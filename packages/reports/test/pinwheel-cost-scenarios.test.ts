/**
 * The reference home of the cost directive (section 81) in its scenarios, with the way from the total of build 107 to
 * each. `UPDATE_PINWHEEL=1` writes docs/PINWHEEL-COST-SCENARIOS.md. The fixture of build 107 is history: never made again.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, designSnapshot, withElectrical, withHvac } from '@contain3r/engine';
import { formatLength, sampleDesign, starterRoofing, type Design } from '@contain3r/model/v4';
import { planCost, unpricedWork, about, type PlanCost } from '../src/costs.js';
import { scopeLines, scopeTrust } from '../src/costing/scopes.js';
import { laborOf } from '../src/costing/labor.js';
import { valueTogether } from '../src/checks/value.js';
import { compareSystems } from '../src/costing/systems.js';
import { steelImpact } from '../src/checks/steel.js';
import { findings } from '../src/checks/findings.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';

interface Old { key: string; label: string; quantity: number; rateCents: number; cents: number }
const was = JSON.parse(readFileSync(new URL('./fixtures/pinwheel-c-build107.json', import.meta.url), 'utf8')) as { totalCents: number; grossSf: number; finishedSf: number; rows: Old[] };
const run = <T>(g: Generator<string, T>): T => { for (;;) { const s = g.next(); if (s.done) return s.value; } };
const home = withHvac(withElectrical(sampleDesign('pinwheel-eight-c', new Date(0))!));
const now = planCost(home);

type Why = 'pricing' | 'material' | 'purchase' | 'labor' | 'scope' | 'redesign';
const WHY: Record<Why, string> = { pricing: 'Correction of the pricing', material: 'Other material or level', purchase: 'Other purchase', labor: 'Own work', scope: 'Less built', redesign: 'Other design' };
interface Step { why: Why; what: string; cents: number }

const sum = (xs: readonly { cents: number }[]) => xs.reduce((t, x) => t + x.cents, 0);
/** from build 107 to today on the same drawing, every line in exactly one step */
function corrections(c: PlanCost): Step[] {
  const inside = (k: string) => k === 'finish.interior' || /^wall\./.test(k) || k.startsWith('plan.fin');
  const keys = [...new Set([...was.rows, ...c.rows].map((r) => r.key))];
  const of = (rows: readonly { key: string; cents: number }[], k: string) => sum(rows.filter((r) => r.key === k));
  const changed = keys.filter((k) => !inside(k) && of(was.rows, k) !== of(c.rows, k));
  const fresh = changed.filter((k) => !was.rows.some((r) => r.key === k));
  const label = (k: string) => c.rows.find((r) => r.key === k)?.label ?? was.rows.find((r) => r.key === k)!.label;
  return [
    { why: 'pricing', what: 'The interior, its walls and the insulation counted part by part from the material list, in place of one price for each square foot of floor', cents: sum(c.rows.filter((r) => inside(r.key))) - sum(was.rows.filter((r) => inside(r.key))) },
    ...fresh.map((k): Step => ({ why: 'pricing', what: `${label(k)}: drawn or needed before, named as without a price, now priced`, cents: of(c.rows, k) })),
    ...changed.filter((k) => !fresh.includes(k)).map((k): Step => {
      const [a, b] = [was.rows, c.rows].map((rows) => rows.filter((r) => r.key === k).reduce((t, r) => t + r.quantity, 0)) as [number, number];
      const q = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
      return { why: 'pricing', what: k === 'plan.roughBath' ? `${label(k)}: ${q(b)} in place of ${q(a)}, for the guest toilet is a half bathroom` : a === b ? `${label(k)}: other price` : `${label(k)}: ${q(b)} in place of ${q(a)}, one sum for the material list and the estimate`, cents: of(c.rows, k) - of(was.rows, k) };
    }),
  ];
}
const first = corrections(now);

const shells = compareSystems(home, now)!;
const framedLess = shells.parts.reduce((t, p) => t + p.containerCents - p.framedCents, 0);
interface Scenario { id: string; name: string; design: Design | null; steps: Step[]; note: string }
const KIND: Record<string, Why> = { used: 'purchase', roof: 'scope', doors: 'material', windows: 'redesign', steel: 'redesign', floors: 'material', siding: 'material', level: 'material', own: 'labor' };
const UNUSED: Record<string, string> = {
  steel: 'Keeping more of the steel walls was tried and not used: their lining costs more than the cutting saves',
  floors: 'Floors stay: they are laminate, neither hardwood nor tile',
  siding: 'Siding stays: it covers insulation that lies outside the steel',
};
/** proposals one on top of the other, each with what it changes in the whole */
function with_(id: string, name: string, ideas: readonly string[], note: string, from: Design = home): Scenario {
  let d = from;
  const steps: Step[] = [];
  for (const i of ideas) {
    const p = run(valueTogether(d, [i]));
    if (!p.done.length) { steps.push({ why: KIND[i]!, what: UNUSED[i] ?? `“${i}” changes nothing on this home`, cents: 0 }); continue; }
    steps.push({ why: KIND[i]!, what: p.changes.join('; '), cents: p.thenCents - planCost(d).totalCents });
    d = p.next;
  }
  return { id, name, design: d, steps, note };
}
const own = { ...home, costing: { way: 'mostly' as const } };
const lasting: Design = { ...home, waterHeater: 'heat-pump', roofing: { ...(home.roofing ?? starterRoofing()), system: 'standing-seam' } };
const scenarios: Scenario[] = [
  { id: 'B', name: 'Same drawing, corrected and itemized', design: home, steps: [], note: 'Nothing of the home is different from build 107. What changed is how it is priced.' },
  with_('C', 'Economical materials', ['level', 'floors', 'siding'], 'The siding stays where insulation outside the steel needs a cover.'),
  with_('D', 'Original container roofs kept', ['roof'], 'The building department says whether the steel counts as the roof covering; repair and the seams have no price.'),
  { id: 'E', name: 'Most of the inside by the owner', design: own, steps: [{ why: 'labor', what: 'Framing, insulation, drywall, paint, floors, tile and trim: only the material is paid where a source prices it', cents: planCost(own).totalCents - now.totalCents }], note: 'Steel, electricity, pipes, engineer, permits and inspections stay as they are. The hours are the owner’s.' },
  with_('F', 'Less steel cut', ['steel', 'windows'], 'On this drawing only smaller windows save steel work. Other layouts of the home that cut less are in docs/PINWHEEL-R3-VARIANTS.md.'),
  { id: 'G', name: 'Energy and upkeep', design: lasting, steps: [{ why: 'material', what: 'A heat-pump water heater in place of an electric one; the standing-seam roof stays, for it lasts longest of those on record', cents: planCost(lasting).totalCents - now.totalCents }], note: 'What it saves in a year is not known until the energy price, the climate and the products are entered under Energy.' },
  with_('H', 'Lowest estimate with the same rooms', ['used', 'roof', 'doors', 'windows', 'steel', 'floors', 'siding', 'level', 'own'], 'Every proposal at once. It gives up the most: see what each gives up under “Where money can be saved”.'),
  with_('I', 'Balanced: recommended', ['roof', 'doors', 'windows'], 'Savings that change neither the finish nor who builds it, and that no later cost is known to take back except a look at the roofs.'),
  { id: 'J', name: 'Hybrid, with framed parts', design: null, steps: [], note: `Not drawn: rooms of this program are made of containers, and a framed part has no walls or roof yet, so there is no total. In averages only: framed pieces in place of the ${shells.parts.length} containers that lost half or more of their steel walls come to about ${about(framedLess)} less, before what joins frame and steel, which has no price and needs the engineer.` },
];

describe('the reference home and its scenarios', () => {
  it('the way from build 107 to each total adds up to the cent', () => {
    expect(was.totalCents).toBe(44_342_332);
    expect(was.totalCents + sum(first)).toBe(now.totalCents);
    for (const s of scenarios) if (s.design) expect(was.totalCents + sum(first) + sum(s.steps), s.id).toBe(planCost(s.design).totalCents);
  });
  it('every scenario keeps the rooms, beds and containers', () => {
    const c = homeCounts(designFacts(home));
    for (const s of scenarios) if (s.design) expect(homeCounts(designFacts(s.design)), s.id).toEqual(c);
  });
  it('H is the lowest, and none is called complete', () => {
    const totals = scenarios.flatMap((s) => (s.design ? [[s.id, planCost(s.design).totalCents] as const] : []));
    expect(totals.toSorted((a, b) => a[1] - b[1])[0]![0]).toBe('H');
    for (const s of scenarios) if (s.design) expect(unpricedWork(planCost(s.design)).length, s.id).toBeGreaterThan(5);
  });
  it('the document is what is worked out here', () => {
    const drawn = scenarios.filter((s): s is Scenario & { design: Design } => !!s.design);
    const facts = drawn.map((s) => {
      const c = planCost(s.design);
      const lines = new Map(scopeLines(c).map((x) => [x.id, x]));
      const trust = scopeTrust(c);
      const money = (...ids: string[]) => { const x = ids.map((i) => lines.get(i as never)!); return x.every((l) => l.cents === null) ? 'no price' : about(x.reduce((t, l) => t + (l.cents ?? 0), 0)); };
      const steel = steelImpact(s.design);
      const snap = designSnapshot(s.design);
      const counts = homeCounts(designFacts(s.design));
      const w = laborOf(s.design, c);
      const weak = trust.filter((x) => x.word === 'weak').reduce((t, x) => t + x.cents, 0) / c.totalCents;
      return {
        'Containers': String(counts.containers), 'Gross and finished floor': `${Math.round(c.grossSf).toLocaleString('en-US')} and ${Math.round(c.finishedSf).toLocaleString('en-US')} sq ft`, 'Bedrooms and bathrooms': `${counts.bedrooms} and ${counts.bathrooms}`,
        'Steel walls cut away': `${Math.round(steel.removedMm2 / 92903.04).toLocaleString('en-US')} sq ft, ${Math.round(steel.share * 100)}%`, 'Longest opening': formatLength(steel.longestMm, 'imperial'),
        'Work on the steel': money('fabrication', 'reinforcement', 'connections'), 'Containers, bought': money('containers', 'readying'), 'Roof': money('roofing'), 'Interior': money('insulation', 'framing', 'drywall', 'interior', 'interiorDoors'), 'Foundation': money('foundation'), 'Plumbing': money('plumbing', 'fixtures'), 'Electrical': money('electrical'), 'Heating, cooling, air': money('hvac', 'ventilation'),
        'Hours of work known': `${Math.round(w.hours).toLocaleString('en-US')}${w.ownHours ? `, ${Math.round(w.ownHours).toLocaleString('en-US')} by the owner` : ''}`, 'Materials and labor': 'not parted by the published prices', 'Equipment': `crane ${money('crane')}`,
        'Work without a price': String(unpricedWork(c).length), 'Total of what has a price': about(c.totalCents), 'On weak prices': `${Math.round(weak * 100)}%`, 'Running cost in a year': 'not known', 'Waits for the engineer': String(findings(s.design, { takeoff: computeTakeoffV2(s.design) }).filter((f) => f.severity === 'professional').length),
        'Floors': String(snap.levels.length),
      } as Record<string, string>;
    });
    const row = (xs: readonly string[]) => `| ${xs.map((x) => x.replaceAll('|', '/')).join(' | ')} |`;
    const signed = (n: number) => (n === 0 ? '$0' : `${n > 0 ? '+' : '−'}$${Math.abs(n / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
    const full = (n: number) => `$${(n / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    const text = [
      '# The pinwheel home: from the estimate of build 107 to ten scenarios', '',
      'Written by `packages/reports/test/pinwheel-cost-scenarios.test.ts` from the drawing. Published averages for planning, not quotes. Every total leaves out the work named as without a price: none is what the finished home will cost.', '',
      `**A is the estimate of build 107, ${full(was.totalCents)}**, kept as it was made. It is not worked out again.`, '',
      '## From A to B: corrections of the pricing', '',
      row(['Step', 'Amount', 'Total']), '|---|---:|---:|', row(['Build 107', '', full(was.totalCents)]),
      ...first.reduce<{ at: number; out: string[] }>((t, s) => ({ at: t.at + s.cents, out: [...t.out, row([s.what, signed(s.cents), full(t.at + s.cents)])] }), { at: was.totalCents, out: [] }).out, '',
      'The home is the same. It costs more here because work that build 107 named as missing has a price now, not because anything was added.', '',
      '## From B to each scenario', '',
      row(['Scenario', 'Kind of change', 'What changes', 'Amount', 'Total']), '|---|---|---|---:|---:|',
      ...scenarios.flatMap((s) => {
        if (!s.design) return [row([`${s.id}: ${s.name}`, '', s.note, 'not known', 'not known'])];
        let at = now.totalCents;
        return s.steps.length ? s.steps.map((x, i) => { at += x.cents; return row([i ? '' : `**${s.id}: ${s.name}**`, WHY[x.why], x.what, signed(x.cents), full(at)]); }) : [row([`**${s.id}: ${s.name}**`, WHY.pricing, 'the steps above', signed(sum(first)), full(at)])];
      }), '',
      ...scenarios.map((s) => `- **${s.id}**: ${s.note}`), '',
      '## Containers or framing', '',
      `The whole shell, foundation and outside finish: about ${about(shells.containerCents)} in containers (published prices from ${about(shells.containerLowCents)} to ${about(shells.containerHighCents)}), about ${about(shells.framedCents)} framed in wood at what builders paid on average in 2024 by the survey of the home builders’ association, without their overhead and profit. Rooms, services, doors, windows and insulation are left out of both. The framed figure is an average for ordinary homes; one with a courtyard has more wall and can cost more.`, '',
      '## Side by side', '',
      row(['', ...drawn.map((s) => `${s.id}: ${s.name}`)]), `|---|${drawn.map(() => '---').join('|')}|`,
      ...Object.keys(facts[0]!).map((k) => row([k, ...facts.map((f) => f[k]!)])), '',
      `Of A only the lines of its estimate were kept: ${Math.round(was.grossSf).toLocaleString('en-US')} sq ft gross and ${Math.round(was.finishedSf).toLocaleString('en-US')} sq ft finished floor, the same drawing as B.`, '',
    ].join('\n');
    const file = new URL('../../../docs/PINWHEEL-COST-SCENARIOS.md', import.meta.url);
    if (process.env.UPDATE_PINWHEEL) writeFileSync(file, text);
    expect(readFileSync(file, 'utf8')).toBe(text);
  });
});
