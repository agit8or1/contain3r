/**
 * Design types of the wizard beyond one family home (owner request 2026-12-22: "wizard should have
 * all design types"): a tiny home in one container, two homes, and a home with a separate guest
 * house, office or workshop. The one-container buildings are furnished here; `mergeBuilding` puts a
 * building beside another in the same design.
 */
import { FURNITURE_DEFS } from './catalog.js';
import { SampleBuilder } from './samples.js';
import type { SpecId } from './specs.js';
import type { Entity } from './types.js';
import { BATHROOM_TYPES, SAUNA_DOOR, endRoom, roomName, type BathroomType, type BedroomType, type RoomSpec } from './wizard-rooms.js';

export const DESIGN_TYPES = {
  home: { label: 'Family home', about: 'One home with the rooms chosen below.' },
  tiny: { label: 'Tiny home or studio', about: 'One container: kitchen, bed, bathroom and, from 40′, a separate bedroom and a sitting corner.' },
  duplex: { label: 'Two homes', about: 'Two homes of the rooms chosen below, side by side with a passage between them.' },
  guest: { label: 'Home and guest house', about: 'A home, and a one-container guest house with its own kitchen and bathroom.' },
  office: { label: 'Home and separate office', about: 'A home, and a one-container office with its own half bath.' },
  workshop: { label: 'Home and workshop', about: 'A home, and a one-container workshop with double doors and workbenches.' },
} as const;
export type DesignType = keyof typeof DESIGN_TYPES;
export type SmallBuilding = 'tiny' | 'guest' | 'office' | 'workshop';

const GAP = 10;
const WALL_T = 102;
/** clear length of the bathroom at the west end */
const BATH_LEN: Readonly<Record<BathroomType, number>> = { full: 2250, shower: 2000, spa: 2950, walkIn: 3400, wet: 3150, family: 3100, sauna: 3600, openFloor: 3200, half: 2000 };
const BED_LEN = 3500;

export interface SmallInput {
  kind: SmallBuilding;
  spec: SpecId;
  /** a 20′ container: one room and a shower room */
  short: boolean;
  bed: BedroomType;
  bath: BathroomType;
}

const bathOf = (i: SmallInput): BathroomType => (i.kind === 'office' ? 'half' : i.short && i.bath !== 'half' ? 'shower' : i.bath);
/** 20′ long: beside a kitchen with a fridge stands a full bed at most, and one twin where two were wished for; the list of rooms says so */
const shortBed = (i: SmallInput) => (i.bed === 'twin' || i.bed === 'twoTwins' ? ({ type: 'bedTwin', name: 'twin' } as const) : ({ type: 'bedFull', name: 'full' } as const));

export function smallRooms(i: SmallInput): string[] {
  if (i.kind === 'workshop') return ['Workshop'];
  const bath = BATHROOM_TYPES[bathOf(i)].name;
  if (i.kind === 'office') return ['Office', bath];
  return i.short ? ['Kitchen', `Bed (${shortBed(i).name})`, bath] : ['Kitchen', 'Sitting corner', roomName({ type: i.bed }), bath];
}

/** Move the door of the cross wall just drawn to a fraction of the container's width from its north side. */
function shiftDoor(b: SampleBuilder, at: number, widthMm = 864) {
  const door = Object.values(b.d.entities).findLast((e) => e.kind === 'opening' && e.hostId !== null && b.d.entities[e.hostId]?.kind === 'wall');
  if (door?.kind === 'opening' && door.hostId !== null) {
    door.offsetMm = Math.round(2438 * at);
    door.widthMm = widthMm;
  }
}

/** A furnished one-container building centred on the origin, its door on the north side at `doorX`. */
export function smallBuilding(i: SmallInput, name: string, now: Date): { b: SampleBuilder; doorX: number } {
  const b = new SampleBuilder(name, ['Ground'], now);
  const box = 'unit';
  b.box(box, 0, i.spec, 0, 0, { tiny: 'Tiny home', guest: 'Guest house', office: 'Office', workshop: 'Workshop' }[i.kind]);
  const r = b.room(box);
  const len = r.maxX - r.minX;
  b.tag([box], i.kind === 'workshop' ? 'utility' : i.kind === 'office' ? 'office' : 'living', { tiny: 'Tiny home', guest: 'Guest house', office: 'Office', workshop: 'Workshop' }[i.kind]);

  if (i.kind === 'workshop') {
    b.opening(box, 'N', 0, 'doubleDoor');
    b.opening(box, 'E', 0, 'window');
    b.furn(box, 'counter', 0, GAP, [GAP]);
    b.furn(box, 'counter', 0, 2 * GAP + 2439, [GAP]);
    if (!i.short) {
      b.furn(box, 'bookshelf', 0, 5000, [GAP]);
      b.furn(box, 'filingCab', 0, 6000, [GAP]);
      b.furn(box, 'desk', 0, [GAP], 300);
      b.opening(box, 'N', 3800, 'window');
      b.opening(box, 'N', -3800, 'window');
    }
    return { b, doorX: 0 };
  }

  const bath = bathOf(i);
  // 20′ long: as short as its fixtures allow, so that a fridge, a range and a full bed stand in the room
  const bathLen = i.short ? 1780 : BATH_LEN[bath];
  const main = bathLen + WALL_T; // where the main room starts, from the west end
  endRoom(b, box, r.minX + bathLen + WALL_T / 2, 'W', { type: bath });
  shiftDoor(b, bath === 'sauna' ? SAUNA_DOOR : 0.47, 813); // between the vanity and the fridge
  // the open front door stands clear of the way into a sauna bathroom, whose own door is nearer that wall
  const doorX = Math.round(r.minX + main + (bath === 'sauna' && !i.short ? 1250 : 750));
  b.opening(box, 'N', doorX, 'door');

  if (i.kind === 'office') {
    b.opening(box, 'E', 0, 'window');
    b.furn(box, 'filingCab', 0, [GAP], GAP);
    b.furn(box, 'desk', 0, [GAP], 640);
    b.furn(box, 'officeChair', 0, [GAP + 762 + 150], 1100);
    b.furn(box, 'bookshelf', 0, main + 150, [GAP]);
    if (!i.short) {
      b.furn(box, 'loveseat', 0, main + 1400, [GAP]);
      b.furn(box, 'desk', 90, main + 4300, [GAP]);
      b.furn(box, 'officeChair', 0, main + 4750, [GAP + 762 + 50]);
      b.opening(box, 'N', 2200, 'largeWindow');
    }
    return { b, doorX };
  }

  if (i.short) {
    b.kitchen(box, main + 20, 'S', ['fridge', 'sink', 'stove']);
    // the bed across the end wall, its side free; the window between it and the door
    b.furn(box, shortBed(i).type, 0, [GAP], GAP);
    b.opening(box, 'N', Math.round(r.minX + main + 1800), 'window');
    return { b, doorX };
  }
  const bedroom: RoomSpec = { type: i.bed };
  endRoom(b, box, r.maxX - BED_LEN - WALL_T / 2, 'E', bedroom);
  shiftDoor(b, 0.4); // clear of the loveseat
  b.opening(box, 'E', 0, 'window');
  b.opening(box, 'N', r.maxX - 800, 'window');
  const run = b.kitchen(box, main + 150, 'S', ['fridge', 'stove', 'sink', 'dishwasher']);
  const middle = len - BED_LEN - WALL_T - main;
  // a chair where a long bathroom leaves no room for the loveseat
  const left = main + middle - (run + 100) - GAP;
  if (left >= FURNITURE_DEFS.loveseat.widthMm) b.furn(box, 'loveseat', 0, run + 100, [GAP]);
  else if (left >= FURNITURE_DEFS.armchair.widthMm) b.furn(box, 'armchair', 0, run + 100, [GAP]);
  b.opening(box, 'N', r.minX + main + middle - 1000, 'window');
  return { b, doorX };
}

/** Put the buildings of `from` into `into`, moved by (dx, dy); its ids get the prefix. Levels are matched by position. */
export function mergeBuilding(into: SampleBuilder, from: SampleBuilder, prefix: string, dx: number, dy: number) {
  const id = (x: string) => `${prefix}${x}`;
  const level = new Map(from.d.levels.map((l, i) => [l.id, into.d.levels[i]!.id]));
  for (const src of Object.values(from.d.entities)) {
    const e = structuredClone(src) as Entity;
    e.id = id(e.id);
    e.levelId = level.get(e.levelId)!;
    if (e.kind === 'opening' && e.hostId !== null) e.hostId = id(e.hostId);
    else if (e.kind === 'join') {
      e.a = id(e.a);
      e.b = id(e.b);
    } else if (e.kind === 'wall') {
      e.x1 += dx;
      e.x2 += dx;
      e.y1 += dy;
      e.y2 += dy;
    } else if ('cx' in e) {
      e.cx += dx;
      e.cy += dy;
    }
    into.d.entities[e.id] = e;
  }
  for (const [k, v] of Object.entries(from.d.spaces)) into.d.spaces[k.split('+').map(id).sort().join('+')] = v;
}
