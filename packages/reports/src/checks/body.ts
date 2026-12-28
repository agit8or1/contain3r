/**
 * Whether the home fits the people who live in it (directive 2026-12-27 part 2, section 29): head under doors,
 * stairs and ceilings, shoulders through doors and halls, length of the bed, both sides of a bed for two. Looked at
 * only when their size was entered. The room to spare is a planning value of this program, not a rule of a code.
 */
import { FURNITURE_DEFS, OPENING_DEFS, formatLength, furnitureFront, type Design, type OutdoorEntity } from '@contain3r/model/v4';
import { entityRect } from '@contain3r/geometry';
import { clearThrough, edges, freeBefore, type AccessRemark } from './accessible.js';
import type { Facts } from './facts.js';
import { stairSpace } from './stair-space.js';

/** above the head, walking */
export const HEAD_MM = 50;
/** beside the shoulders, both sides together: arms swing, things are carried */
export const ELBOW_MM = 100;
/** a bed is this much longer than who sleeps in it */
export const BED_MORE_MM = 100;
/** to get in and make the bed */
export const BED_SIDE_MM = 610;
const FOR_TWO = /^bed(Queen|King|Double|Full)/;

export function bodyRemarks(d: Design, f: Facts): AccessRemark[] {
  const b = d.body;
  if (!b) return [];
  const len = (mm: number) => formatLength(mm, d.units);
  const out: AccessRemark[] = [];
  const source = { title: 'The size you entered, with room to spare', verified: false, status: 'A planning value of this program, not a rule of a building code' };
  const say = (rule: string, text: string, what: string, mm: number, need: number, more: Partial<AccessRemark>) =>
    out.push({ rule: `body.${rule}`, severity: 'warning', area: 'Size of the people', text, source, measured: { what, mm: Math.round(mm), requiredMm: Math.round(need), shortMm: Math.round(need - mm), method: 'Measured in the drawing' }, ...more });
  const places = (o: Facts['openings'][number]) => f.rooms.filter((r) => r.openings.includes(o)).map((r) => r.name).join(' and ');

  if (b.tallMm) {
    const need = b.tallMm + HEAD_MM;
    for (const o of f.openings) if (o.passage && o.o.sillMm + o.o.heightMm < need) say('door-head', `The ${OPENING_DEFS[o.o.type].label.toLowerCase()} of ${places(o)} is ${len(o.o.sillMm + o.o.heightMm)} high: the tallest person has to stoop.`, 'Height of the opening', o.o.sillMm + o.o.heightMm, need, { ids: [o.o.id], levelId: o.o.levelId });
    for (const r of f.rooms) if (r.ceilingMm < need) say('ceiling', `${r.name}: the ceiling is at ${len(r.ceilingMm)}, too low for the tallest person.`, 'Finished ceiling height', r.ceilingMm, need, { key: r.room.key, rooms: [r.room.key], levelId: r.room.levelId });
    for (const s of Object.values(d.entities).filter((e): e is OutdoorEntity => e.kind === 'outdoor')) {
      const head = stairSpace(f, s)?.headMm ?? null;
      if (head !== null && head < need) say('stair-head', `Over the stairs there is ${len(head)}: the tallest person hits their head.`, 'Headroom over the stairs', head, need, { ids: [s.id], levelId: s.levelId });
    }
    for (const r of f.rooms.filter((q) => q.sleeps)) {
      const beds = r.furniture.filter((e) => /^(bed|bunk)/.test(e.type));
      const long = Math.max(0, ...beds.map((e) => Math.max(FURNITURE_DEFS[e.type].widthMm, FURNITURE_DEFS[e.type].depthMm)));
      if (beds.length && long < b.tallMm + BED_MORE_MM) say('bed-length', `${r.name}: the longest bed is ${len(long)}, short for the tallest person. It is fine if someone else sleeps here.`, 'Length of the bed', long, b.tallMm + BED_MORE_MM, { severity: 'info', ids: beds.map((e) => e.id), key: r.room.key, rooms: [r.room.key], levelId: r.room.levelId });
    }
  }
  if (b.shoulderMm) {
    const need = b.shoulderMm + ELBOW_MM;
    for (const o of f.openings) {
      if (!o.passage || o.o.hostId === null) continue;
      const mm = clearThrough(o.o.type, o.o.widthMm);
      if (mm < need) say('door', `The ${OPENING_DEFS[o.o.type].label.toLowerCase()} of ${places(o)} leaves about ${len(mm)} to pass: tight for the widest person.`, 'Clear width, estimated', mm, need, { ids: [o.o.id], levelId: o.o.levelId });
    }
    for (const r of f.rooms) for (const [i, h] of r.halls.entries()) if (h.widthMm < need) say('hall', `The hall in ${r.name} is ${len(h.widthMm)} wide at its narrowest: tight for the widest person.`, 'Narrowest clear width', h.widthMm, need, { key: `${r.room.key}|${i}`, rooms: [r.room.key], levelId: r.room.levelId });
  }
  if (b.bothSides)
    for (const r of f.rooms) for (const e of r.furniture.filter((x) => FOR_TWO.test(x.type))) {
      const q = furnitureFront(e.type, e.rot);
      const things = [...edges(r.finished?.rects ?? []), ...r.furniture.filter((x) => x !== e && x.type !== 'nightstand').map((x) => entityRect(d, x)!)];
      const free = ([1, -1] as const).map((s) => freeBefore(entityRect(d, e)!, { x: q.y * s, y: q.x * s }, things));
      const mm = Math.min(...free);
      if (mm < BED_SIDE_MM) say('bed-sides', `${r.name}: one side of the ${FURNITURE_DEFS[e.type].label.toLowerCase()} has ${len(Math.max(0, mm))} free: whoever sleeps there climbs over the other.`, 'Free floor beside the bed', Math.max(0, mm), BED_SIDE_MM, { ids: [e.id], rooms: [r.room.key], levelId: r.room.levelId });
    }
  return out;
}
