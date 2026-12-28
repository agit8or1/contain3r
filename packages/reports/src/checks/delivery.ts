/**
 * Whether large furniture and equipment can come in and be taken out again (directive R2 2026-12-27, section
 * 22). The sizes are those of this program's library: a product differs, and its box is larger. So this finds
 * what will not work and what to measure; it never calls a delivery verified.
 */
import { FURNITURE_DEFS, formatLength, type Design, type FurnitureEntity, type FurnitureType } from '@contain3r/model/v4';
import { entityRect } from '@contain3r/geometry';
import { deliveries, type Carry, type Deliveries, type Fit, type Stage } from '@contain3r/render3d';
import { designFacts } from './facts.js';

/** carried standing up only: compressors, tanks and drums */
const UPRIGHT = /^(fridge|stove|dishwasher|washer|dryer|waterHeater|hvac)$/;
/** replaced within the life of the house */
const EQUIPMENT = /^(fridge|stove|dishwasher|washer|dryer|waterHeater|hvac)$/;
const TURNED = /^(sofa|loveseat|armchair|diningTable|desk|dresser|pantry|bookshelf|vanity|bathtub|tubFreestanding|filingCab|tvStand)/;
/** tilted through a door, a seat passes where a box of its size does not: about this much of its depth and height */
const SEAT = /^(sofa|loveseat|armchair)/;
const TILTED = 0.85;
/** a mattress, carried on edge; its frame comes in parts */
const MATTRESS_MM = 305;

export interface CarryWay extends Carry {
  how: 'upright' | 'on its side' | 'on end' | 'mattress on edge' | 'mattress on end' | 'tilted';
}
/** The ways to carry a type; empty: small, or it comes in parts and is put together inside. */
export function carryWays(type: FurnitureType): CarryWay[] {
  const f = FURNITURE_DEFS[type];
  const way = (how: CarryWay['how'], a: number, b: number, tallMm: number): CarryWay => ({ how, longMm: Math.max(a, b), shortMm: Math.min(a, b), tallMm });
  const [w, dp, h] = [f.widthMm, f.depthMm, f.heightMm];
  if (/^bed/.test(type)) return [way('mattress on edge', Math.max(w, dp), MATTRESS_MM, Math.min(w, dp)), way('mattress on end', Math.min(w, dp), MATTRESS_MM, Math.max(w, dp))];
  if (UPRIGHT.test(type)) return [way('upright', w, dp, h)];
  if (!TURNED.test(type)) return [];
  const [long, short] = [Math.max(w, dp), Math.min(w, dp)];
  return [way('upright', w, dp, h), way('on its side', long, h, short), way('on end', short, h, long)];
}

export type DeliveryState = 'fits' | 'tight' | 'before-fittings' | 'before-walls' | 'no' | 'stairs';
export const DELIVERY_STATES: Readonly<Record<DeliveryState, string>> = {
  no: 'Does not go in',
  'before-walls': 'Only before the walls inside are built',
  'before-fittings': 'Only before cabinets and fixtures are fitted',
  tight: 'Too close to tell: measure it',
  stairs: 'Goes to another floor: not checked',
  fits: 'Goes in, at the size of the library',
};
export interface DeliveryRow {
  id: string;
  label: string;
  room: string;
  levelId: string;
  state: DeliveryState;
  how: CarryWay['how'] | null;
  /** what it means, in a sentence */
  text: string;
}

export function* delivering(d: Design): Generator<string, DeliveryRow[]> {
  const rooms = designFacts(d).rooms;
  const ground = d.levels[0]?.id;
  const items = Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture' && carryWays(e.type).length > 0 && rooms.some((r) => r.furniture.some((q) => q.id === e.id)));
  // like things one after another: they share the search
  items.sort((a, b) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id));
  const out: DeliveryRow[] = [];
  let ways: Deliveries | null = null;
  for (const e of items) {
    const label = FURNITURE_DEFS[e.type].label;
    const room = rooms.find((r) => r.furniture.some((q) => q.id === e.id))!.name;
    yield `${label}, ${room}`;
    const row = (state: DeliveryState, how: CarryWay | null) => out.push({ id: e.id, label, room, levelId: e.levelId, state, how: how?.how ?? null, text: say(d, e, state, how) });
    if (e.levelId !== ground) {
      row('stairs', null);
      continue;
    }
    ways ??= deliveries(d, ground);
    const target = { ...entityRect(d, e)!, id: e.id };
    let found = best(ways, target, carryWays(e.type), /^bed/.test(e.type) || SEAT.test(e.type) ? ['finished'] : STAGES);
    // a mattress bends or comes rolled, and what it does then is not known here
    if (found.state === 'no' && /^bed/.test(e.type)) found = { state: 'tight', way: carryWays(e.type)[0]! };
    if (found.state === 'no' && SEAT.test(e.type)) {
      const f = FURNITURE_DEFS[e.type];
      const [long, short] = [Math.max(f.widthMm, f.depthMm), Math.min(f.widthMm, f.depthMm)];
      const less = (n: number) => Math.round(n * TILTED);
      const tilted: CarryWay[] = [{ how: 'tilted', longMm: long, shortMm: less(short), tallMm: f.heightMm }, { how: 'tilted', longMm: f.heightMm, shortMm: less(short), tallMm: long }];
      const t = best(ways, target, tilted, ['finished']);
      found = t.state === 'no' ? best(ways, target, carryWays(e.type), STAGES) : { state: 'tight', way: t.way };
    }
    row(found.state, found.way);
  }
  const order = Object.keys(DELIVERY_STATES) as DeliveryState[];
  return out.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || a.room.localeCompare(b.room) || a.id.localeCompare(b.id));
}
/** The whole of it at once. */
export function deliveryCheck(d: Design): DeliveryRow[] {
  const run = delivering(d);
  for (;;) {
    const r = run.next();
    if (r.done) return r.value;
  }
}

const STAGES: readonly Stage[] = ['finished', 'before-fittings', 'before-walls'];
function best(ways: Deliveries, target: Parameters<Deliveries['fit']>[0], carries: readonly CarryWay[], stages: readonly Stage[]): { state: DeliveryState; way: CarryWay | null } {
  const at = (stage: Stage): { fit: Fit; way: CarryWay } | null => {
    let tight: CarryWay | null = null;
    for (const way of carries) {
      const fit = ways.fit(target, way, stage);
      if (fit === 'yes') return { fit, way };
      if (fit === 'tight') tight ??= way;
    }
    return tight ? { fit: 'tight', way: tight } : null;
  };
  const now = at('finished');
  if (now) return { state: now.fit === 'yes' ? 'fits' : 'tight', way: now.way };
  if (stages.length === 1) return { state: 'no', way: null };
  const fittings = at('before-fittings');
  if (fittings) return { state: 'before-fittings', way: fittings.way };
  const walls = at('before-walls');
  return walls ? { state: 'before-walls', way: walls.way } : { state: 'no', way: null };
}

function say(d: Design, e: FurnitureEntity, state: DeliveryState, way: CarryWay | null): string {
  const f = FURNITURE_DEFS[e.type];
  const size = [f.widthMm, f.depthMm, f.heightMm].map((n) => formatLength(n, d.units)).join(' × ');
  const later = EQUIPMENT.test(e.type) ? ' It will have to be replaced one day: leave a way out, such as a wider door or a panel that comes off.' : ' It cannot be taken out again in one piece.';
  switch (state) {
    case 'fits':
      return `Passes ${way!.how} (library size ${size}). Measure the product in its box.`;
    case 'tight':
      if (/^bed/.test(e.type) && way) return `The bed comes in parts. A stiff mattress or box spring of ${formatLength(way.longMm, d.units)} does not make every turn, or only just; one that bends or comes rolled does.`;
      if (way!.how === 'tilted') return `Too deep for the way as a box (library size ${size}); tilted, many seats pass. Compare the diagonal depth in its data sheet with the doors.`;
      return `Passes ${way!.how} with next to nothing to spare (library size ${size}). Measure the doors and the product.`;
    case 'before-fittings':
      return `Has to come in before cabinets and fixtures are fitted.${later}`;
    case 'before-walls':
      return `Has to come in before the walls inside are built.${later}`;
    case 'no':
      return `No door or way inside takes it in one piece (library size ${size}). ${EQUIPMENT.test(e.type) ? 'Choose a smaller one or a wider door.' : 'Choose one that comes in parts, a smaller one, or a wider door.'}`;
    case 'stairs':
      return 'It goes up or down: width, turns and headroom of the stairs, or lifting it in from outside, are not checked by this program.';
  }
}
