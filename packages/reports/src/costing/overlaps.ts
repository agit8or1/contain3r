/**
 * Prices that have the same work in them, or may have (cost directive, section 4). The program takes nothing off by
 * itself: it says what overlaps, how sure that is and how much money it is about, and the owner settles it. What is
 * settled is kept in the design (`costing.settled`) and can be taken back.
 */
import type { Design } from '@contain3r/model/v4';

export interface OverlapRow { key: string; label: string; cents: number; own: boolean }
export interface Overlap {
  /** its name in `costing.settled` */
  id: string;
  title: string;
  why: string;
  /** the sources say that both have it; otherwise they do not say that only one has */
  sure: boolean;
  /** lines it is about */
  rows: string[];
  /** money that may be counted twice at most; null when nothing says how much */
  cents: number | null;
  options: { id: string; label: string; drops: string[] }[];
  chosen: string | null;
}
const KEEP = (label: string) => ({ id: 'both', label, drops: [] });
const sum = (xs: readonly OverlapRow[]) => xs.reduce((t, x) => t + x.cents, 0);

export function overlapsOf(d: Design, rows: readonly OverlapRow[], facts: { partitionFinishCents: number | null; deckOverPatioShare: number; samePercents: string[] }): Overlap[] {
  const of = (re: RegExp) => rows.filter((r) => re.test(r.key));
  const out: Omit<Overlap, 'chosen'>[] = [];
  const floor = of(/^finish\.interior$/);
  const walls = of(/^wall\./);
  if (floor.length && walls.length)
    out.push({
      id: 'interior.walls', title: 'Board and paint on the interior walls', sure: true, rows: [...floor, ...walls].map((r) => r.label), cents: facts.partitionFinishCents,
      why: 'The price for each square foot of floor has wall linings and paint in it. The price of the interior walls has board and paint on both sides too. Counting the interior part by part has each of them once.',
      options: [KEEP('Keep both: the price for the floor does not have these walls in it'), { id: 'leave.walls', label: 'Leave out the interior walls: they are in the price for the floor', drops: walls.map((r) => r.key) }],
    });
  const casing = of(/^plan\.finCasingDoor$/);
  const doors = of(/^(opening\.(door|doubleDoor|slidingDoor)|plan\.door(Inside|Pocket|French|Bifold))$/);
  if (casing.length && doors.length)
    out.push({
      id: 'interior.casing', title: 'Casing round the doors', sure: false, rows: [...casing, ...doors].map((r) => r.label), cents: sum(casing),
      why: 'The published prices of installed doors do not say whether the casing is in them.',
      options: [KEEP('Keep both: the doors come without casing'), { id: 'leave.casing', label: 'Leave out the casing: it is in the price of the doors', drops: casing.map((r) => r.key) }],
    });
  const tile = of(/^plan\.finShower(Tile|Seal)$/);
  const shower = of(/^plan\.shower$/);
  if (tile.length && shower.length)
    out.push({
      id: 'bath.shower', title: 'Walls of the shower', sure: false, rows: [...tile, ...shower].map((r) => r.label), cents: Math.min(sum(tile), sum(shower)),
      why: 'The price of a shower is for a prefabricated or basic one, which can come with walls of its own. Tile for the same walls is counted beside it.',
      options: [KEEP('Keep both: base, glass and valve in the one, tile in the other'), { id: 'leave.tile', label: 'Leave out the tile: the shower comes with its walls', drops: tile.map((r) => r.key) }],
    });
  const beam = of(/^(plan\.(wallRemoved|cut\w+)|steel\.(members|fit))$/);
  const steel = of(/^plan\.sumSteel$/);
  if (beam.length && steel.length)
    out.push({
      id: 'steel.engineer', title: 'Beams and posts', sure: false, rows: [...steel, ...beam].map((r) => r.label), cents: Math.min(sum(steel), sum(beam)),
      why: 'The price of the openings is with beams and frames. Your own sum for the engineer’s steel may have the same beams in it.',
      options: [KEEP('Keep both: my sum is for other steel'), { id: 'leave.own', label: 'Leave out my sum: the openings have it', drops: steel.map((r) => r.key) }, { id: 'leave.openings', label: 'Leave out the prices of the openings: my sum has all of it', drops: [...new Set(beam.map((r) => r.key))] }],
    });
  const lights = of(/^plan\.recessed$/);
  const wiring = of(/^plan\.wiring$/);
  if (lights.length && wiring.length)
    out.push({
      id: 'electrical.lights', title: 'Recessed lights', sure: false, rows: [...lights, ...wiring].map((r) => r.label), cents: sum(lights),
      why: 'One of the sources for the wiring of a home has ordinary lights in its price, the others do not. The price of a recessed light may have some of its wire in it.',
      options: [KEEP('Keep both: the wiring is without lights'), { id: 'leave.lights', label: 'Leave out the lights: they are in the price of the wiring', drops: lights.map((r) => r.key) }],
    });
  const boxes = of(/^container\./).filter((r) => r.own);
  const truck = of(/^plan\.delivery$/).filter((r) => !r.own);
  if (boxes.length && truck.length)
    out.push({
      id: 'containers.delivery', title: 'Delivery of the containers', sure: false, rows: [...boxes, ...truck].map((r) => r.label), cents: sum(truck),
      why: 'You entered what the containers cost, and nothing about their transport. Dealers often quote a price with delivery.',
      options: [KEEP('Keep both: the price is without delivery'), { id: 'leave.delivery', label: 'Leave out the delivery: it is in the price', drops: truck.map((r) => r.key) }],
    });
  const [deck, patio] = [of(/^outdoor\.deck$/), of(/^outdoor\.patio$/)];
  if (deck.length && patio.length && facts.deckOverPatioShare > 0.01)
    out.push({
      id: 'outdoor.surface', title: 'Deck over a patio', sure: false, rows: [...deck, ...patio].map((r) => r.label), cents: Math.round(sum(patio) * Math.min(1, facts.deckOverPatioShare)),
      why: 'A deck and a patio are drawn on the same ground. Both are in the total.',
      options: [KEEP('Keep both: the deck stands on the patio')],
    });
  if (facts.samePercents.length)
    out.push({
      id: 'percent.twice', title: 'Percentages of the same kind', sure: false, rows: facts.samePercents, cents: null,
      why: 'More than one percentage of the same kind is entered under Quantities → Rates, on the same costs. Take one away there if they are the same.',
      options: [KEEP('Keep them: they are for different things')],
    });
  const settled = d.costing?.settled ?? {};
  return out.map((o) => ({ ...o, chosen: o.options.some((x) => x.id === settled[o.id]) ? settled[o.id]! : null }));
}
