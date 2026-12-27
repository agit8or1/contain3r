/**
 * How deep the walls, floor and ceiling of each container are finished in 3D: the same build-up as the
 * plans, schedules and checks use (engine `faceBuilds`), so a room is as wide to walk through as it is printed.
 */
import type { Design } from '@contain3r/model/v4';
import { ASSUMED_BUILD, type FaceBuild } from '@contain3r/geometry';
import { faceBuilds } from '@contain3r/engine';

type Doc = Pick<Design, 'entities'> & Partial<Design>;

/** The build-up of a container; the assumed lining without an insulation design, or for a box not in the design yet. */
export function buildsOf(doc: Doc): (containerId: string) => FaceBuild {
  if (!doc.insulation || !doc.levels) return () => ASSUMED_BUILD;
  const m = faceBuilds(doc as Design);
  return (id) => m.get(id) ?? ASSUMED_BUILD;
}
const FACES = ['minX', 'maxX', 'minY', 'maxY', 'floor', 'ceiling'] as const;
/** Containers of both designs whose build-up differs: another insulation, or a neighbour that came or went. */
export function changedBuilds(prev: Doc, doc: Doc): string[] {
  if (!prev.insulation && !doc.insulation) return [];
  const [a, b] = [buildsOf(prev), buildsOf(doc)];
  const out: string[] = [];
  for (const id in doc.entities) {
    if (doc.entities[id]!.kind !== 'container' || !prev.entities[id]) continue;
    const [x, y] = [a(id), b(id)];
    if (x !== y && FACES.some((f) => x[f] !== y[f])) out.push(id);
  }
  return out;
}
