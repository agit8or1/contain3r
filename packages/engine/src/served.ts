/**
 * Which floor is heated and cooled, by what is drawn (owner's directive of 2026-12-31, section 12). A container that is
 * insulated is inside the thermal envelope; that says nothing about whether a unit serves the room. The states are kept
 * apart, and they that add up to the finished floor. A door is taken as closed: air that only comes through it is not counted.
 */
import { type Design, type OpeningEntity } from '@contain3r/model/v4';
import { openingHost, openingPlacement, roomAt } from '@contain3r/geometry';
import { designSnapshot, type SnapRoom } from './snapshot.js';

export type AirState = 'direct' | 'indirect' | 'transfer' | 'exhaust' | 'unserved' | 'unheated' | 'undecided';
export const AIR_STATE_LABELS: Readonly<Record<AirState, string>> = {
  direct: 'Served directly',
  indirect: 'Served indirectly',
  transfer: 'To be served from the next room',
  exhaust: 'Exhaust only',
  unserved: 'Not served',
  unheated: 'Left unheated on purpose',
  undecided: 'Not decided',
};
export const AIR_STATE_NOTES: Readonly<Record<AirState, string>> = {
  direct: 'A heating and cooling unit or a supply grille is in the room',
  indirect: 'No unit of its own, but a return grille, or an opening without a door to a room that is served; whether that is enough is for the load calculation',
  transfer: 'Entered as the way for this room: a grille or duct that stays open with the door closed. None is drawn, and its size is for the HVAC contractor',
  exhaust: 'Entered as the way for this room, with an exhaust fan drawn in it',
  unserved: 'Inside the insulated shell, with only a closed door between it and a served room',
  unheated: 'In a container marked as not heated or cooled, or entered so for the room',
  undecided: 'No heating or cooling is drawn yet',
};
export const AIR_STATES = Object.keys(AIR_STATE_LABELS) as AirState[];

export interface ServedFloor {
  rooms: { room: SnapRoom; state: AirState }[];
  /** finished floor by state, mm²; they add up to the finished floor */
  total: Record<AirState, number>;
  byLevel: ReadonlyMap<string, Record<AirState, number>>;
  /** inside the insulated shell: all but the containers that are left unheated */
  thermalMm2: number;
}

const cache = new WeakMap<Design, ServedFloor>();
export function servedFloor(d: Design): ServedFloor {
  let s = cache.get(d);
  if (!s) cache.set(d, (s = look(d)));
  return s;
}
const none = (): Record<AirState, number> => ({ direct: 0, indirect: 0, transfer: 0, exhaust: 0, unserved: 0, unheated: 0, undecided: 0 });

function look(d: Design): ServedFloor {
  const known = designSnapshot(d).rooms;
  const raw = known.map((r) => r.room);
  const byRoom = new Map(known.map((r) => [r.room, r]));
  const at = (levelId: string, x: number, y: number) => { const r = roomAt(raw, levelId, { x, y }); return r ? byRoom.get(r)! : null; };
  const own = new Set<SnapRoom>();
  const back = new Set<SnapRoom>();
  const fans = new Set<SnapRoom>();
  const open: OpeningEntity[] = [];
  for (const e of Object.values(d.entities)) {
    if (e.kind === 'opening' && e.type === 'cutout' && e.hostId !== null) open.push(e);
    if (e.kind !== 'device') continue;
    if (e.type === 'exhaustFan') { const f = at(e.levelId, e.cx, e.cy); if (f) fans.add(f); }
    const set = e.type === 'miniSplit' || e.type === 'supplyGrille' ? own : e.type === 'returnGrille' ? back : null;
    const r = set && at(e.levelId, e.cx, e.cy);
    if (set && r) set.add(r);
  }
  // openings with nothing to close them; low ones and slots let too little through to count on
  for (const o of open) {
    const p = openingPlacement(o, openingHost(d, o));
    if (!p?.normal || o.widthMm < 600 || o.heightMm < 1900) continue;
    const [a, b] = [450, -450].map((s) => at(o.levelId, p.center.x + p.normal!.x * s, p.center.y + p.normal!.y * s)) as [SnapRoom | null, SnapRoom | null];
    if (!a || !b || a === b) continue;
    if (own.has(a)) back.add(b);
    if (own.has(b)) back.add(a);
  }
  const total = none();
  const byLevel = new Map(d.levels.map((l) => [l.id, none()]));
  const rooms = known.map((room) => {
    // what is drawn comes first; a way that was entered counts only for a room without a unit, and exhaust only with a fan
    const way = room.room.tag.air;
    const state: AirState = !room.conditioned ? 'unheated' : own.has(room) ? 'direct' : way === 'none' ? 'unheated' : !own.size ? 'undecided' : back.has(room) ? 'indirect' : way === 'transfer' ? 'transfer' : way === 'exhaust' && fans.has(room) ? 'exhaust' : 'unserved';
    total[state] += room.usableMm2;
    const floor = byLevel.get(room.levelId);
    if (floor) floor[state] += room.usableMm2;
    return { room, state };
  });
  return { rooms, total, byLevel, thermalMm2: known.reduce((n, r) => n + (r.conditioned ? r.usableMm2 : 0), 0) };
}
