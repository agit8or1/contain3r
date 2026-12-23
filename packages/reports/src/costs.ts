/**
 * The estimated cost in the build plans (owner request 2026-12-23: "a total estimated cost, with
 * breakdown on build plan"). The total is the design's quantities at the project's allowance rates:
 * published averages with their typical range and sources (ADR 0023), or rates the owner entered.
 * What has no rate is listed as not in the total, never as $0. Prices entered in the project
 * (products, labour, contractors) are a second view and are not added to it.
 */
import { computeTakeoff, hvacPlan, plumbingPlan, type ProjectEstimate, type QuantityLine } from '@contain3r/engine';
import { ALLOWANCE_DISCLAIMER, COST_CATEGORIES, MARKET_AVERAGES, allowanceSourceText, type Design } from '@contain3r/model/v4';
import type { Cell, Column, Section } from './doc.js';

export interface CostRow {
  key: string;
  group: string;
  label: string;
  quantity: number;
  unit: string;
  rateCents: number;
  cents: number;
  lowCents: number;
  highCents: number;
  /** entered by the owner: no range */
  own: boolean;
  source: string;
}
export interface PlanCost {
  rows: CostRow[];
  groups: { label: string; cents: number; lowCents: number; highCents: number }[];
  totalCents: number;
  lowCents: number;
  highCents: number;
  /** what the design has, or a home needs, that is not in the total */
  excluded: { label: string; what: string }[];
}
const GROUPS: Readonly<Record<string, string>> = { containers: 'Containers', openings: 'Doors and windows', walls: 'Interior walls', outdoor: 'Decks, stairs and roofs', finish: 'Interior finish', electrical: 'Electrical', hvac: 'Heating, cooling and hot water', structure: 'Steel and structure' };
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

export function planCost(d: Design): PlanCost {
  const { allowances } = computeTakeoff(d);
  const rows = allowances.lines.map((l): CostRow => {
    const m = l.source === 'market-average' ? MARKET_AVERAGES[l.key] : undefined;
    const at = (dollars: number) => Math.round(l.quantity * dollars * 100);
    return { key: l.key, group: GROUPS[l.category] ?? l.category, label: l.label, quantity: l.quantity, unit: l.unit, rateCents: l.rateCents, cents: l.amountCents, lowCents: m ? at(m.low) : l.amountCents, highCents: m ? at(m.high) : l.amountCents, own: !m, source: allowanceSourceText({ source: l.source }) };
  });
  const groups = [...new Set(rows.map((r) => r.group))].map((label) => {
    const mine = rows.filter((r) => r.group === label);
    return { label, cents: sum(mine.map((r) => r.cents)), lowCents: sum(mine.map((r) => r.lowCents)), highCents: sum(mine.map((r) => r.highCents)) };
  });

  const es = Object.values(d.entities);
  const excluded: PlanCost['excluded'] = [];
  const no = (label: string, what: string) => excluded.push({ label, what });
  const of = (c: QuantityLine['category']) => allowances.unpriced.filter((l) => l.category === c);
  const devices = sum(of('electrical').map((l) => l.quantity));
  if (devices) no('Electrical work', `${count(devices, 'outlet, switch, light or other device', 'outlets, switches, lights and other devices')}, the wiring, panel and service`);
  const fixtures = new Set(plumbingPlan(d).fixtures.map((f) => f.id));
  if (fixtures.size) no('Plumbing work and fixtures', `${count(fixtures.size, 'fixture or appliance with water', 'fixtures and appliances with water')}, with pipes, drains and vents`);
  const air = hvacPlan(d).units.filter((u) => u.type !== 'dryer' && u.type !== 'exhaustFan').length;
  if (air) no('Heating and cooling', `${count(air, 'unit or grille', 'units and grilles')}, with line sets or ducts`);
  const things = es.filter((e) => e.kind === 'furniture' && !fixtures.has(e.id)).length;
  if (things) no('Cabinets, other appliances and furniture', `${count(things, 'item')} on the plans`);
  const cuts = es.filter((e) => e.kind === 'join' || (e.kind === 'opening' && e.hostId !== null && d.entities[e.hostId]?.kind === 'container')).length;
  if (cuts) no('Cutting and reinforcing steel', `${count(cuts, 'place')} where a container is cut or opened. Beams and frames depend on the engineer’s design and can be a large cost`);
  for (const c of ['containers', 'openings', 'walls', 'outdoor', 'hvac', 'structure', 'finish'] as const) {
    if (c === 'hvac' || c === 'structure') continue;
    const left = of(c);
    if (left.length) no(`${GROUPS[c]} without a rate`, left.map((l) => `${l.label} (${Math.round(l.quantity * 10) / 10} ${l.unit})`).join(', '));
  }
  no('Foundation and ground works', 'depends on the soil and the engineer’s design');
  no('Delivery and crane', 'containers brought to the site and set in place');
  no('Engineering, permits and inspections', 'fees of the professionals and the authority');
  no('Utility connections and site work', 'water, sewer or septic, power, driveway, clearing and planting');
  no('Taxes, contractor’s overhead and profit, and a reserve for surprises', 'not added to any figure here');
  return { rows, groups, totalCents: allowances.totalCents, lowCents: sum(rows.map((r) => r.lowCents)), highCents: sum(rows.map((r) => r.highCents)), excluded };
}

/** “$123,190”: an estimate is not shown to the cent */
export const about = (cents: number) => `$${(Math.round(cents / 1000) * 10).toLocaleString('en-US')}`;
const col = (key: string, label: string, width: number, kind: Column['kind'] = 'text', empty?: string): Column => ({ key, label, kind, width, ...(empty ? { empty } : {}) });

export function costSections(c: PlanCost, e: ProjectEstimate | null, heading: string): Section[] {
  const out: Section[] = [];
  const entered = e && e.totals.totalCents !== 0 ? e : null;
  const edited = c.rows.some((r) => r.own);
  out.push({
    heading,
    pageBreak: true,
    paragraphs: c.rows.length
      ? [
          `Estimated cost of the parts listed: ${about(c.totalCents)}. Typical range: ${about(c.lowCents)} to ${about(c.highCents)}.`,
          `This is not the cost of the finished home: ${c.excluded.length} kinds of cost are not in it. They are listed below, and some of them are large.`,
          `${edited ? 'Some rates were entered in this project. The others are published averages. ' : ''}${ALLOWANCE_DISCLAIMER}`,
        ]
      : ['Nothing in this design has a rate yet, so there is no total.'],
    ...(c.rows.length
      ? {
          table: {
            columns: [col('g', 'Part', 34), col('l', 'Typical low', 14, 'money'), col('t', 'Estimate', 14, 'money'), col('h', 'Typical high', 14, 'money'), col('p', 'Share', 8)],
            rows: c.groups.map((g): Cell[] => [g.label, g.lowCents, g.cents, g.highCents, c.totalCents ? `${Math.round((g.cents / c.totalCents) * 100)}%` : '—']),
            total: ['Total of the parts listed', c.lowCents, c.totalCents, c.highCents, ''],
          },
        }
      : {}),
  });
  out.push({ heading: 'Not in the total', level: 2, paragraphs: ['No rate is on record for these. Get quotes for them.'], table: { columns: [col('i', 'Cost', 34), col('w', 'In this design', 70)], rows: c.excluded.map((x) => [x.label, x.what]) } });
  if (c.rows.length) {
    out.push({
      heading: 'Cost by item',
      level: 2,
      table: {
        columns: [col('g', 'Part', 22), col('i', 'Item', 30), col('q', 'Quantity', 10, 'quantity'), col('u', 'Unit', 6), col('r', 'Rate', 12, 'money'), col('a', 'Amount', 13, 'money'), col('s', 'Rate from', 24)],
        rows: c.rows.map((r): Cell[] => [r.group, r.label, Math.round(r.quantity * 10) / 10, r.unit, r.rateCents, r.cents, r.source]),
        total: ['Total', '', null, '', null, c.totalCents, ''],
      },
    });
    const known = c.rows.filter((r) => !r.own);
    if (known.length)
      out.push({
        heading: 'What each rate includes, and its sources',
        level: 2,
        table: { columns: [col('i', 'Item', 22), col('w', 'Includes', 44), col('s', 'Sources', 44)], rows: known.map((r): Cell[] => [r.label, `${MARKET_AVERAGES[r.key]!.includes}${MARKET_AVERAGES[r.key]!.weak ? ` ${MARKET_AVERAGES[r.key]!.weak}` : ''}`, MARKET_AVERAGES[r.key]!.sources.map((s) => `${s.title.replace(/:.*/, '')} (${s.date})`).join('; ')]) },
      });
  }
  if (entered) {
    const amount = (v: number): Cell => (v === 0 ? null : v);
    out.push({
      heading: 'From the prices entered in this project',
      level: 2,
      paragraphs: [
        `Approved products, labour and equipment rates, and contractors’ prices: ${about(entered.totals.totalCents)}${entered.complete ? '' : `, with ${entered.unpriced.length} of ${entered.toPrice} items still without a price and not in it`}.`,
        'This is a second way of counting the same home. Do not add it to the estimate above.',
      ],
      table: {
        columns: [col('c', 'Category', 30), col('m', 'Materials', 12, 'money', '—'), col('l', 'Labour', 12, 'money', '—'), col('k', 'Contractors', 12, 'money', '—'), col('o', 'Equipment and other', 12, 'money', '—'), col('t', 'Total', 13, 'money', 'No price'), col('u', 'Without a price', 8, 'number')],
        rows: entered.categories.filter((x) => x.totalCents !== 0 || x.unpriced > 0).map((x): Cell[] => [COST_CATEGORIES[x.id], amount(x.materialCents), amount(x.labourCents), amount(x.contractCents), amount(x.equipmentCents + x.otherCents), x.totalCents === 0 && x.unpriced ? null : x.totalCents, x.unpriced]),
        total: ['Total', amount(entered.totals.materialCents), amount(entered.totals.labourCents), amount(entered.totals.contractCents), amount(entered.totals.equipmentCents + entered.totals.otherCents), entered.totals.totalCents, entered.unpriced.length],
      },
    });
  }
  return out;
}
