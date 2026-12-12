/**
 * Design checks shown to the user. Geometric screening only: none of these is an engineering
 * or code approval, and "no warnings" means only that these checks found nothing.
 */
import { brokenJoins, collisions, supportCheck, type SpatialIndex } from '@contain3r/geometry';
import { containerLabel, type Design } from '@contain3r/model/v4';

export interface DesignWarning {
  code: 'overlap' | 'unsupported' | 'bearing' | 'join-broken' | 'wall-removal';
  severity: 'error' | 'warning' | 'info';
  levelId: string;
  ids: string[];
  message: string;
  engineering: boolean;
}

export function designWarnings(d: Design, index: SpatialIndex): DesignWarning[] {
  const out: DesignWarning[] = [];
  const lvlName = new Map(d.levels.map((l) => [l.id, l.name]));
  const name = (id: string) => {
    const e = d.entities[id];
    return e?.kind === 'container' ? containerLabel(e) : 'item';
  };
  for (const l of d.levels)
    for (const [a, b] of collisions(d, index, l.id))
      out.push({ code: 'overlap', severity: 'error', levelId: l.id, ids: [a, b], message: `${name(a)} and ${name(b)} overlap on ${lvlName.get(l.id)}.`, engineering: false });
  for (const s of supportCheck(d, index)) {
    const e = d.entities[s.id]!;
    if (s.status === 'unsupported')
      out.push({ code: 'unsupported', severity: 'warning', levelId: e.levelId, ids: [s.id], message: `${name(s.id)} on ${lvlName.get(e.levelId)} has corners with nothing below them (cantilever). Needs structural engineering.`, engineering: true });
    else if (s.status === 'bearing-needs-engineering')
      out.push({ code: 'bearing', severity: 'warning', levelId: e.levelId, ids: [s.id], message: `${name(s.id)} on ${lvlName.get(e.levelId)} bears on the roof of the box below, not on its corner castings. Needs structural engineering.`, engineering: true });
  }
  for (const j of brokenJoins(d))
    out.push({ code: 'join-broken', severity: 'warning', levelId: j.levelId, ids: [j.id, j.a, j.b], message: 'Combined containers no longer share a wall. Separate them or move them back together.', engineering: false });
  for (const id in d.entities) {
    const j = d.entities[id]!;
    if (j.kind === 'join' && j.status === 'preliminary-engineering')
      out.push({ code: 'wall-removal', severity: 'info', levelId: j.levelId, ids: [j.id, j.a, j.b], message: `Wall removal between ${name(j.a)} and ${name(j.b)} — preliminary. A licensed engineer must design the opening.`, engineering: true });
  }
  return out;
}
