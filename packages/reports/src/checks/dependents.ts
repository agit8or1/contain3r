/**
 * What hangs on what in a container home (directive 2026-12-27 part 2, section 23): from the kind of a part that was
 * moved, added or taken away to every system that has to be looked at again, and from one system to the next.
 * Each system has a figure before and after where the drawing gives one, and what a person still has to look at.
 */
import { FURNITURE_DEFS, deviceDef, formatArea, formatLength, type Design, type DeviceEntity, type Entity, type FurnitureEntity } from '@contain3r/model/v4';
import { computeTakeoffV2, plumbingPlan } from '@contain3r/engine';
import { entityRect } from '@contain3r/geometry';
import { designFacts, glassMm2, type Facts } from './facts.js';
import { steelImpact } from './steel.js';
import { changedIds } from './summary.js';

export const SYSTEMS = {
  water: 'Water pipes',
  drain: 'Drains',
  vent: 'Drain vents',
  floorHoles: 'Holes through the floor',
  roofHoles: 'Holes through the roof',
  clearance: 'Free floor at fixtures and furniture',
  ways: 'Ways through the home',
  electrical: 'Outlets, switches and lights',
  hvac: 'Heating, cooling and exhaust air',
  steel: 'Container steel',
  framing: 'Studs, plates and headers',
  insulation: 'Insulation',
  lining: 'Wall and ceiling boards, paint and trim',
  flooring: 'Flooring',
  sealing: 'Sealing against rain',
  escape: 'Way out of the bedrooms in a fire',
  daylight: 'Daylight',
  air: 'Fresh air through windows',
  foundation: 'Foundation',
  roof: 'Roof and its drainage',
} as const;
export type SystemId = keyof typeof SYSTEMS;
export type PartKind = 'fixture' | 'appliance' | 'furniture' | 'airUnit' | 'device' | 'wall' | 'doorInside' | 'opening' | 'joined' | 'container' | 'outdoor';

/** the systems that touch a part of this kind directly */
export const TOUCHES: Readonly<Record<PartKind, readonly SystemId[]>> = {
  fixture: ['water', 'drain', 'clearance', 'ways', 'electrical', 'hvac', 'flooring'],
  appliance: ['water', 'drain', 'clearance', 'ways', 'electrical', 'hvac'],
  furniture: ['clearance', 'ways', 'electrical'],
  airUnit: ['hvac', 'clearance'],
  device: ['electrical'],
  wall: ['water', 'clearance', 'ways', 'electrical', 'hvac', 'framing', 'insulation', 'lining', 'flooring', 'daylight', 'escape', 'air'],
  doorInside: ['ways', 'clearance', 'electrical', 'framing', 'lining', 'flooring'],
  opening: ['steel', 'sealing', 'escape', 'daylight', 'air', 'clearance', 'ways', 'electrical', 'framing', 'insulation', 'lining'],
  joined: ['steel', 'sealing', 'ways', 'electrical', 'hvac', 'framing', 'insulation', 'lining', 'flooring', 'daylight'],
  container: ['foundation', 'roof', 'steel', 'sealing', 'water', 'drain', 'clearance', 'ways', 'electrical', 'hvac', 'framing', 'insulation', 'lining', 'flooring', 'daylight', 'escape', 'air'],
  outdoor: ['ways', 'foundation', 'roof', 'daylight'],
};
/** what a change of one system brings with it in another */
export const LEADS_TO: Readonly<Partial<Record<SystemId, readonly SystemId[]>>> = {
  drain: ['vent', 'floorHoles'],
  water: ['floorHoles'],
  vent: ['roofHoles'],
  floorHoles: ['insulation'],
  roofHoles: ['sealing', 'insulation'],
  hvac: ['electrical'],
  steel: ['foundation'],
};
/** what the program does not see: said for each system, whether it has a figure or not */
const LEFT: Readonly<Record<SystemId, string>> = {
  water: 'a plumber confirms the real route',
  drain: 'a plumber confirms the route and its fall',
  vent: 'vents are not drawn: the plumber plans them',
  floorHoles: 'in a container they go through the steel floor: keep clear of its cross members',
  roofHoles: 'vents and flues are not drawn: seal each hole and keep it clear of the roof bows',
  clearance: 'checked again by the program',
  ways: 'checked again by the program, with the doors open',
  electrical: 'devices placed by the program follow, those you placed stay',
  hvac: 'units placed by the program follow, those you placed stay',
  steel: 'an engineer designs the frame of every opening',
  framing: 'counted again in the quantities',
  insulation: 'counted again in the quantities; closed again around every hole',
  lining: 'counted again in the quantities',
  flooring: 'counted again in the quantities',
  sealing: 'flashing and sealant are needed at the new place, and where something was taken out',
  escape: 'the clear opening of the window you buy decides it',
  daylight: 'checked again by the program',
  air: 'how far a window opens depends on the product',
  foundation: 'the engineer looks at the loads again',
  roof: 'covering, slope and drainage follow the containers',
};
/** the materials of a system, by the start of their key in the takeoff */
const MATERIALS: Readonly<Partial<Record<SystemId, RegExp>>> = {
  water: /^plumbing\.supply/,
  drain: /^plumbing\.(?!supply)/,
  steel: /^(steel|container\.panel-removed)/,
  framing: /^framing\./,
  insulation: /^insulation\./,
  lining: /^(drywall|paint\.|trim\.(baseboard|casing)|tile\.)/,
  flooring: /^flooring\./,
  sealing: /^(flashing|sealant\.exterior)/,
  roof: /^(roofing|sealant\.roof|container\.skin-roof)/,
};

export interface Dependent {
  system: SystemId;
  label: string;
  /** the changed parts it hangs on, in words */
  because: string;
  /** a figure of the drawing before and after, when there is one */
  figure: { what: string; before: string; after: string } | null;
  /** quantities to buy that differ, waste included */
  materials: { label: string; unit: string; before: number; after: number }[];
  /** what it means for the owner or a professional */
  left: string;
}

const APPLIANCE = new Set(['fridge', 'stove', 'dishwasher', 'washer', 'dryer', 'waterHeater', 'hvac']);
function kindOf(d: Design, e: Entity): PartKind {
  switch (e.kind) {
    case 'container': return 'container';
    case 'wall': return 'wall';
    case 'join': return 'joined';
    case 'opening': return e.hostId !== null && d.entities[e.hostId]?.kind === 'container' ? 'opening' : 'doorInside';
    case 'device': return deviceDef(e.type).group === 'hvac' ? 'airUnit' : 'device';
    case 'furniture': return APPLIANCE.has(e.type) ? 'appliance' : FURNITURE_DEFS[e.type].category === 'bath' || /^sink/.test(e.type) ? 'fixture' : 'furniture';
    default: return 'outdoor';
  }
}
const WORDS: Readonly<Record<PartKind, readonly [string, string]>> = {
  fixture: ['fixture', 'fixtures'],
  appliance: ['appliance', 'appliances'],
  furniture: ['piece of furniture', 'pieces of furniture'],
  airUnit: ['air unit or fan', 'air units or fans'],
  device: ['electrical device', 'electrical devices'],
  wall: ['interior wall', 'interior walls'],
  doorInside: ['interior door or opening', 'interior doors or openings'],
  opening: ['door or window in the steel', 'doors or windows in the steel'],
  joined: ['wall opened between containers', 'walls opened between containers'],
  container: ['container', 'containers'],
  outdoor: ['part outdoors', 'parts outdoors'],
};

/** The systems reached from these kinds of parts, each with the kinds it hangs on; the direct ones first. */
export function reached(kinds: Iterable<PartKind>): Map<SystemId, { by: Set<PartKind>; via: SystemId | null }> {
  const out = new Map<SystemId, { by: Set<PartKind>; via: SystemId | null }>();
  for (const k of kinds) for (const s of TOUCHES[k]) out.set(s, { by: new Set([...(out.get(s)?.by ?? []), k]), via: null });
  // a Map keeps going over what is added while it is walked
  for (const [s, { by }] of out) for (const t of LEADS_TO[s] ?? []) if (!out.has(t)) out.set(t, { by: new Set(by), via: s });
  return out;
}

const parts = (d: Design, ids: Iterable<string>, other: Design): { e: Entity; kind: PartKind }[] =>
  [...ids].flatMap((id) => {
    const [from, e] = d.entities[id] ? [d, d.entities[id]!] : [other, other.entities[id]!];
    // what the program lays out again is a consequence, never the cause
    return e.kind === 'device' && e.auto ? [] : [{ e, kind: kindOf(from, e) }];
  });

type Figure = (d: Design, f: () => Facts) => string | null;
/** a figure of each system that can be read from the drawing */
const FIGURES: Readonly<Partial<Record<SystemId, readonly [what: string, value: Figure]>>> = {
  water: ['pipe as drawn', (d) => pipe(d, false)],
  drain: ['pipe as drawn', (d) => pipe(d, true)],
  steel: ['steel wall cut away', (d) => formatArea(steelImpact(d).removedMm2, d.units)],
  daylight: ['glass to the outside in rooms people live in', (d, f) => formatArea(sum(f().rooms.filter((r) => ['bedroom', 'kitchen', 'living', 'theater'].includes(r.kind)).flatMap((r) => r.openings.filter((o) => o.outside).map((o) => glassMm2(o.o)))), d.units)],
  escape: ['bedrooms with a window or door to the outside', (_, f) => { const b = f().rooms.filter((r) => r.kind === 'bedroom'); return b.length ? `${b.filter((r) => r.openings.some((o) => o.outside)).length} of ${b.length}` : null; }],
  electrical: ['devices', (d) => String(Object.values(d.entities).filter((e) => e.kind === 'device' && deviceDef(e.type).group !== 'hvac').length)],
  hvac: ['units, fans and grilles', (d) => String(Object.values(d.entities).filter((e) => e.kind === 'device' && deviceDef(e.type).group === 'hvac').length)],
};
const sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);
function pipe(d: Design, drain: boolean): string | null {
  const mm = sum(plumbingPlan(d).pipe.filter((p) => (p.system === 'drain') === drain).map((p) => p.lengthMm));
  return mm ? formatLength(Math.round(mm / 304.8) * 304.8, d.units) : null;
}

/** Every system that hangs on what differs between two designs, with figures before and after. */
export function dependents(a: Design, b: Design): Dependent[] {
  const ids = changedIds(a, b);
  const own = parts(b, ids, a);
  if (!own.length) return [];
  const n = new Map<PartKind, number>();
  for (const { kind } of own) n.set(kind, (n.get(kind) ?? 0) + 1);
  // a heater moves every pipe; a refrigerator has a water line only for its ice, which is not drawn
  const [pa, pb] = [new Set(plumbingPlan(a).fixtures.map((f) => f.id)), new Set(plumbingPlan(b).fixtures.map((f) => f.id))];
  const wet = own.some(({ e, kind }) => kind !== 'appliance' || e.kind !== 'furniture' || pa.has(e.id) || pb.has(e.id) || e.type === 'waterHeater');
  const list = reached(n.keys());
  let [fa, fb]: (Facts | undefined)[] = [];
  const [qa, qb] = [a, b].map((d) => new Map(computeTakeoffV2(d).items.map((i) => [i.itemKey, i])));
  const relaid = [...ids].map((id) => b.entities[id] ?? a.entities[id]!).filter((e): e is DeviceEntity => e.kind === 'device' && !!e.auto);
  const holes = fixturesMoved(a, b).length;
  const out: Dependent[] = [];
  for (const [system, { by, via }] of list) {
    const fig = FIGURES[system];
    const [before, after] = fig ? [fig[1](a, () => (fa ??= designFacts(a))), fig[1](b, () => (fb ??= designFacts(b)))] : [null, null];
    const materials = [...new Set([...qa!.keys(), ...qb!.keys()])].filter((k) => MATERIALS[system]?.test(k)).map((k) => {
      const i = qb!.get(k) ?? qa!.get(k)!;
      return { label: i.label, unit: String(i.unit), before: qa!.get(k)?.withWaste ?? 0, after: qb!.get(k)?.withWaste ?? 0 };
    }).filter((m) => Math.abs(m.after - m.before) >= 0.05);
    // pipes are only touched by an appliance that has some, and by a wall when they came out another way
    const moist = system === 'water' || system === 'drain' || via === 'water' || via === 'drain' || via === 'vent';
    const only = (k: PartKind) => by.size === 1 && by.has(k);
    if (moist && ((!wet && only('appliance')) || (only('wall') && before === after))) continue;
    const again = system === 'electrical' ? relaid.filter((e) => deviceDef(e.type).group !== 'hvac').length : system === 'hvac' ? relaid.filter((e) => deviceDef(e.type).group === 'hvac').length : 0;
    const why = [...by].map((k) => (n.get(k) === 1 ? `1 ${WORDS[k][0]}` : `${n.get(k)} ${WORDS[k][1]}`)).join(', ');
    out.push({
      system,
      label: SYSTEMS[system],
      because: via ? `follows from: ${SYSTEMS[via].toLowerCase()}` : why,
      figure: fig && before !== null && after !== null && (before !== '0' || after !== '0') ? { what: fig[0], before, after } : null,
      materials,
      left: `${again ? `${again} placed again; ` : ''}${system === 'floorHoles' && holes ? `at a new place for ${holes} ${WORDS.fixture[holes === 1 ? 0 : 1]}; ` : ''}${LEFT[system]}`,
    });
  }
  return out;
}

/** Fixtures that stand elsewhere: each needs its holes through the floor at the new place. */
const fixturesMoved = (a: Design, b: Design): FurnitureEntity[] =>
  parts(b, changedIds(a, b), a).flatMap(({ e, kind }) => {
    if (kind !== 'fixture' || e.kind !== 'furniture') return [];
    const was = a.entities[e.id];
    const [p, q] = [was && entityRect(a, was), entityRect(b, e)];
    return p && q && p.minX === q.minX && p.minY === q.minY ? [] : [e];
  });
