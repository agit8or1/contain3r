/**
 * Whether large furniture and equipment can come in and be taken out again (directive R2 2026-12-27, section
 * 22). The sizes are those of this program's library: a product differs, and its box is larger. So this finds
 * what will not work and what to measure; it never calls a delivery verified.
 */
import { FURNITURE_DEFS, OUTDOOR_DEFS, formatLength, levelHeightsMm, packedOf, stairUp, type Design, type FurnitureEntity, type FurnitureType, type OutdoorEntity, type PackedSize } from '@contain3r/model/v4';
import { entityRect } from '@contain3r/geometry';
import { deliveries, partsContext, type Carry, type Deliveries, type Fit, type Stage } from '@contain3r/render3d';
import { designFacts, type Facts } from './facts.js';
import { stairSpace } from './stair-space.js';

/** carried standing up only: compressors, tanks and drums */
const UPRIGHT = /^(fridge|stove|dishwasher|washer|dryer|waterHeater|hvac)$/;
/** replaced within the life of the house */
const EQUIPMENT = /^(fridge|stove|dishwasher|washer|dryer|waterHeater|hvac)$/;
const TURNED = /^(sofa|loveseat|armchair|diningTable|desk|dresser|pantry|bookshelf|vanity|bathtub|tubFreestanding|filingCab|tvStand)/;
/** large, and nothing is known here of how it is packed: some come in parts, some in one piece */
const ASK = /^(theater|shower|counter|island)/;
/** tilted through a door, a seat passes where a box of its size does not: about this much of its depth and height */
const SEAT = /^(sofa|loveseat|armchair)/;
const TILTED = 0.85;
/** a mattress, carried on edge; its frame comes in parts */
const MATTRESS_MM = 305;

export interface CarryWay extends Carry {
  how: 'upright' | 'on its side' | 'on end' | 'mattress on edge' | 'mattress on end' | 'tilted';
}
/** The ways to carry a type, or its own box when a size was entered; empty: small, or it comes in parts and is put together inside. */
export function carryWays(type: FurnitureType, own: PackedSize | null = null): CarryWay[] {
  const f = own ?? FURNITURE_DEFS[type];
  const way = (how: CarryWay['how'], a: number, b: number, tallMm: number): CarryWay => ({ how, longMm: Math.max(a, b), shortMm: Math.min(a, b), tallMm });
  const [w, dp, h] = [f.widthMm, f.depthMm, f.heightMm];
  if (!own && /^bed/.test(type)) return [way('mattress on edge', Math.max(w, dp), MATTRESS_MM, Math.min(w, dp)), way('mattress on end', Math.min(w, dp), MATTRESS_MM, Math.max(w, dp))];
  if (UPRIGHT.test(type)) return [way('upright', w, dp, h)];
  if (!own && !TURNED.test(type)) return [];
  const [long, short] = [Math.max(w, dp), Math.min(w, dp)];
  return [way('upright', w, dp, h), way('on its side', long, h, short), way('on end', short, h, long)];
}

const waysOf = (e: FurnitureEntity) => carryWays(e.type, packedOf(e));

export type DeliveryState = 'fits' | 'up' | 'lift' | 'tight' | 'before-fittings' | 'before-walls' | 'no' | 'stairs' | 'ask';
export const DELIVERY_STATES: Readonly<Record<DeliveryState, string>> = {
  no: 'Does not go in',
  lift: 'Not up the stairs in one piece',
  'before-walls': 'Only before the walls inside are built',
  'before-fittings': 'Only before cabinets and fixtures are fitted',
  tight: 'Too close to tell: measure it',
  stairs: 'On another floor without a flight up to it: not checked',
  ask: 'Not checked: how it is packed is not known',
  up: 'Goes up the stairs by the drawing: measure between the handrails',
  fits: 'Goes in, at the size of the library or the one entered',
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
  const facts = designFacts(d);
  const rooms = facts.rooms;
  const ground = d.levels[0]?.id;
  const items = Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture' && (waysOf(e).length > 0 || ASK.test(e.type)) && rooms.some((r) => r.furniture.some((q) => q.id === e.id)));
  // like things one after another: they share the search
  items.sort((a, b) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id));
  const out: DeliveryRow[] = [];
  const floors = new Map<string, Deliveries | null>();
  for (const e of items) {
    const label = FURNITURE_DEFS[e.type].label;
    const room = rooms.find((r) => r.furniture.some((q) => q.id === e.id))!.name;
    yield `${label}, ${room}`;
    const row = (state: DeliveryState, how: CarryWay | null) => out.push({ id: e.id, label, room, levelId: e.levelId, state, how: how?.how ?? null, text: say(d, e, state, how) });
    if (!waysOf(e).length) {
      row('ask', null);
      continue;
    }
    if (!floors.has(e.levelId)) floors.set(e.levelId, e.levelId === ground ? deliveries(d, ground) : upstairs(facts, e.levelId));
    const ways = floors.get(e.levelId)!;
    if (!ways) {
      row('stairs', null);
      continue;
    }
    const target = { ...entityRect(d, e)!, id: e.id };
    // a size that was entered is a stiff box: nothing is guessed about it
    const own = packedOf(e);
    const [bed, seat] = [!own && /^bed/.test(e.type), !own && SEAT.test(e.type)];
    let found = best(ways, target, waysOf(e), bed || seat ? ['finished'] : STAGES);
    // a mattress bends or comes rolled, and what it does then is not known here
    if (found.state === 'no' && bed) found = { state: 'tight', way: carryWays(e.type)[0]! };
    if (found.state === 'no' && seat) {
      const f = FURNITURE_DEFS[e.type];
      const [long, short] = [Math.max(f.widthMm, f.depthMm), Math.min(f.widthMm, f.depthMm)];
      const less = (n: number) => Math.round(n * TILTED);
      const tilted: CarryWay[] = [{ how: 'tilted', longMm: long, shortMm: less(short), tallMm: f.heightMm }, { how: 'tilted', longMm: f.heightMm, shortMm: less(short), tallMm: long }];
      const t = best(ways, target, tilted, ['finished']);
      found = t.state === 'no' ? best(ways, target, carryWays(e.type), STAGES) : { state: 'tight', way: t.way };
    }
    row(e.levelId === ground ? found.state : found.state === 'fits' ? 'up' : found.state === 'no' ? 'lift' : found.state, found.way);
  }
  const order = Object.keys(DELIVERY_STATES) as DeliveryState[];
  return out.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || a.room.localeCompare(b.room) || a.id.localeCompare(b.id));
}
const worse = (a: Fit, b: Fit): Fit => (a === 'no' || b === 'no' ? 'no' : a === 'tight' || b === 'tight' ? 'tight' : 'yes');
/** to spare on a flight before it counts as passing: hands, and a handrail that is not drawn */
const SPARE_MM = 100;
/**
 * A stiff box on a straight flight, its long side in line with it and lying on the steps: beside it, over it, and
 * over the last edge, where it is tipped level again.
 */
export function onFlight(c: Carry, s: { wideMm: number; runMm: number; riseMm: number; headMm: number | null; ceilingMm: number | null }): Fit {
  const slope = Math.atan2(s.riseMm, s.runMm);
  const over = c.tallMm / Math.cos(slope);
  const tipped = (c.longMm / 2) * Math.sin(slope) + c.tallMm * Math.cos(slope);
  const spare = Math.min(s.wideMm - c.shortMm, (s.headMm ?? Infinity) - over, (s.ceilingMm ?? Infinity) - tipped);
  return spare >= SPARE_MM ? 'yes' : spare >= 0 ? 'tight' : 'no';
}
/** From a place on an upper floor down to the open ground, over the flights that are drawn; null when none leads up there. */
function upstairs(f: Facts, levelId: string): Deliveries | null {
  const d = f.d;
  const hs = levelHeightsMm(d);
  const ctx = partsContext(d);
  const flights = Object.values(d.entities).filter((e): e is OutdoorEntity => e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'stairs').sort((a, b) => a.id.localeCompare(b.id));
  const from = (li: number): Deliveries | null => {
    if (li === 0) return deliveries(d, d.levels[0]!.id);
    const lower = d.levels[li - 1]!.id;
    const legs = flights.filter((s) => s.levelId === lower).map((s) => {
      const rect = entityRect(d, s)!;
      const up = stairUp(s.rot);
      const [runMm, wideMm] = up.x ? [rect.maxX - rect.minX, rect.maxY - rect.minY] : [rect.maxY - rect.minY, rect.maxX - rect.minX];
      const mid = { x: (rect.minX + rect.maxX) / 2, y: (rect.minY + rect.maxY) / 2 };
      const edge = (n: number) => ({ x: mid.x + up.x * n, y: mid.y + up.y * n });
      const past = edge(runMm / 2 + 200);
      const room = ctx.floorAt(d.levels[li]!.id, past.x, past.y);
      const size = { wideMm, runMm, riseMm: hs[li - 1]!, headMm: stairSpace(f, s)?.headMm ?? null, ceilingMm: room ? room.ceiling - room.floor : null };
      // an outside flight starts on the ground itself
      const outdoors = li === 1 && s.type !== 'stairsInterior';
      return { size, foot: (n: number) => edge(-runMm / 2 - n), top: deliveries(d, d.levels[li]!.id, { at: edge(runMm / 2), up, runMm, wideMm, rect }), outdoors };
    });
    if (!legs.length) return null;
    const below = legs.every((l) => l.outdoors) ? null : from(li - 1);
    return {
      fit(target, carry, stage) {
        let found: Fit = 'no';
        for (const l of legs) {
          let fit = onFlight(carry, l.size);
          if (fit !== 'no') fit = worse(fit, l.top.fit(target, carry, stage));
          if (fit !== 'no' && !l.outdoors) {
            // the box as it stands at the foot, before it goes up
            const p = l.foot(carry.longMm / 2);
            fit = below ? worse(fit, below.fit({ id: '', minX: p.x, maxX: p.x, minY: p.y, maxY: p.y }, carry, stage)) : 'no';
          }
          if (fit === 'yes') return fit;
          if (fit === 'tight') found = fit;
        }
        return found;
      },
    };
  };
  return from(d.levels.findIndex((l) => l.id === levelId));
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
  const own = packedOf(e);
  const f = own ?? FURNITURE_DEFS[e.type];
  const size = `${own ? 'the size entered,' : 'library size'} ${[f.widthMm, f.depthMm, f.heightMm].map((n) => formatLength(n, d.units)).join(' × ')}`;
  const later = EQUIPMENT.test(e.type) ? ' It will have to be replaced one day: leave a way out, such as a wider door or a panel that comes off.' : ' It cannot be taken out again in one piece.';
  switch (state) {
    case 'fits':
      return `Passes ${way!.how} (${size}). ${own ? 'Measure the doors once they are in.' : 'Measure the product in its box.'}`;
    case 'tight':
      if (!own && /^bed/.test(e.type) && way) return `The bed comes in parts. A stiff mattress or box spring of ${formatLength(way.longMm, d.units)} does not make every turn, or only just; one that bends or comes rolled does.`;
      if (way!.how === 'tilted') return `Too deep for the way as a box (${size}); tilted, many seats pass. Compare the diagonal depth in its data sheet with the doors.`;
      return `Passes ${way!.how} with next to nothing to spare (${size}). Measure the doors${own ? '' : ' and the product'}.`;
    case 'before-fittings':
      return `Has to come in before cabinets and fixtures are fitted.${later}`;
    case 'before-walls':
      return `Has to come in before the walls inside are built.${later}`;
    case 'no':
      return `No door or way inside takes it in one piece (${size}). ${EQUIPMENT.test(e.type) ? 'Choose a smaller one or a wider door.' : 'Choose one that comes in parts, a smaller one, or a wider door.'}`;
    case 'up':
      return `Passes the rooms and the flight ${way!.how} (${size}). Handrails are not drawn and take some of the width: measure between them${own ? '' : ', and the product in its box'}.`;
    case 'lift':
      return `The flight, or the way to it, does not take it in one piece (${size}). ${EQUIPMENT.test(e.type) ? 'Choose a smaller one, or plan how it is lifted in from outside, now and when it is replaced.' : 'Choose one that comes in parts, or lift it in from outside through a door or window large enough: that is not checked here.'}`;
    case 'ask':
      return `Some come in parts and some in one piece (${size} put together). Take the largest package from the data sheet and enter it: then the way in is checked.`;
    case 'stairs':
      return 'No flight is drawn up to this floor. Lifting it in from outside is not checked by this program.';
  }
}
