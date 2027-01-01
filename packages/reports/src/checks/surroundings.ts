/**
 * What surrounds and serves the rooms (directive 2026-12-27, sections 10, 23, 24 and 25): room to
 * service equipment, insulation, roof and weather, light and air. It is a first look at the drawing.
 * Nothing here is an energy, moisture, drainage or HVAC calculation, and what is not designed is
 * said to be missing: it is never counted as in order.
 */
import { CLIMATE_LABELS, FURNITURE_DEFS, OPENING_DEFS, OUTDOOR_DEFS, containerLabel, formatArea, formatLength, openingFrame, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { containerJoints, containerRect, entityRect, envelope, type Rect } from '@contain3r/geometry';
import { SERVICE_MM, controlLayers, designSteelCuts, insulationSurvey, insulationWarnings, loadInputs, roofingWarnings, serviceZones, weatherproofingWarnings } from '@contain3r/engine';
import type { Facts, RoomFacts } from './facts.js';
import type { Section } from '../doc.js';

export interface Remark {
  rule: string;
  severity: 'warning' | 'missing' | 'professional' | 'info';
  area: string;
  text: string;
  ids?: string[];
  rooms?: string[];
  levelId?: string;
  key?: string;
}

/* ------------------------------------------------------------------ room to service equipment (23) */

/** Equipment that something stands in front of. Said on every run, so that no correction puts anything there. */
export function serviceRemarks(d: Design, f: Facts): Remark[] {
  const room = (id: string) => f.rooms.find((r) => r.furniture.some((e) => e.id === id) || r.devices.some((e) => e.id === id));
  return serviceZones(d).filter((z) => z.by.length).map((z) => {
    const what = z.by.map((id) => { const e = d.entities[id]!; return e.kind === 'furniture' ? FURNITURE_DEFS[e.type].label.toLowerCase() : e.kind === 'container' ? containerLabel(e) : e.kind === 'outdoor' ? OUTDOOR_DEFS[e.type].label.toLowerCase() : 'a wall'; });
    const at = room(z.id);
    const e = d.entities[z.id]!;
    // hung on a wall it is reached over low things, if its manual allows that
    const hung = e.kind === 'device' && e.type === 'tanklessHeater';
    return { rule: hung ? 'service.wall-hung' : 'service.room', severity: hung ? 'info' : 'warning', area: 'Service access', text: `${z.label}${at ? ` in ${at.name}` : ''}: less than ${formatLength(SERVICE_MM, d.units)} is free in front of it to service or replace it (${[...new Set(what)].join(', ')}).${hung ? ' Its manual decides whether it can be reached over that.' : ''}`, ids: [z.id, ...z.by.filter((id) => d.entities[id]!.kind === 'furniture')], levelId: z.levelId, key: z.id };
  });
}

/* ------------------------------------------------------------------ insulation, roof and weather (10, 25) */

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Everything the envelope of the building still needs, from what is designed and what is not. */
export function envelopeRemarks(d: Design): Remark[] {
  const boxes = Object.values(d.entities).filter((e) => e.kind === 'container');
  if (!boxes.length) return [];
  const out: Remark[] = [];
  const say = (rule: string, severity: Remark['severity'], area: string, text: string, more: Partial<Remark> = {}) => out.push({ rule, severity, area, text, ...more });

  /* insulation */
  if (!d.insulation) say('envelope.insulation-none', 'missing', 'Insulation', 'No insulation is designed. Finished sizes, ceilings and room for furniture are worked out with assumed linings, and they change when a build-up is chosen. Bare steel sweats.');
  else {
    const s = insulationSurvey(d);
    for (const w of insulationWarnings(d.insulation, s.present, s.containers.map((c) => c.id))) {
      if (w.code === 'energy-targets') continue;
      const where = w.surface ? `${w.surface.replace(/-/g, ' ')}: ` : '';
      say(`envelope.${w.code}`, w.code === 'climate' ? 'missing' : w.severity === 'warning' ? 'warning' : 'info', 'Insulation', `${(where + w.text).replace(/^./, (c) => c.toUpperCase())}`, { key: `${w.code}|${w.surface ?? ''}|${w.text}` });
    }
  }

  const breaks = controlLayers(d)?.breaks ?? [];
  if (breaks.length) say('envelope.layer-break', 'info', 'Insulation', `The walls are insulated outside the steel, but not here: ${breaks.join(', ').toLowerCase()}. At the rails between them warmth goes past the insulation, and damp can settle on the steel. A detail for the rails has to be drawn by the designer of the envelope.`);

  /* roof */
  if (!d.roofing) say('roof.none', 'missing', 'Roof', `No roof is chosen for ${count(boxes.length, 'container')}. The original steel roofs can stay, with or without a coating, or a new roof can go over them: each is a choice. What has to be known for any of them is where the water goes.`);
  else for (const w of roofingWarnings(d)) say(`roof.${w.code}`, w.code === 'uplift' ? 'professional' : w.code === 'factory-unknown' ? 'missing' : w.severity === 'warning' ? 'warning' : 'info', 'Roof', w.message, { ...(w.containerId ? { ids: [w.containerId] } : {}), key: `${w.code}|${w.message}` });

  /* water at the walls, the seams and the courtyards */
  const yards = d.levels.length ? envelope(d, d.levels[0]!.id).courtyards : [];
  if (!d.weatherproofing) {
    const cuts = designSteelCuts(d).length;
    const j = containerJoints(d).total;
    const seams = Object.entries(j).filter(([k, v]) => /^container-/.test(k) && v.lengthMm > 1).reduce((s, [, v]) => s + v.lengthMm, 0);
    say('weather.none', 'missing', 'Weatherproofing', `No waterproofing is designed: ${[...(cuts ? [`${count(cuts, 'opening or removed wall', 'openings and removed walls')} with bare cut steel`] : []), ...(seams > 1 ? [`${formatLength(seams, d.units)} of seams between containers`] : [])].join(' and ') || 'joints, edges and openings'} need flashing, sealing and corrosion protection.`);
    if (yards.length) say('weather.courtyard-drainage', 'missing', 'Weatherproofing', `${count(yards.length, 'courtyard')} enclosed by containers: rain that falls there has no way out in this design. Plan drains, an overflow and a floor lower than the doors.`);
  } else for (const w of weatherproofingWarnings(d)) say(`weather.${w.code}`, w.severity === 'warning' ? 'warning' : 'info', 'Weatherproofing', w.message, { key: `${w.code}|${w.message}` });
  if (yards.length && d.weatherproofing?.drainage?.courtyards && !d.conditions?.drainage) say('weather.outfall', 'missing', 'Weatherproofing', 'Courtyard drains are planned, but where rain water goes is not entered under Building site.');

  /* water on and under decks */
  const { onRoof, atWall } = wetDecks(d);
  const doors = (ids: readonly string[]) => (ids.length ? ` ${count(ids.length, 'door opens', 'doors open')} onto it: the sill has to stay above the water when a drain is blocked.` : '');
  for (const k of onRoof) say('weather.deck-on-roof', 'professional', 'Weatherproofing', `The ${k.name} lies on the roof of ${k.over.map((id) => containerLabel(d.entities[id] as ContainerEntity)).join(', ')} (${formatArea(k.areaMm2, d.units)}). Rain runs between its boards onto that roof: it needs waterproofing with a fall and a drain under the deck, feet that do not pierce it, and boards that lift for cleaning.${doors(k.doors)}`, { ids: [k.id, ...k.over], key: k.id });
  if (atWall.length) say('weather.deck-at-wall', 'info', 'Weatherproofing', `${count(atWall.length, 'deck or porch stands', 'decks and porches stand')} against the outside walls. A closed floor has to fall away from the wall, a boarded one needs ground below that does; where it is fixed to the steel, the joint is flashed so that no water stays behind it.`, { ids: atWall });
  return out;
}

/** Decks that rain runs through onto a container's roof, and decks that stand against an outside wall. A roof drawn over a whole deck keeps it dry. */
export function wetDecks(d: Design): { onRoof: { id: string; name: string; over: string[]; areaMm2: number; doors: string[] }[]; atWall: string[] } {
  const level = new Map(d.levels.map((l, i) => [l.id, i]));
  const all = Object.values(d.entities);
  const boxes = all.flatMap((e) => (e.kind === 'container' ? [{ id: e.id, n: level.get(e.levelId)!, r: containerRect(e) }] : []));
  const outs = all.flatMap((e) => (e.kind === 'outdoor' ? [{ e, kind: OUTDOOR_DEFS[e.type].kind, n: level.get(e.levelId)!, r: entityRect(d, e)! }] : []));
  const shared = (a: Rect, b: Rect) => Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)) * Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
  const size = (r: Rect) => (r.maxX - r.minX) * (r.maxY - r.minY);
  // a framed floor is a room's; a porch has its own roof
  const decks = outs.filter((k) => k.kind === 'deck' && k.e.type !== 'framedFloor' && k.e.type !== 'porch' && !outs.some((o) => o.kind === 'roof' && o.n === k.n && shared(o.r, k.r) > 0.95 * size(k.r)));
  const openings = all.flatMap((o) => (o.kind === 'opening' && o.hostId && OPENING_DEFS[o.type].kind === 'door' ? [o] : []));
  const near = (r: Rect, x: number, y: number, by: number) => x > r.minX - by && x < r.maxX + by && y > r.minY - by && y < r.maxY + by;
  const onRoof = decks.flatMap((k) => {
    const under = boxes.filter((b) => b.n === k.n - 1 && shared(b.r, k.r) > 0.1e6);
    if (!under.length) return [];
    const doors = openings.filter((o) => o.levelId === k.e.levelId && d.entities[o.hostId!]?.kind === 'container').filter((o) => { const f = openingFrame(d, o); return f && near(k.r, f.cx, f.cy, 300); }).map((o) => o.id);
    return [{ id: k.e.id, name: OUTDOOR_DEFS[k.e.type].label.toLowerCase(), over: under.map((b) => b.id), areaMm2: under.reduce((s, b) => s + shared(b.r, k.r), 0), doors }];
  });
  const touching = (a: Rect, b: Rect) => shared({ minX: a.minX - 50, maxX: a.maxX + 50, minY: a.minY - 50, maxY: a.maxY + 50 }, b) > 50 * 500;
  return { onRoof, atWall: decks.filter((k) => boxes.some((b) => b.n === k.n && touching(k.r, b.r))).map((k) => k.e.id) };
}

/** Outside doors that rain reaches: nothing over them, on the plan. */
export function openDoors(d: Design, f: Facts): string[] {
  const over = Object.values(d.entities).flatMap((e) => (e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'roof' ? [{ levelId: e.levelId, r: entityRect(d, e)! }] : []));
  const level = new Map(d.levels.map((l, i) => [l.id, i]));
  const above = Object.values(d.entities).flatMap((e) => (e.kind === 'container' || (e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'deck') ? [{ n: level.get(e.levelId)!, r: e.kind === 'container' ? containerRect(e) : entityRect(d, e)! }] : []));
  return f.openings.filter((o) => o.outside && o.passage && o.beyond).filter((o) => {
    const p = o.beyond!;
    const has = (r: Rect) => p.x > r.minX && p.x < r.maxX && p.y > r.minY && p.y < r.maxY;
    return !over.some((x) => x.levelId === o.o.levelId && has(x.r)) && !above.some((x) => x.n === level.get(o.o.levelId)! + 1 && has(x.r));
  }).map((o) => o.o.id);
}

/* ------------------------------------------------------------------ light and air (24) */

const SIDES = ['North', 'East', 'South', 'West'] as const;
export type Side = (typeof SIDES)[number];
export interface RoomLight {
  room: RoomFacts;
  /** windows and doors to the outdoors, whole units, mm², by the side of the plan */
  by: Readonly<Record<Side, number>>;
  totalMm2: number;
  /** of the finished floor; null when there is none */
  share: number | null;
  /** openings that let air in on two sides or more */
  cross: boolean;
}
/** Which way the top of the plan really faces, degrees clockwise from true north; null when nobody said. */
export const planFacing = (d: Design): number | null => (typeof d.conditions?.facingDeg?.value === 'number' ? d.conditions.facingDeg.value : null);
/** “Southwest”: where a side of the plan looks when the top of the plan looks to `deg` */
export function trueSide(side: Side, deg: number): string {
  const n = Math.round((((SIDES.indexOf(side) * 90 + deg) % 360) + 360) % 360 / 45) % 8;
  return ['North', 'Northeast', 'East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest'][n]!;
}
export function roomLight(d: Design, f: Facts): RoomLight[] {
  const by = new Map(loadInputs(d).map((x) => [`${x.room.levelId}|${x.room.key}`, x.outsideOpenings]));
  return f.rooms.map((r) => {
    const o = by.get(`${r.room.levelId}|${r.room.key}`) ?? { North: 0, East: 0, South: 0, West: 0 };
    const total = SIDES.reduce((s, k) => s + o[k], 0);
    return { room: r, by: o, totalMm2: total, share: r.areaMm2 > 0 ? total / r.areaMm2 : null, cross: SIDES.filter((k) => o[k] > 0).length > 1 };
  });
}
const LIVED: ReadonlySet<string> = new Set(['kitchen', 'living', 'theater']);
export function lightRemarks(d: Design, f: Facts): Remark[] {
  const out: Remark[] = [];
  const list = roomLight(d, f);
  // bedrooms without a window are a finding of their own already
  const dark = list.filter((x) => !x.totalMm2 && x.room.kind !== 'bedroom' && LIVED.has(x.room.kind));
  if (dark.length) out.push({ rule: 'light.none', severity: 'info', area: 'Light and air', text: `No window and no outside door in ${dark.map((x) => x.room.name).join(', ')}: no daylight, and no air when the power is out.`, rooms: dark.map((x) => x.room.room.key), levelId: dark[0]!.room.room.levelId });
  if (planFacing(d) === null) out.push({ rule: 'light.facing', severity: 'missing', area: 'Light and air', text: 'Which way the home faces is not entered: which windows get morning, noon and evening sun is not known, so shade cannot be planned.' });
  else {
    const west = list.filter((x) => SIDES.some((s) => x.by[s] > 0 && /West/.test(trueSide(s, planFacing(d)!))));
    if (west.length) out.push({ rule: 'light.west', severity: 'info', area: 'Light and air', text: `Windows or glass doors look west in ${west.map((x) => x.room.name).join(', ')}: low evening sun heats these rooms, and an overhang shades it little. Consider outside shades, trees or glass that lets less heat in.`, rooms: west.map((x) => x.room.room.key) });
  }
  const humid = d.insulation?.climate === 'hot-humid' || /\b(florida|fl)\b/i.test(String(d.conditions?.location?.value ?? ''));
  if (humid) out.push({ rule: 'light.humid', severity: 'info', area: 'Light and air', text: 'Hot and humid climate: shade the roof and the glass, keep damp outdoor air from reaching cold steel, and let the cooling run long enough to dry the air. Open windows bring in moisture for much of the year. The designer of the air conditioning works this out.' });
  return out;
}

/** The section of the plans: light, air and sun by room. */
export function lightSection(d: Design, f: Facts, heading: string): Section {
  const deg = planFacing(d);
  const list = roomLight(d, f);
  const name = (s: Side) => (deg === null ? `Plan ${s.toLowerCase()}` : trueSide(s, deg));
  const area = (v: number) => (v > 0 ? formatArea(v, d.units) : '—');
  const outs = openDoors(d, f).length;
  const e = d.levels.map((l) => ({ l, e: envelope(d, l.id) })).filter((x) => x.e.exposedWallMm2 > 0);
  const climate = d.insulation?.climate;
  return {
    heading,
    pageBreak: true,
    paragraphs: [
      'A first look at the drawing, not an energy, daylight, moisture or ventilation calculation. Areas are whole windows and doors with their frames; the glass and the part that opens are smaller and are in the data sheet of the product.',
      deg === null ? 'Which way the home faces is not entered (Quantities → Building site): sides are those of the plan, with north at the top of the sheet.' : `Sides are true directions: the top of the plan faces ${deg}° from north, as entered.`,
      `Outside walls: ${e.map((x) => `${d.levels.length > 1 ? `${x.l.name} ` : ''}${formatArea(x.e.exposedWallMm2, d.units)}`).join(', ')}, openings included. ${outs ? `${count(outs, 'outside door has', 'outside doors have')} nothing over ${outs === 1 ? 'it' : 'them'}: rain reaches the threshold.` : 'Every outside door has something over it.'}`,
      climate ? `Climate chosen for the moisture checks: ${CLIMATE_LABELS[climate]}.` : 'No climate is chosen: moisture in the walls is not judged.',
    ],
    table: {
      columns: [{ key: 'r', label: 'Room', kind: 'text', width: 34 }, ...SIDES.map((s) => ({ key: s, label: name(s), kind: 'text' as const, width: 14 })), { key: 't', label: 'All', kind: 'text', width: 14 }, { key: 's', label: 'Of the floor', kind: 'text', width: 12 }, { key: 'c', label: 'Air from two sides', kind: 'text', width: 16 }],
      rows: list.map((x) => [x.room.name, ...SIDES.map((s) => area(x.by[s])), x.totalMm2 ? formatArea(x.totalMm2, d.units) : 'None', x.share === null ? '—' : `${Math.round(x.share * 100)}%`, x.cross ? 'Yes, if they open' : 'No']),
    },
  };
}
