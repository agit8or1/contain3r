/**
 * What each container gives to the home and what it takes (directive of 2026-12-31, section 80): its floor, how much of
 * its walls stays, and the cost of buying, bringing and cutting it. Costs of the whole home are shared out by what
 * causes them: cutting by the steel taken out, the finish by the floor. Nothing here says that a container is strong enough.
 */
import { designSnapshot, designSteelCuts, interiorSize } from '@contain3r/engine';
import { intersectionArea, netCuts } from '@contain3r/geometry';
import { supplySizeLabel, PREP_ITEMS, PREP_ITEM_IDS, SUPPLY_KINDS, formatArea, supplyAdvice, supplyRoomText, supplyTotals, type ContainerEntity, type Design } from '@contain3r/model/v4';
import type { PlanCost } from './costs.js';
import type { Cell, Column, Section } from './doc.js';

/** with more of its walls gone than this, a container is mostly a frame that was paid for as a box; a planning value of this program */
export const MOSTLY_FRAME = 0.5;
const SF = 92903.04;
const sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);

export interface ContainerValue {
  id: string;
  mark: string;
  label: string;
  /** finished floor in it */
  floorMm2: number;
  wallMm2: number;
  removedMm2: number;
  /** null where the estimate has no such row */
  buyCents: number | null;
  deliveryCents: number | null;
  cuttingCents: number;
  finishCents: number;
  /** bought, brought and cut, for each square foot of its finished floor; null without floor or a price */
  perSfCents: number | null;
  mostlyFrame: boolean;
}

export function containerValues(d: Design, c: PlanCost): ContainerValue[] {
  const s = designSnapshot(d);
  const cuts = designSteelCuts(d);
  const list = s.containers.map((b) => {
    const e = d.entities[b.id] as ContainerEntity;
    const { L, W, H } = interiorSize(e);
    const own = cuts.map((x) => ({ ...x, pieces: x.pieces.filter((p) => p.wall.startsWith(`${b.id}|`)) })).filter((x) => x.pieces.length);
    const removedMm2 = sum([...netCuts(own).values()].map((x) => x.areaMm2));
    const floorMm2 = sum(s.rooms.filter((r) => r.levelId === b.levelId).flatMap((r) => (r.finished?.rects ?? []).map((q) => intersectionArea(q, b.rect))));
    return { b, e, wallMm2: 2 * (L + W) * H, removedMm2, floorMm2 };
  });
  const group = (label: string) => sum(c.rows.filter((r) => r.group === label).map((r) => r.cents));
  const [cutting, finish] = [group('Cutting and framing container steel'), group('Interior finish') + group('Insulation')];
  const [removed, floor] = [sum(list.map((x) => x.removedMm2)), sum(list.map((x) => x.floorMm2))];
  const delivery = c.rows.find((r) => r.key === 'plan.delivery');
  return list.map(({ b, e, wallMm2, removedMm2, floorMm2 }) => {
    const buy = c.rows.find((r) => r.key === `container.${e.spec}`);
    const buyCents = buy ? buy.rateCents : null;
    const deliveryCents = delivery ? Math.round(delivery.cents / list.length) : null;
    const cuttingCents = removed ? Math.round((cutting * removedMm2) / removed) : 0;
    return {
      id: b.id, mark: b.mark, label: b.label, floorMm2, wallMm2, removedMm2, buyCents, deliveryCents, cuttingCents,
      finishCents: floor ? Math.round((finish * floorMm2) / floor) : 0,
      perSfCents: buyCents === null || floorMm2 < SF ? null : Math.round((buyCents + (deliveryCents ?? 0) + cuttingCents) / (floorMm2 / SF)),
      mostlyFrame: removedMm2 / wallMm2 > MOSTLY_FRAME,
    };
  });
}

const col = (key: string, label: string, width: number, kind: Column['kind'] = 'text'): Column => ({ key, label, kind, width, ...(kind === 'money' ? { empty: '—' } : {}) });
export function containerValueSection(d: Design, c: PlanCost): Section | null {
  const list = containerValues(d, c);
  if (!list.length) return null;
  const frames = list.filter((x) => x.mostlyFrame);
  const total = (f: (x: ContainerValue) => number | null) => (list.some((x) => f(x) === null) ? null : sum(list.map((x) => f(x)!)));
  const floor = sum(list.map((x) => x.floorMm2));
  const whole = designSnapshot(d).total.finishedMm2;
  const between = formatArea(Math.max(0, whole - floor), d.units);
  const shell = total((x) => (x.buyCents === null ? null : x.buyCents + (x.deliveryCents ?? 0) + x.cuttingCents));
  return {
    heading: 'What each container gives, and what it costs',
    level: 2,
    paragraphs: [
      'Buying is the average for its kind. Delivery is shared out evenly, cutting and framing by the steel taken out of each, and the interior finish by floor. The cost for each square foot is of buying, bringing and cutting only.',
      ...(frames.length
        ? [`${frames.map((x) => x.mark).join(', ')}: more than half of the walls ${frames.length === 1 ? 'is' : 'are'} cut away, so ${frames.length === 1 ? 'it serves' : 'they serve'} mostly as a frame. Ask for the price of a framed part in ${frames.length === 1 ? 'its' : 'their'} place, or look for a plan that keeps more steel under Checks, Optimize Design.`]
        : ['No container has more than half of its walls cut away.']),
      ...(whole - floor > 0.005 * SF && between !== formatArea(0, d.units) ? [`${between} of the finished floor lies outside every container, mostly in the joints between them: it is in the total and in no row.`] : []),
      'The share of steel that is left does not say whether a container is strong enough. That is for the structural engineer.',
    ],
    table: {
      columns: [col('m', 'Mark', 6), col('n', 'Container', 24), col('f', 'Finished floor', 13), col('w', 'Walls kept', 10), col('r', 'Steel taken out', 13), col('b', 'Buying', 11, 'money'), col('d', 'Delivery', 11, 'money'), col('c', 'Cutting and framing', 13, 'money'), col('i', 'Interior finish', 12, 'money'), col('s', 'Each sq ft of floor', 12, 'money')],
      rows: list.map((x): Cell[] => [x.mark, x.label, formatArea(x.floorMm2, d.units), `${Math.round(100 * (1 - x.removedMm2 / x.wallMm2))}%`, formatArea(x.removedMm2, d.units), x.buyCents, x.deliveryCents, x.cuttingCents, x.finishCents, x.perSfCents]),
      total: ['All', '', formatArea(whole, d.units), `${Math.round(100 * (1 - sum(list.map((x) => x.removedMm2)) / sum(list.map((x) => x.wallMm2))))}%`, formatArea(sum(list.map((x) => x.removedMm2)), d.units), total((x) => x.buyCents), total((x) => x.deliveryCents), total((x) => x.cuttingCents), total((x) => x.finishCents), shell === null || floor < SF ? null : Math.round(shell / (floor / SF))],
    },
  };
}

/** The kinds of container the owner has figures for, item by item; null without any. */
export function containerSupplySection(d: Design): Section | null {
  const specs = Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [e.spec] : []));
  const totals = supplyTotals(d.containerSupply, specs);
  if (!totals.length) return null;
  const n = specs.length;
  const offers = totals.map((t) => d.containerSupply!.offers[t.kind]!);
  const sizes = [...new Set(specs)];
  const row = (label: string, of: (o: (typeof offers)[number]) => number | undefined, times: number): Cell[] => [label, ...offers.map((o) => { const v = of(o); return v === undefined ? null : v * times; })];
  const money = (key: string, label: string): Column => ({ key, label, kind: 'money', width: 16, empty: 'not known' });
  return {
    heading: 'Kinds of container compared',
    level: 2,
    paragraphs: [
      `For the ${n} ${n === 1 ? 'container' : 'containers'} of this design, by the figures you entered. ${supplyAdvice(totals)}`,
      ...supplyRoomText(totals, n),
      ...totals.filter((t) => t.unknown.length).map((t) => `${t.label}: the sum is only what is known so far. Missing: ${t.unknown.join(', ')}.`),
      ...totals.flatMap((t, i) => (offers[i]!.from ? [`${t.label}: ${offers[i]!.from}.`] : [])),
      d.containerSupply!.chosen ? `The estimate counts with: ${SUPPLY_KINDS[d.containerSupply!.chosen].toLowerCase()}.` : 'The estimate counts with the averages of the program until you choose a kind.',
    ],
    table: {
      columns: [col('i', 'Item', 34), ...totals.map((t) => money(t.kind, t.label))],
      rows: [
        ...sizes.map((x) => row(`${supplySizeLabel(x)} (${specs.filter((s) => s === x).length})`, (o) => o.buy?.[x], specs.filter((s) => s === x).length)),
        row('Transport', (o) => o.transportCents, n),
        ...PREP_ITEM_IDS.map((k) => row(PREP_ITEMS[k], (o) => o.prep?.[k], n)),
      ],
      total: ['Entered so far', ...totals.map((t) => t.totalCents)],
    },
  };
}
