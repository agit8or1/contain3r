/**
 * Where the sketched cables and ducts go from one container into the next, gathered to places (directive of
 * 2027-01-01, sections 2, 47 and 65). The register of crossings beside it holds what leaves the home or goes down
 * through a floor; this is what goes through the steel sides between two containers, or past the beam over a side that
 * was taken out. Runs that come through close to each other are one place: one sleeve to agree with the engineer.
 */
import type { ContainerEntity, Design } from '@contain3r/model/v4';
import { containerRect, joinCut, sharedFace, type Pt } from '@contain3r/geometry';
import { CROSSING_NEAR } from './passage-register.js';
import { hvacPlan } from './hvac.js';
import { wireCrossings, wiringRuns } from './wiring.js';

export interface JointCrossing {
  /** kept as long as the two containers and the order of the places along their joint stay */
  id: string;
  mark: string;
  levelId: string;
  /** the two containers */
  between: [string, string];
  /** middle of the place, on the line between them */
  at: Pt;
  /** how long the piece of the joint is that the runs come through */
  widthMm: number;
  circuits: string[];
  /** ducts and refrigerant lines, by the mark of their unit */
  air: string[];
  /** both steel sides stand there; the side is out and a beam lies over it; only an opening was cut, with steel over it */
  steel: 'sides' | 'beam' | 'over-opening';
  /** nearest corner post of either container along the joint, mm */
  postMm: number;
}

export function jointCrossings(d: Design, wires = wiringRuns(d)): JointCrossing[] {
  const es = Object.values(d.entities);
  const joins = es.flatMap((e) => (e.kind === 'join' ? [e] : []));
  const air = hvacPlan(d).runs;
  const out: JointCrossing[] = [];
  for (const level of d.levels) {
    const cs = es.filter((e): e is ContainerEntity => e.kind === 'container' && e.levelId === level.id);
    const runs = [
      ...wires.filter((w) => w.levelId === level.id).map((w) => ({ pts: w.pts, circuit: w.circuit, unit: '' })),
      ...air.filter((r) => r.levelId === level.id).map((r) => ({ pts: r.pts, circuit: '', unit: r.from })),
    ];
    cs.forEach((a, i) => {
      for (const b of cs.slice(i + 1)) {
        const [ra, rb] = [containerRect(a), containerRect(b)];
        const face = sharedFace(ra, rb);
        if (!face) continue;
        const across = face.axis === 'x';
        const hits = runs.flatMap((r) => r.pts.flatMap((p, k) => {
          const q = r.pts[k - 1];
          if (!q) return [];
          const [u, v, s] = across ? [q.x, p.x, p.y] : [q.y, p.y, p.x];
          return (across ? p.y === q.y : p.x === q.x) && Math.min(u, v) < face.at && Math.max(u, v) > face.at && s >= face.from && s <= face.to ? [{ s, circuit: r.circuit, unit: r.unit }] : [];
        })).sort((x, y) => x.s - y.s);
        const places: (typeof hits)[] = [];
        for (const h of hits) {
          const last = places.at(-1);
          // all of one place fit in one piece of wall, however many follow each other closely
          if (last && h.s - last[0]!.s <= CROSSING_NEAR.shareMm) last.push(h);
          else places.push([h]);
        }
        const cut = joins.filter((j) => (j.a === a.id && j.b === b.id) || (j.a === b.id && j.b === a.id)).flatMap((j) => { const c = joinCut(a, b, j); return c ? [c] : []; });
        const ends = across ? [ra.minY, ra.maxY, rb.minY, rb.maxY] : [ra.minX, ra.maxX, rb.minX, rb.maxX];
        places.forEach((p, n) => {
          const [from, to] = [p[0]!.s, p.at(-1)!.s];
          const s = (from + to) / 2;
          const open = cut.find((c) => s >= c.from && s <= c.to);
          out.push({
            id: `joint:${[a.id, b.id].sort().join('+')}:${n + 1}`,
            mark: '',
            levelId: level.id,
            between: [a.id, b.id],
            at: across ? { x: face.at, y: s } : { x: s, y: face.at },
            widthMm: to - from,
            circuits: [...new Set(p.map((x) => x.circuit).filter(Boolean))],
            air: [...new Set(p.map((x) => x.unit).filter(Boolean))],
            steel: !open ? 'sides' : open.headMm === null ? 'beam' : 'over-opening',
            postMm: Math.min(...ends.map((e) => Math.min(Math.abs(e - from), Math.abs(e - to)))),
          });
        });
      }
    });
  }
  return out.map((x, n) => ({ ...x, mark: `J${n + 1}` }));
}

/** Circuits that go from one container into another that does not touch it: over open ground, in no wall at all. */
export function overOpenGround(d: Design, wires = wiringRuns(d)): string[] {
  const at = new Set(jointCrossings(d, wires).flatMap((x) => x.circuits.map((c) => `${x.levelId}|${c}`)));
  return [...new Set(d.levels.flatMap((l) => wireCrossings(d, l.id, wires).between.filter((c) => !at.has(`${l.id}|${c}`))))];
}
