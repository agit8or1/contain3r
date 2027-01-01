/**
 * One set of heights for the foundation and the drains (cost directive, sections 39 and 40): floor, frame, top of the
 * foundation, ground, drain, inlet, flood water. All of them from the same entries, so that no page has its own. And what
 * the floor would have to be for the drains to run: worked out, not a design. Heights of the pipes are for planning.
 */
import { DRAIN_SLOPE, faceBuilds, plumbingPlan, supportPlan, type PlumbingPlan } from '@contain3r/engine';
import { joinCut } from '@contain3r/geometry';
import type { ContainerEntity, Design, JoinEntity } from '@contain3r/model/v4';
import { floorOf } from '../sheetparts.js';
import { drainSpace } from './drain-space.js';

const FT = 304.8;
export interface HeightRow {
  id: 'floor' | 'frame' | 'grade' | 'drain' | 'inlet' | 'needed' | 'flood';
  label: string;
  /** above the finished floor, mm; negative below it */
  mm: number | null;
  /** as an elevation, where the floor has one */
  elevationFt: number | null;
  from: string;
}
export interface FloorNeed { id: 'run' | 'run-eighth' | 'clear'; label: string; /** lowest finished floor for it */ floorFt: number; /** above the floor entered; 0 or less: it is so now */ raiseMm: number | null }
export interface Heights { rows: HeightRow[]; needs: FloorNeed[]; /** every foot the drain gets shorter lifts its end by this, mm */ perFootMm: number; missing: string[] }

export function heights(d: Design, w: PlumbingPlan = plumbingPlan(d)): Heights | null {
  const box = Object.values(d.entities).find((e): e is ContainerEntity => e.kind === 'container' && e.levelId === d.levels[0]?.id);
  if (!box) return null;
  const n = (id: 'floorFt' | 'gradeFt' | 'sewerFt' | 'sewerAwayFt' | 'floodFt') => (typeof d.conditions?.[id]?.value === 'number' ? (d.conditions[id]!.value as number) : null);
  const [floor, grade, inlet, away, flood] = [n('floorFt'), n('gradeFt'), n('sewerFt'), n('sewerAwayFt'), n('floodFt')];
  const frame = floorOf(box) + (faceBuilds(d).get(box.id)?.floor ?? 0);
  const deepest = drainSpace(d, w)?.deepestMm ?? null;
  const rel = (ft: number | null) => (ft === null || floor === null ? null : (ft - floor) * FT);
  const row = (id: HeightRow['id'], label: string, mm: number | null, from: string): HeightRow => ({ id, label, mm, elevationFt: mm === null || floor === null ? null : floor + mm / FT, from });
  const need = away === null ? null : away * FT * DRAIN_SLOPE;
  const rows = [
    row('floor', 'Finished floor', 0, floor === null ? 'its elevation is not entered' : 'entered'),
    row('frame', 'Underside of the steel frame, top of the foundation', -frame, 'container and floor build-up'),
    row('grade', 'Ground at the home', rel(grade), grade === null ? 'not entered' : 'entered'),
    ...(deepest === null ? [] : [
      row('drain', 'Bottom of the main drain where it leaves the home', -frame - deepest, 'hung right under the frame, at 1/4 in per foot'),
      row('needed', 'Bottom of the drain when it reaches the inlet', need === null ? null : -frame - deepest - need, need === null ? 'length of the pipe outdoors not entered' : 'at 1/4 in per foot outdoors'),
      row('inlet', 'Bottom of the sewer or septic inlet', rel(inlet), inlet === null ? 'not entered' : 'entered'),
    ]),
    ...(flood === null ? [] : [row('flood', 'Design flood', rel(flood), 'entered')]),
  ];
  const needs: FloorNeed[] = [];
  const put = (id: FloorNeed['id'], label: string, floorFt: number) => void needs.push({ id, label, floorFt, raiseMm: floor === null ? null : (floorFt - floor) * FT });
  if (deepest !== null && inlet !== null && away !== null) {
    put('run', 'Waste runs to the inlet by itself at 1/4 in per foot', inlet + (frame + deepest + away * FT * DRAIN_SLOPE) / FT);
    put('run-eighth', 'The same with 1/8 in per foot outdoors, if the building department accepts that for a pipe this large', inlet + (frame + deepest + (away * FT * DRAIN_SLOPE) / 2) / FT);
  }
  if (deepest !== null && grade !== null) put('clear', 'The whole drain hangs above the ground under the home, and can be reached', grade + (frame + deepest) / FT);
  return {
    rows, needs, perFootMm: FT * DRAIN_SLOPE,
    missing: [...(floor === null ? ['finished floor elevation'] : []), ...(grade === null ? ['ground elevation'] : []), ...(deepest !== null && inlet === null ? ['elevation of the sewer or septic inlet'] : []), ...(deepest !== null && away === null ? ['length of the pipe to it'] : [])],
  };
}

const removals = (d: Design) =>
  Object.values(d.entities).filter((e): e is JoinEntity => e.kind === 'join').sort((a, b) => (a.id < b.id ? -1 : 1)).flatMap((j) => {
    const [a, b] = [d.entities[j.a], d.entities[j.b]];
    const cut = a?.kind === 'container' && b?.kind === 'container' && a.levelId === d.levels[0]?.id ? joinCut(a, b, j) : null;
    return cut ? [{ j, cut, ends: [cut.from, cut.to].map((v) => (cut.axis === 'x' ? { x: cut.at, y: v } : { x: v, y: cut.at })) }] : [];
  });
export interface PostPlace { mark: string; x: number; y: number; joins: string[] }
/** Where beams over removed walls of the ground floor end, and no support stands yet: posts there need one of their own. */
export function postPlaces(d: Design): PostPlace[] {
  const known = supportPlan(d).points;
  const out: PostPlace[] = [];
  for (const { j, ends } of removals(d))
    for (const p of ends) {
      if (known.some((k) => Math.hypot(k.x - p.x, k.y - p.y) < 400)) continue;
      const near = out.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 400);
      if (near) near.joins.push(j.id);
      else out.push({ mark: '', ...p, joins: [j.id] });
    }
  return out.sort((p, q) => p.y - q.y || p.x - q.x).map((p, i) => ({ ...p, mark: `P${i + 1}` }));
}

export interface SupportClasses {
  preliminary: number;
  provisional: number;
  engineered: number | null;
  /** ground floor walls taken out between containers, and the longest of them, mm */
  removed: number;
  longestMm: number;
  /** counted supports that the end of a removed wall rests on: they carry more than the others */
  loaded: string[];
}
/** Three numbers that are never added up: counted under the containers, needed by what is cut, and designed by an engineer. */
export function supportClasses(d: Design): SupportClasses {
  const p = supportPlan(d);
  const cuts = removals(d);
  const ends = cuts.flatMap((c) => c.ends);
  return {
    preliminary: p.points.length,
    provisional: postPlaces(d).length,
    engineered: p.basis === 'documented' ? p.points.length + p.unplaced : null,
    removed: cuts.length,
    longestMm: Math.max(0, ...cuts.map((c) => c.cut.to - c.cut.from)),
    loaded: p.points.filter((k) => ends.some((e) => Math.hypot(e.x - k.x, e.y - k.y) < 400)).map((k) => k.mark),
  };
}
/** The same in words, for the plans and the comparison of foundations. */
export function supportText(d: Design, len: (mm: number) => string): string[] {
  const s = supportClasses(d);
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;
  return [
    `Preliminary: ${n(s.preliminary, 'support')} counted under the containers as drawn. That many is not shown to be enough.`,
    !s.removed
      ? 'Provisional: none, no wall between ground floor containers is taken out.'
      : `Provisional: ${n(s.removed, 'wall')} between ground floor containers ${s.removed === 1 ? 'is' : 'are'} taken out, the longest over ${len(s.longestMm)}. ${s.provisional ? `${n(s.provisional, 'end')} of the beams there ${s.provisional === 1 ? 'stands' : 'stand'} where no support is: marked P on the plan, neither counted nor priced. ` : ''}${s.loaded.length ? `${s.loaded.join(', ')} ${s.loaded.length === 1 ? 'carries' : 'carry'} the end of such a beam and more load than the others. ` : ''}A column under a beam between its ends needs one more support each: whether and where, the engineer says.`,
    s.engineered === null ? 'Engineered: none. No engineer’s foundation design is on record.' : `Engineered: ${n(s.engineered, 'support')}, by the document on record.`,
  ];
}
