/**
 * Ways to hold the inner lining without touching the container steel, side by side (owner's brief 2026-12-30,
 * section 2). Each way is a real insulation design put through the same survey as the one in use, so floor,
 * width and height come from one geometry. Nothing here says that a member is strong enough: heights, spans and
 * connections stay unresolved until a table or an engineer covers them, and a depth nobody has given is named,
 * with the figures then being the best case.
 */
import { freeOfShell, frontSize, furnitureFront, splitAtSteel, systemForSide, withLining, type Design, type FaceLining, type FaceSide, type InsulationDesign, type SurfaceClass } from '@contain3r/model/v4';
import { containerRect, containsPt, expand, sideNames, wallRect, type Side } from '@contain3r/geometry';
import { insulationSurvey } from './insulation.js';
import { designSnapshot } from './snapshot.js';
import { atSteel, shellSurvey, type ShellState } from './shell.js';

export type WallOptionId = 'now' | 'own-frame' | 'own-frame-steel' | 'flat' | 'channel' | 'hybrid';
interface Member {
  framing: FaceLining['framing'];
  /** actual depth of the member as it stands, mm */
  mm: number;
  held: 'self-supporting' | 'framing';
}
/** actual sizes: a nominal 2×4 is 1½ × 3½ in; a 3⅝ in stud and a ⅞ in hat channel are the common steel profiles */
const EDGE: Member = { framing: 'wood-stud', mm: 89, held: 'self-supporting' };
const STEEL: Member = { framing: 'steel-stud', mm: 92, held: 'self-supporting' };
const FLAT: Member = { framing: 'wood-furring', mm: 38, held: 'framing' };
const CHANNEL: Member = { framing: 'steel-furring', mm: 22, held: 'framing' };

export const WALL_OPTIONS: Readonly<Record<Exclude<WallOptionId, 'now'>, { label: string; what: string }>> = {
  'own-frame': { label: 'Own frame, 2×4 on edge', what: 'Studs 3½ in deep that stand on the floor and are held at the top by a frame of their own.' },
  'own-frame-steel': { label: 'Own frame, 3⅝ in steel studs', what: 'The same with steel studs. They must not touch the container.' },
  flat: { label: '2×4 laid flat on a second frame', what: 'Strips 1½ in deep. The frame that carries them takes room too.' },
  channel: { label: 'Shallow steel channel on a second frame', what: 'Channel ⅞ in deep. The frame that carries it takes room too.' },
  hybrid: { label: 'Shallow walls, deep where water runs', what: 'Flat 2×4 on a second frame; studs on edge where a sink, basin or washer drains through the wall. Only that wall gets the depth.' },
};

export interface WallOption {
  id: WallOptionId;
  label: string;
  what: string;
  design: InsulationDesign;
  finishedMm2: number;
  /** floor lost against the design in use, mm²; negative = gained */
  lostMm2: number;
  /** narrowest clear width and lowest clear height of any conditioned container, mm */
  widthMm: number;
  heightMm: number;
  /** clear depth behind the board of the walls, least and most, mm */
  cavityMm: [number, number];
  state: ShellState;
  failed: number;
  unverified: number;
  /** depths nobody has given: with them the floor gets smaller than shown */
  open: string[];
}

/** drains that leave through a wall; those of toilets, showers and tubs leave through the floor */
const WALL_DRAIN = /^(sink|vanity|washer)/;
/** a thing whose back is this near to a wall stands at it, mm */
const AT_MM = 260;
const WALLS: readonly SurfaceClass[] = ['exterior-wall', 'courtyard-wall', 'shared-wall', 'unconditioned-wall'];
const WALL_KINDS = [['exterior-wall', 'exterior'], ['courtyard-wall', 'courtyard'], ['shared-wall', 'shared'], ['unconditioned-wall', 'unconditioned']] as const;

/** the design with its wall lining on another member; ceilings and floors only lose their screws, for their depth depends on a span */
function withMember(d: InsulationDesign, m: Member, deep: ReadonlyMap<string, ReadonlySet<FaceSide>> = new Map()): InsulationDesign {
  const base = freeOfShell(d);
  const systems = { ...base.systems };
  const use = (id: string | null | undefined) => {
    const s = id ? base.systems[id] : undefined;
    if (!s) return id ?? null;
    const key = `${s.id}-${{ 'wood-stud': 'e', 'steel-stud': 's', 'steel-furring': 'c', 'wood-furring': 'f', none: 'n' }[m.framing]}${m.mm}`.slice(-40);
    systems[key] ??= { ...withLining(s, lining(m)), id: key, name: `${s.name} (${m.mm} mm)`.slice(0, 120) };
    return key;
  };
  const walls = (of: Partial<Record<SurfaceClass, string | null>>) => Object.fromEntries(Object.entries(of).map(([k, v]) => [k, WALLS.includes(k as SurfaceClass) ? use(v) : v]));
  const surfaces = walls(base.surfaces);
  const containers = Object.fromEntries(Object.entries(base.containers ?? {}).map(([id, own]) => [id, walls(own)]));
  // systems no surface uses any more only make the list longer
  const used = new Set([...Object.values(surfaces), ...Object.values(containers).flatMap((c) => Object.values(c))]);
  const next: InsulationDesign = { ...base, systems: Object.fromEntries(Object.entries(systems).filter(([k]) => used.has(k))), surfaces };
  if (Object.keys(containers).length) next.containers = containers;
  delete next.faces;
  if (deep.size) next.faces = Object.fromEntries([...deep].map(([id, sides]) => [id, Object.fromEntries([...sides].map((x) => [x, lining(EDGE)]))]));
  return next;
}
const lining = (m: Member): FaceLining => ({ framing: m.framing, thicknessMm: m.mm, held: m.held });

function measure(doc: Design, id: WallOptionId, label: string, what: string, design: InsulationDesign, now: number | null, open: string[]): WallOption {
  const d: Design = { ...doc, insulation: design };
  const v = insulationSurvey(d);
  const s = shellSurvey(d);
  // by rooms: where the steel between two containers is cut away no lining takes floor
  const floor = designSnapshot(d).rooms.reduce((n, r) => n + (r.conditioned ? r.usableMm2 : 0), 0);
  const cs = v.containers.filter((c) => c.conditioned);
  const cavities = cs.flatMap((c) => {
    const e = doc.entities[c.id];
    if (e?.kind !== 'container') return [];
    return (Object.entries(sideNames(e)) as [Side, FaceSide][]).flatMap(([at, side]) => WALL_KINDS.filter(([, kind]) => c.surfaces.sides[at][kind] > 0).flatMap(([w]) => {
      const sys = systemForSide(design, c.id, side, w);
      return sys ? [splitAtSteel(sys.layers).inside.filter((l) => l.kind === 'service-cavity').reduce((n, l) => n + (l.thicknessMm ?? 0), 0)] : [];
    }));
  });
  return {
    id, label, what, design,
    finishedMm2: floor,
    lostMm2: now === null ? 0 : now - floor,
    widthMm: Math.min(...cs.map((c) => c.finished.finished.W)),
    heightMm: Math.min(...cs.map((c) => c.finished.finished.H)),
    cavityMm: cavities.length ? [Math.min(...cavities), Math.max(...cavities)] : [0, 0],
    state: s?.state ?? 'not-applicable',
    failed: s?.attachments.filter(atSteel).length ?? 0,
    unverified: s?.counts.unverified ?? 0,
    open,
  };
}

const cache = new WeakMap<Design, WallOption[]>();
/** The design in use and the ways to change it, measured alike; empty without an insulation design or a conditioned container. */
export function wallOptions(doc: Design): WallOption[] {
  const hit = cache.get(doc);
  if (hit) return hit;
  const ins = doc.insulation;
  const conditioned = Object.values(doc.entities).filter((e) => e.kind === 'container' && !ins?.unconditioned?.includes(e.id)).map((e) => e.id);
  if (!ins || !conditioned.length) return [];
  const wet = drainWalls(doc);
  const now = measure(doc, 'now', 'As it is now', 'The insulation design in use.', ins, null, []);
  const carrier = 'the depth of the frame that carries the strips';
  const ceiling = 'the depth of a ceiling frame that spans the room';
  const gap = 'the space kept between the studs and the steel';
  const boxes = 'room for boxes of outlets and switches in the shallow walls';
  const build: [Exclude<WallOptionId, 'now'>, InsulationDesign, string[]][] = [
    ['own-frame', withMember(ins, EDGE), [gap, ceiling]],
    ['own-frame-steel', withMember(ins, STEEL), [gap, ceiling]],
    ['flat', withMember(ins, FLAT), [carrier, ceiling, boxes]],
    ['channel', withMember(ins, CHANNEL), [carrier, ceiling, boxes]],
    ['hybrid', withMember(ins, FLAT, wet), [carrier, gap, ceiling, boxes]],
  ];
  const out = [now, ...build.map(([id, design, open]) => measure(doc, id, WALL_OPTIONS[id].label, WALL_OPTIONS[id].what, design, now.finishedMm2, open))];
  cache.set(doc, out);
  return out;
}

/** By container: the sides a sink, basin or washer drains through. One at a framed inner wall is left out: that wall has a depth of its own. */
export function drainWalls(doc: Design): Map<string, Set<FaceSide>> {
  const out = new Map<string, Set<FaceSide>>();
  const es = Object.values(doc.entities);
  const survey = insulationSurvey(doc).containers;
  for (const f of es) {
    if (f.kind !== 'furniture' || !WALL_DRAIN.test(f.type)) continue;
    const g = furnitureFront(f.type, f.rot);
    const back = frontSize(f.type).deepMm / 2;
    const p = { x: f.cx - g.x * back, y: f.cy - g.y * back };
    const behind = [40, 100, 180].map((k) => ({ x: p.x - g.x * k, y: p.y - g.y * k }));
    if (es.some((w) => w.kind === 'wall' && w.levelId === f.levelId && behind.some((q) => containsPt(expand(wallRect(w), 40), q)))) continue;
    for (const c of es) {
      if (c.kind !== 'container' || c.levelId !== f.levelId) continue;
      const r = containerRect(c);
      if (!containsPt(r, { x: f.cx, y: f.cy })) continue;
      const side = g.x > 0 ? 'minX' : g.x < 0 ? 'maxX' : g.y > 0 ? 'minY' : 'maxY';
      if (Math.abs((side === 'minX' || side === 'maxX' ? p.x : p.y) - r[side]) > AT_MM) continue;
      if (survey.find((x) => x.id === c.id)?.conditioned) (out.get(c.id) ?? out.set(c.id, new Set()).get(c.id)!).add(sideNames(c)[side]);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ battens glued into the corrugation */

/** one container wall as measured on the container itself, mm */
export interface CorrugationMeasure {
  /** width of the flat bottom of a valley, and its depth to the proudest rib */
  flatMm: number;
  depthMm: number;
  /** the worst dent or bulge within a batten's length */
  dentMm: number;
}
export interface BattenFit {
  fits: boolean;
  /** width of batten that lies on steel */
  bondMm: number;
  /** how far it stands out beyond the proudest rib: the only depth it adds to the wall */
  proudMm: number;
  text: string;
}
/** Whether a batten fits into a valley. Its glue is never a support here: without an approval the shell check fails it. */
export function battenFit(m: CorrugationMeasure, batten: { widthMm: number; depthMm: number }): BattenFit {
  const bondMm = Math.min(batten.widthMm, m.flatMm);
  const proudMm = batten.depthMm + m.dentMm - m.depthMm;
  if (batten.widthMm > m.flatMm) return { fits: false, bondMm, proudMm, text: 'The batten is wider than the flat of the valley.' };
  if (proudMm <= 0) return { fits: false, bondMm, proudMm, text: 'The batten does not reach past the ribs: a board on it would touch the steel.' };
  return { fits: true, bondMm, proudMm, text: 'It fits. The recess behind it is not extra room: the wall gets thicker by what stands out beyond the ribs.' };
}
