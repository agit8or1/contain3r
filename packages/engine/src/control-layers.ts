/**
 * Where water, air, vapor and warmth are stopped, and whether that goes on from one part of the shell to the next
 * (owner's brief 2026-12-30, section 4). A wall that is right by itself leaks at its edges: this table lists the
 * build-ups that face outdoors and every kind of place where they meet, are cut or are opened.
 *
 * - entered: the design names something for it. That it works there is for its maker and the designer of the envelope.
 * - gap: as entered, nothing stops it there, or two layers work against each other.
 * - open: nobody has said, or it hangs on something this program cannot see.
 *
 * Nothing is worked out about dew points, drying or energy here: that needs the data of the products and the climate.
 */
import {
  EXPOSED_SURFACES,
  INSULATING_KINDS,
  JOINT_LABELS,
  ROOF_SYSTEM_LABELS,
  SURFACE_LABELS,
  sealMaterials,
  type Design,
  type InsulationLayer,
  type JointKind,
  type SurfaceClass,
} from '@contain3r/model/v4';
import { applicableLayers, insulationSurvey, isAirPermeable, layerName } from './insulation.js';
import { roofingSurvey } from './roofing.js';
import { assemblySchedule, type BuildUp } from './shell.js';
import { weatherproofingSurvey } from './weatherproofing.js';

export type ControlState = 'entered' | 'gap' | 'open' | 'not-applicable';
export const CONTROLS = ['water', 'air', 'vapor', 'warmth'] as const;
export type Control = (typeof CONTROLS)[number];
export const CONTROL_LABELS: Readonly<Record<Control, string>> = { water: 'Water', air: 'Air', vapor: 'Vapor and drying', warmth: 'Warmth' };
export const CONTROL_WORDS: Readonly<Record<ControlState, string>> = { entered: 'Entered', gap: 'Gap', open: 'Open', 'not-applicable': '—' };
export interface ControlCell {
  state: ControlState;
  text: string;
}
export type ControlRow = { place: string; mark?: string } & Record<Control, ControlCell>;
export interface ControlLayers {
  rows: ControlRow[];
  /** what the design does not say and someone needs to know */
  missing: string[];
  /** build-ups where the insulation changes from outside the steel to inside it */
  breaks: string[];
}

const cell = (state: ControlState, text: string): ControlCell => ({ state, text });
const NONE = cell('not-applicable', '');
const insulates = (l: InsulationLayer) => INSULATING_KINDS.has(l.kind);
const stopsAir = (l: InsulationLayer) => l.kind === 'air-water-barrier' || l.kind === 'spray-foam-closed' || l.airBarrier === true;
const named = (ls: readonly InsulationLayer[]) => ls.map(layerName).join(', ');

type Side = 'outside' | 'inside' | 'both' | 'none';
function sideOf(d: Design, b: BuildUp): Side {
  const { outside, inside } = applicableLayers(b.s, b.surface);
  const out = outside.some(insulates) || (b.surface === 'roof' && d.roofing?.insulation?.enabled === true);
  const within = inside.some(insulates);
  return out ? (within ? 'both' : 'outside') : within ? 'inside' : 'none';
}

/** an original roof that stays keeps rain out only as well as its steel and its seams do */
const roofWater = (d: Design) => (d.roofing!.system === 'factory' || Object.values(d.roofing!.roofs).some((r) => r.keep) ? cell('open', 'the original steel roof, kept: its condition and the seams between roofs decide') : cell('entered', ROOF_SYSTEM_LABELS[d.roofing!.system]));
function buildUpRow(d: Design, b: BuildUp): ControlRow {
  const { outside, inside } = applicableLayers(b.s, b.surface);
  const roof = b.surface === 'roof' && !!d.roofing;
  const awb = outside.filter((l) => l.kind === 'air-water-barrier');
  const clad = outside.some((l) => l.kind === 'siding' || l.kind === 'ventilated-cavity');
  const water = roof
    ? roofWater(d)
    : awb.length
      ? cell('entered', `${named(awb)}${outside.some((l) => l.kind === 'ventilated-cavity') ? ', drained in front' : ''}`)
      : clad
        ? cell('gap', 'cladding without a layer behind it that leads water out')
        : cell('open', 'only the container steel: its seams, holes and coating decide');
  const air = [...outside, ...inside].filter(stopsAir);
  const tight = inside.filter((l) => l.vaporClass === 'I' || l.vaporClass === 'II');
  const first = inside.find((l) => l.kind !== 'service-cavity');
  const side = sideOf(d, b);
  const vapor = tight.length
    ? cell('gap', `${named(tight)} inside the steel, which stops vapor as well: what gets between them cannot dry`)
    : first && insulates(first) && isAirPermeable(first)
      ? cell('gap', `room air reaches the steel through ${layerName(first)} and can condense there`)
      : cell('open', `${inside.length ? 'the steel stops vapor, so layers inside it dry only into the room' : 'the steel stops vapor'}${outside.length ? '; layers outside it only outward' : ''}. ${d.insulation?.climate === 'hot-humid' ? 'In a hot and humid climate damp comes mostly from outdoors and settles on what the cooling keeps cold: to be worked out for that' : 'To be worked out for the climate'}`);
  return {
    place: SURFACE_LABELS[b.surface],
    mark: b.mark,
    water,
    air: air.length ? cell('entered', named(air)) : cell('open', 'only the container steel: every cut, seam and hole has to be sealed'),
    vapor,
    warmth:
      side === 'outside' || side === 'both'
        ? cell('entered', side === 'both' ? 'insulation on both sides of the steel' : 'insulation outside the steel')
        : side === 'inside'
          ? cell('open', 'insulation inside the steel: ribs, rails and posts carry heat past it')
          : cell('gap', 'nothing that insulates'),
  };
}

const JOINT_ORDER: readonly JointKind[] = ['window', 'door', 'container-vertical', 'container-roof-seam', 'container-stack', 'roof-intersection', 'floor-intersection'];
/** joints that lie in a wall, so that insulation outside the walls runs over them */
const IN_WALL: ReadonlySet<JointKind> = new Set(['container-vertical', 'container-stack']);

const cache = new WeakMap<Design, ControlLayers | null>();
/** null without a container */
export function controlLayers(d: Design): ControlLayers | null {
  if (cache.has(d)) return cache.get(d)!;
  const out = look(d);
  cache.set(d, out);
  return out;
}
function look(d: Design): ControlLayers | null {
  if (!Object.values(d.entities).some((e) => e.kind === 'container')) return null;
  const builds = assemblySchedule(d).filter((b) => EXPOSED_SURFACES.has(b.surface));
  const rows = builds.map((b) => buildUpRow(d, b));
  const present = d.insulation ? [...insulationSurvey(d).present] : [];
  const bare = present.filter((x: SurfaceClass) => EXPOSED_SURFACES.has(x) && !builds.some((b) => b.surface === x));
  for (const x of bare) {
    const covered = x === 'roof' && d.roofing;
    rows.push({ place: SURFACE_LABELS[x], water: covered ? roofWater(d) : cell('open', 'only the container steel'), air: cell('open', 'only the container steel'), vapor: x === 'floor' ? cell('open', 'the floor boards lie on steel members as cold or warm as the air below them') : cell('gap', 'room air reaches bare steel and can condense there'), warmth: d.roofing?.insulation?.enabled && x === 'roof' ? cell('entered', 'insulation above the roof steel') : cell('gap', 'nothing that insulates') });
  }

  const wp = d.weatherproofing;
  const s = weatherproofingSurvey(d);
  const walls = builds.filter((b) => b.surface === 'exterior-wall' || b.surface === 'courtyard-wall').map((b) => sideOf(d, b));
  const over = walls.length > 0 && walls.every((x) => x === 'outside' || x === 'both');
  for (const k of JOINT_ORDER) {
    const there = k === 'window' ? s.windows.length > 0 : k === 'door' ? s.doors.length > 0 : s.joints.total[k as keyof typeof s.joints.total].lengthMm > 1;
    if (!there) continue;
    const j = wp?.joints[k];
    const mats = sealMaterials(j);
    const flashed = !!j && (!!j.flashing || !!j.membrane);
    const needsFlashing = k === 'window' || k === 'door' || k === 'roof-intersection';
    const text = mats.join(', ');
    rows.push({
      place: JOINT_LABELS[k],
      water: !wp ? cell('open', 'no weatherproofing is designed') : !mats.length ? cell('gap', 'no sealing material') : needsFlashing && !flashed ? cell('gap', `${text}, but no flashing or membrane`) : cell('entered', text),
      air: !wp ? cell('open', 'no weatherproofing is designed') : !mats.length ? cell('gap', 'no sealing material') : j!.sealant || j!.gasket || j!.membrane || j!.butylTape ? cell('entered', text) : cell('open', 'flashing alone does not stop air'),
      vapor: NONE,
      warmth: IN_WALL.has(k) && over ? cell('entered', 'the insulation outside the walls runs over it') : cell('open', k === 'window' || k === 'door' ? 'where the frame sits in the depth of the wall, and what insulates around it' : 'how the insulation meets here is not drawn'),
    });
  }
  if (s.cuts > 0)
    rows.push({
      place: 'Edges of cut steel',
      water: wp?.protection['cut-edges'] ? cell('entered', 'a coating system for cut edges') : cell(wp ? 'gap' : 'open', 'bare edges rust: no coating is entered'),
      air: NONE,
      vapor: NONE,
      warmth: cell('open', 'frames and posts left at the opening carry heat; what covers them is not drawn'),
    });

  const breaks = new Map<string, SurfaceClass>();
  if (over) for (const b of builds) if ((b.surface === 'roof' || b.surface === 'floor') && !['outside', 'both'].includes(sideOf(d, b))) breaks.set(SURFACE_LABELS[b.surface], b.surface);
  const conditions = d.conditions;
  const missing = [
    ...(!d.insulation ? ['which build-ups the walls, roof and floor have'] : []),
    ...(d.insulation && !d.insulation.climate ? ['the climate'] : []),
    ...(wp && !wp.exposure ? ['how near salt water is, which decides the coating of the steel'] : []),
    'the indoor humidity to be kept, and what takes the damp out when it is not hot enough for the cooling to run',
    ...(d.roofing && roofingSurvey(d)?.plans.some((p) => p.pitchIn12 === undefined) ? ['the slope of the roof'] : []),
    ...(!d.roofing ? ['the covering and slope of the roof'] : []),
    ...(!conditions?.drainage ? ['where rain water goes on the site'] : []),
    ...(present.includes('floor') && !wp?.protection.underbody ? ['how the steel under the floor is protected and looked at later'] : []),
    ...(builds.some((b) => [...applicableLayers(b.s, b.surface).outside, ...applicableLayers(b.s, b.surface).inside].some((l) => insulates(l) && l.rPerInch === undefined && l.rValue === undefined)) ? ['the rated values of the insulation, from the data sheets of the products'] : []),
  ];
  return { rows, missing, breaks: [...breaks.keys()] };
}
