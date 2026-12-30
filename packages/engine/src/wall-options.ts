/**
 * Ways to hold the inner lining without touching the container steel, side by side (owner's brief 2026-12-30,
 * section 2). Each way is a real insulation design put through the same survey as the one in use, so floor,
 * width and height come from one geometry. Nothing here says that a member is strong enough: heights, spans and
 * connections stay unresolved until a table or an engineer covers them, and a depth nobody has given is named,
 * with the figures then being the best case.
 */
import { freeOfShell, frontSize, furnitureFront, splitAtSteel, type CavityFraming, type Design, type InsulationDesign, type InsulationLayer, type InsulationSystem, type SurfaceClass } from '@contain3r/model/v4';
import { containerRect, containsPt, expand, wallRect } from '@contain3r/geometry';
import { insulationSurvey } from './insulation.js';
import { shellSurvey, type ShellState } from './shell.js';

export type WallOptionId = 'now' | 'own-frame' | 'own-frame-steel' | 'flat' | 'channel' | 'hybrid';
interface Member {
  framing: CavityFraming;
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
  hybrid: { label: 'Shallow walls, deep where water runs', what: 'Flat 2×4 on a second frame; studs on edge where a sink, basin or washer drains through the wall. All walls of that kind in the same container get the depth.' },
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
  /** clear depth behind the board on outer walls, least and most, mm */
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
const OUTER: readonly SurfaceClass[] = ['exterior-wall', 'courtyard-wall'];

const onWalls = (s: InsulationSystem, id: string, m: Member): InsulationSystem => ({
  ...s,
  id,
  layers: s.layers.map((l): InsulationLayer => {
    if (l.kind !== 'service-cavity' || l.framing === 'none') return l;
    const next: InsulationLayer = { ...l, framing: m.framing, thicknessMm: m.mm, held: m.held };
    // what was documented was for another member
    delete next.support;
    delete next.thermalBreak;
    return next;
  }),
});

/** the design with its wall lining on another member; ceilings and floors only lose their screws, for their depth depends on a span */
function withMember(d: InsulationDesign, pick: (surface: SurfaceClass, containerId: string | null) => Member, containerIds: readonly string[]): InsulationDesign {
  const base = freeOfShell(d);
  const systems = { ...base.systems };
  const use = (id: string | null | undefined, m: Member) => {
    const s = id ? base.systems[id] : undefined;
    if (!s) return id ?? null;
    const key = `${s.id}-${m.framing === 'wood-stud' ? 'e' : m.framing === 'steel-stud' ? 's' : m.framing === 'steel-furring' ? 'c' : 'f'}${m.mm}`.slice(-40);
    systems[key] ??= { ...onWalls(s, key, m), name: `${s.name} (${m.mm} mm)`.slice(0, 120) };
    return key;
  };
  const surfaces = { ...base.surfaces };
  for (const w of WALLS) if (w in surfaces) surfaces[w] = use(surfaces[w], pick(w, null));
  const containers: NonNullable<InsulationDesign['containers']> = {};
  for (const id of new Set([...Object.keys(base.containers ?? {}), ...containerIds])) {
    const own = { ...(base.containers?.[id] ?? {}) };
    for (const w of WALLS) {
      const m = pick(w, id);
      if (w in own) own[w] = use(own[w], m);
      else if (m !== pick(w, null) && base.surfaces[w]) own[w] = use(base.surfaces[w], m);
    }
    if (Object.keys(own).length) containers[id] = own;
  }
  // systems no surface uses any more only make the list longer
  const used = new Set([...Object.values(surfaces), ...Object.values(containers).flatMap((c) => Object.values(c))]);
  const next: InsulationDesign = { ...base, systems: Object.fromEntries(Object.entries(systems).filter(([k]) => used.has(k))), surfaces, containers };
  if (!Object.keys(containers).length) delete next.containers;
  return next;
}

function measure(doc: Design, id: WallOptionId, label: string, what: string, design: InsulationDesign, now: number | null, open: string[]): WallOption {
  const d: Design = { ...doc, insulation: design };
  const v = insulationSurvey(d);
  const s = shellSurvey(d);
  const cs = v.containers.filter((c) => c.conditioned);
  const cavities = cs.flatMap((c) => OUTER.filter((w) => v.present.has(w)).flatMap((w) => {
    const own = design.containers?.[c.id];
    const sys = design.systems[(own && w in own ? own[w] : design.surfaces[w]) ?? ''];
    return sys ? [splitAtSteel(sys.layers).inside.filter((l) => l.kind === 'service-cavity').reduce((n, l) => n + (l.thicknessMm ?? 0), 0)] : [];
  }));
  return {
    id, label, what, design,
    finishedMm2: v.finishedMm2,
    lostMm2: now === null ? 0 : now - v.finishedMm2,
    widthMm: Math.min(...cs.map((c) => c.finished.finished.W)),
    heightMm: Math.min(...cs.map((c) => c.finished.finished.H)),
    cavityMm: cavities.length ? [Math.min(...cavities), Math.max(...cavities)] : [0, 0],
    state: s?.state ?? 'not-applicable',
    failed: s?.counts.failed ?? 0,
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
  const rects = insulationSurvey(doc);
  const wet = drainWalls(doc);
  const now = measure(doc, 'now', 'As it is now', 'The insulation design in use.', ins, null, []);
  const carrier = 'the depth of the frame that carries the strips';
  const ceiling = 'the depth of a ceiling frame that spans the room';
  const gap = 'the space kept between the studs and the steel';
  const build: [Exclude<WallOptionId, 'now'>, (s: SurfaceClass, c: string | null) => Member, string[]][] = [
    ['own-frame', () => EDGE, [gap, ceiling]],
    ['own-frame-steel', () => STEEL, [gap, ceiling]],
    ['flat', () => FLAT, [carrier, ceiling]],
    ['channel', () => CHANNEL, [carrier, ceiling]],
    ['hybrid', (s, c) => (c && wet.get(c)?.has(s) ? EDGE : FLAT), [carrier, gap, ceiling]],
  ];
  const out = [now, ...build.map(([id, pick, open]) => measure(doc, id, WALL_OPTIONS[id].label, WALL_OPTIONS[id].what, withMember(ins, pick, conditioned), rects.finishedMm2, open))];
  cache.set(doc, out);
  return out;
}

/** By container: the kinds of wall a sink, basin or washer drains through. One at a framed inner wall is left out: that wall has a depth of its own. */
export function drainWalls(doc: Design): Map<string, Set<SurfaceClass>> {
  const out = new Map<string, Set<SurfaceClass>>();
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
      const v = survey.find((x) => x.id === c.id)?.surfaces.sides[side];
      if (!v) continue;
      const kinds = ([['exterior-wall', v.exterior], ['courtyard-wall', v.courtyard], ['shared-wall', v.shared], ['unconditioned-wall', v.unconditioned]] as const).filter(([, len]) => len > 0).map(([k]) => k);
      for (const k of kinds) (out.get(c.id) ?? out.set(c.id, new Set()).get(c.id)!).add(k);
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
