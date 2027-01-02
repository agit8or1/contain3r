/**
 * Damp air and fresh air (cost directive, section 45): how warm the inside face of the steel is in winter against the
 * dew point of the room, outdoors' dew point against a cooled steel, how much fresh air the usual standard asks for, and
 * the rooms where damp air has no way out. Steady state, one dimension, from figures entered: no drying, no ribs, no
 * hours. It finds build-ups to question and approves none.
 */
import { EXPOSED_SURFACES, INSULATING_KINDS, SURFACE_LABELS, inText, type Design, type SurfaceClass } from '@contain3r/model/v4';
import { applicableLayers, isAirPermeable, layerName, layerR } from './insulation.js';
import { INSIDE_F } from './energy-use.js';
import { hvacPlan } from './hvac.js';
import { assemblySchedule } from './shell.js';
import { designSnapshot } from './snapshot.js';

/** dew point, °F, by the Magnus formula (good to about 0.7 °F indoors) */
export function dewPointF(tempF: number, rhPct: number): number {
  const c = ((tempF - 32) * 5) / 9;
  const g = Math.log(rhPct / 100) + (17.625 * c) / (243.04 + c);
  return (((243.04 * g) / (17.625 - g)) * 9) / 5 + 32;
}
/** the humidity, %, at which air of this warmth has this dew point */
export function rhAtDew(tempF: number, dewF: number): number {
  const e = (f: number) => { const c = ((f - 32) * 5) / 9; return Math.exp((17.625 * c) / (243.04 + c)); };
  return Math.min(100, (e(dewF) / e(tempF)) * 100);
}
/** still air inside, moving air outside, h·ft²·°F/Btu */
const FILM = { inside: 0.68, outside: 0.17 } as const;

export interface SteelTemp {
  mark: string;
  surface: SurfaceClass;
  label: string;
  outsideR: number;
  insideR: number;
  /** the face that room air can reach: the steel, or the inner face of foam that sticks to it */
  face: string;
  /** °F in winter; null without the winter temperature */
  winterF: number | null;
  /** room air more humid than this condenses there, % */
  maxRhPct: number | null;
  /** °F of the steel in summer, against the dew point outdoors */
  summerF: number | null;
  state: 'dry' | 'wet' | 'open';
  text: string;
}
export interface SteelTemps { rows: SteelTemp[]; missing: string[]; dewF: number | null }
export function steelTemps(d: Design): SteelTemps {
  const f = d.energyFigures ?? {};
  const missing: string[] = [];
  if (f.coldF === undefined) missing.push('the winter design temperature outside');
  if (f.winterRh === undefined) missing.push('the humidity indoors in winter');
  const dewF = f.winterRh === undefined ? null : dewPointF(INSIDE_F.heat, f.winterRh);
  const rows: SteelTemp[] = [];
  let unknown = false;
  for (const b of assemblySchedule(d)) {
    if (!EXPOSED_SURFACES.has(b.surface)) continue;
    // what the roof design puts on top is not among these layers
    if (b.surface === 'roof' && d.roofing?.insulation?.enabled) { missing.push('the roof, whose insulation is in the roof design'); continue; }
    const { outside, inside } = applicableLayers(b.s, b.surface);
    const r = (ls: typeof outside) => ls.map((l) => layerR(l));
    const [o, i] = [r(outside), r(inside)];
    // one layer of insulation without its R-value makes the whole answer a guess
    if ([...outside, ...inside].some((l) => INSULATING_KINDS.has(l.kind) && layerR(l) === null)) { unknown = true; continue; }
    const sum = (xs: (number | null)[]) => xs.reduce<number>((t, x) => t + (x ?? 0), 0);
    const [outsideR, insideR] = [sum(o), sum(i)];
    // foam that sticks to the steel keeps room air from it: its own inner face is the first one air reaches
    const stuck = inside[0]?.kind === 'spray-foam-closed' ? (i[0] ?? 0) : 0;
    const total = FILM.outside + outsideR + insideR + FILM.inside;
    const at = (coldSideR: number, out: number, within: number) => out + (within - out) * ((FILM.outside + coldSideR) / total);
    const winterF = f.coldF === undefined ? null : at(outsideR + stuck, f.coldF, INSIDE_F.heat);
    const summerF = f.hotF === undefined ? null : at(outsideR, f.hotF, INSIDE_F.cool);
    const maxRhPct = winterF === null ? null : winterF >= INSIDE_F.heat ? 100 : rhAtDew(INSIDE_F.heat, winterF);
    const wetW = winterF !== null && dewF !== null ? winterF < dewF : null;
    const leaky = outside.length > 0 && outside.every(isAirPermeable);
    const wetS = summerF !== null && f.dampF !== undefined && leaky ? summerF < f.dampF : false;
    const first = inside.find((l) => (layerR(l) ?? 0) > 0);
    const face = stuck ? `inner face of the ${inText(layerName(inside[0]!))}` : 'steel';
    rows.push({
      mark: b.mark, surface: b.surface, label: SURFACE_LABELS[b.surface], outsideR, insideR, face, winterF, maxRhPct, summerF,
      state: wetW === true || wetS ? 'wet' : wetW === null ? 'open' : 'dry',
      text: wetW === true
        ? `Room air that reaches the ${face} condenses there${!stuck && first && isAirPermeable(first) ? `, and ${inText(layerName(first))} lets it through` : ''}. Warmer with more insulation outside the steel, or with foam that sticks to it.`
        : wetS ? 'In summer the steel is cooler than the dew point outdoors, and outdoor air reaches it through the layers outside.' : wetW === null ? 'Not known without the figures named.' : 'Above the dew point of the room on a day at the design temperature.',
    });
  }
  if (unknown) missing.push('rated R-values of the insulation');
  if (!d.insulation) missing.push('an insulation design');
  return { rows, missing, dewF };
}

/** ASHRAE 62.2-2013 and later as the US Department of Energy gives it: whole home, and each bathroom and kitchen */
export const FRESH_AIR = { perSf: 0.03, perPerson: 7.5, bathNow: 50, bathAlways: 20, kitchenNow: 100 } as const;
export const FRESH_AIR_SOURCE = { title: 'US Department of Energy, Building America, ASHRAE Standard 62.2', url: 'https://www.energy.gov/sites/default/files/2014/12/f19/ba_innovations_2014_ASHRAE%2062_2.pdf' };
export interface FreshAirNeed { floorSf: number; bedrooms: number; wholeCfm: number; baths: number; kitchens: number; /** a unit that brings fresh air in is drawn */ unit: boolean }
export function freshAirNeed(d: Design): FreshAirNeed | null {
  const rooms = designSnapshot(d).rooms;
  if (!rooms.length) return null;
  const floorSf = rooms.reduce((t, r) => t + r.usableMm2, 0) / 92903.04;
  const has = (r: (typeof rooms)[number], re: RegExp) => re.test(r.use) || re.test(r.name);
  const bedrooms = rooms.filter((r) => has(r, /bedroom/i)).length;
  return {
    floorSf, bedrooms, wholeCfm: FRESH_AIR.perSf * floorSf + FRESH_AIR.perPerson * (bedrooms + 1),
    baths: rooms.filter((r) => has(r, /^bath/i)).length, kitchens: rooms.filter((r) => has(r, /^kitchen/i)).length,
    unit: Object.values(d.entities).some((e) => e.kind === 'device' && e.type === 'freshAir'),
  };
}

export interface DampRoom { key: string; name: string; levelId: string; from: string; open: string }
/** Rooms where damp air is made or stays, and no way out of it is drawn or decided. */
export function dampRooms(d: Design): DampRoom[] {
  const h = hvacPlan(d);
  const rooms = designSnapshot(d).rooms;
  const by = new Map(rooms.map((r) => [r.key, r]));
  const out: DampRoom[] = [];
  const add = (key: string, from: string, open: string) => { const r = by.get(key); if (r && !out.some((x) => x.key === key && x.from === from)) out.push({ key, name: r.name, levelId: r.levelId, from, open }); };
  for (const u of h.unvented) add(u.roomKey, u.what === 'bathroom' ? 'Shower and bath' : 'Cooking', u.what === 'bathroom' ? 'No fan to outdoors is drawn.' : 'No hood vented outdoors is drawn.');
  for (const { room, name } of h.indirect) {
    if (room.tag.air) continue;
    const closet = /closet|wardrobe|pantry|storage/i.test(name);
    add(room.key, closet ? 'Still air at cool steel' : 'People and still air', closet ? 'Closed off from heated air: a door that lets air through, a grille, or air from a unit.' : 'No unit, no grille and nothing decided: how air comes in with the door closed is open.');
  }
  return out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
