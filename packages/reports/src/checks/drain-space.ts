/** How deep the drains hang under the home, and whether the home stands high enough for that (directive 2026-12-27, section 8). */
import { formatLength, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { faceBuilds, type PlumbingPlan } from '@contain3r/engine';
import { floorOf } from '../sheetparts.js';

export interface DrainSpace {
  /** bottom of the lowest drain below the steel frame where it leaves the home, mm */
  deepestMm: number;
  /** underside of the ground floor's containers above the ground, mm; null while the floor or ground elevation is not entered */
  spaceMm: number | null;
  /** in words, for the checks and the plans */
  text: string;
}
/** `len`: how lengths are written; the plans pass their own, so that the text and the tables beside it agree. */
export function drainSpace(d: Design, w: PlumbingPlan, len: (mm: number) => string = (mm) => formatLength(mm, d.units)): DrainSpace | null {
  const base = d.levels[0]?.id;
  const under = w.runs.filter((r) => r.system === 'drain' && r.levelId === base && r.belowMm);
  if (!under.length) return null;
  const deepestMm = Math.max(...under.map((r) => r.belowMm!.from));
  const at = (id: 'floorFt' | 'gradeFt') => (typeof d.conditions?.[id]?.value === 'number' ? (d.conditions[id]!.value as number) : null);
  const [floor, grade] = [at('floorFt'), at('gradeFt')];
  const box = Object.values(d.entities).find((e): e is ContainerEntity => e.kind === 'container' && e.levelId === base);
  const spaceMm = floor === null || grade === null || !box ? null : Math.round((floor - grade) * 304.8 - floorOf(box) - (faceBuilds(d).get(box.id)?.floor ?? 0));
  const text = `Hung right under the steel frame, the main drain reaches ${len(deepestMm)} below it where it leaves the home. ${
    spaceMm === null
      ? 'Whether there is room for it is not known: enter the elevations of the finished floor and of the ground.'
      : spaceMm < 0
        ? 'By the elevations entered, the frame itself is below the ground.'
        : spaceMm < deepestMm
          ? `By the elevations entered, the frame is ${len(spaceMm)} above level ground: part of the drain lies in the ground.`
          : `By the elevations entered, the frame is ${len(spaceMm)} above level ground: the drain hangs clear of it as far as the outside wall.`
  } The depth of the sewer or septic inlet decides the rest.`;
  return { deepestMm, spaceMm, text };
}
