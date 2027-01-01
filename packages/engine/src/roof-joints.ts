/**
 * Every place where the steel roof of one container meets another, or the wall of a taller or upper one (directive of
 * 2027-01-01, section 20). Two roofs that touch are two roofs: nothing here says that one is tight. Measured on the
 * drawing; what closes a joint is only said when it was entered under Weatherproofing, or when a new roof covers it.
 */
import { keepsRoof, ROOF_SYSTEM_LABELS, containerDims, sealMaterials, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { containerRect, roofSurvey, type Pt, type RoofEdge } from '@contain3r/geometry';
import { roofingSurvey } from './roofing.js';

export const ROOF_JOINT_KINDS = {
  side: 'Side by side',
  end: 'End to end',
  tee: 'End of one against the side of the other',
  wall: 'Roof against a wall',
} as const;
export type RoofJointKind = keyof typeof ROOF_JOINT_KINDS;

export interface RoofJoint {
  /** the two containers and how they meet; it stays when something else moves */
  id: string;
  mark: string;
  kind: RoofJointKind;
  levelId: string;
  between: [string, string];
  lengthMm: number;
  /** between the steel of the two as drawn */
  gapMm: number;
  /** the second stands this much higher; 0 between two roofs of one height */
  stepMm: number;
  /** the ends of the two containers are not in line */
  offset: boolean;
  /** one end of the joint runs out over a closed courtyard */
  atCourtyard: boolean;
  /** rain of a roof beside it runs to this joint; null: nobody has seen or chosen which way it runs */
  takesWater: boolean | null;
  /** what closes it: materials entered, a new roof over it, or null */
  closed: string | null;
}
export interface RoofJoints {
  joints: RoofJoint[];
  /** points where three or more containers meet: the hardest place to make tight */
  corners: { at: Pt; levelId: string; containers: string[] }[];
}
/** growth of steel, per degree Fahrenheit */
const STEEL_PER_F = 6.5e-6;
/** how much steel of this length grows or shrinks when it gets so many degrees warmer or colder, mm */
export const steelMoves = (lengthMm: number, degF = 100) => lengthMm * STEEL_PER_F * degF;
const NEAR = 100;

export function roofJoints(d: Design): RoofJoints {
  const parts = roofSurvey(d).parts;
  const box = (id: string) => d.entities[id] as ContainerEntity;
  const plans = new Map(roofingSurvey(d)?.plans.map((p) => [p.part.containerId, p]) ?? []);
  const rf = d.roofing;
  const over = rf && rf.system !== 'factory' && rf.system !== 'container-upgrade' ? `under the new roof: ${ROOF_SYSTEM_LABELS[rf.system].toLowerCase()}` : null;
  const closing = (wall: boolean, kept: boolean) => {
    const seal = d.weatherproofing?.joints[wall ? 'roof-intersection' : 'container-roof-seam'];
    const with_ = seal ? sealMaterials(seal) : [];
    return with_.length ? with_.join(', ').toLowerCase() : wall || kept ? null : over;
  };
  const ends = (e: RoofEdge): Pt[] => [e.from, e.to].map((s) => (e.side === 'minX' || e.side === 'maxX' ? { x: e.at, y: s } : { x: s, y: e.at }));
  const found = new Map<string, RoofJoint>();
  const tops = new Map(parts.map((p) => [p.containerId, p.topMm]));
  const yards = parts.flatMap((p) => p.edges.filter((e) => e.against === 'courtyard').flatMap((e) => ends(e).map((q) => ({ q, levelId: p.levelId }))));
  for (const p of parts) {
    for (const e of p.edges) {
      if (!e.neighbourId || (e.against !== 'roof' && e.against !== 'wall')) continue;
      const [a, b] = [box(p.containerId), box(e.neighbourId)];
      const upright = e.side === 'minX' || e.side === 'maxX';
      // along the long side of a container when the edge runs the way the container does
      const long = (c: ContainerEntity) => (c.rot === 90 || c.rot === 270) === upright;
      const wall = e.against === 'wall';
      const kind: RoofJointKind = wall ? 'wall' : long(a) && long(b) ? 'side' : !long(a) && !long(b) ? 'end' : 'tee';
      const [ra, rb] = [containerRect(a), containerRect(b)];
      const span = (r: typeof ra): [number, number] => (upright ? [r.minY, r.maxY] : [r.minX, r.maxX]);
      const way = plans.get(a.id);
      const takes = !way || (way.factory && way.auto) ? null : way.low === e.side;
      const id = `roofjoint:${wall ? `${a.id}>${b.id}` : [a.id, b.id].sort().join('+')}:${upright ? 'x' : 'y'}`;
      const had = found.get(id);
      if (had) {
        // the same seam from the other roof, or a further piece of it
        if (had.between[0] === a.id) had.lengthMm += e.lengthMm;
        had.takesWater = had.takesWater === true || takes === true ? true : had.takesWater === null || takes === null ? null : false;
        continue;
      }
      found.set(id, {
        id, mark: '', kind, levelId: p.levelId, between: [a.id, b.id], lengthMm: e.lengthMm,
        gapMm: wall && a.levelId !== b.levelId ? 0 : Math.round(upright ? Math.max(0, rb.minX - ra.maxX, ra.minX - rb.maxX) : Math.max(0, rb.minY - ra.maxY, ra.minY - rb.maxY)),
        stepMm: !wall ? 0 : Math.round((a.levelId === b.levelId ? (tops.get(b.id) ?? p.topMm) : p.topMm + containerDims(b).heightMm) - p.topMm),
        offset: kind !== 'tee' && !wall && span(ra).some((v, i) => Math.abs(v - span(rb)[i]!) > NEAR),
        atCourtyard: ends(e).some((q) => yards.some((y) => y.levelId === p.levelId && Math.hypot(y.q.x - q.x, y.q.y - q.y) < NEAR)),
        takesWater: takes,
        closed: closing(wall, [a.id, b.id].some((c) => !!rf && keepsRoof(rf, c))),
      });
    }
  }
  const joints = [...found.values()].map((j, n) => ({ ...j, mark: `RJ${n + 1}` }));
  const corners: RoofJoints['corners'] = [];
  for (const p of parts)
    for (const e of p.edges) {
      if (e.against !== 'roof') continue;
      for (const q of ends(e)) {
        if (corners.some((c) => c.levelId === p.levelId && Math.hypot(c.at.x - q.x, c.at.y - q.y) < NEAR)) continue;
        const here = parts.filter((o) => { const r = containerRect(box(o.containerId)); return o.levelId === p.levelId && q.x > r.minX - NEAR && q.x < r.maxX + NEAR && q.y > r.minY - NEAR && q.y < r.maxY + NEAR; }).map((o) => o.containerId);
        if (here.length > 2) corners.push({ at: q, levelId: p.levelId, containers: here });
      }
    }
  return { joints, corners };
}
