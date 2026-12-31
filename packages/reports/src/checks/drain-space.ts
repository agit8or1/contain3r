/** How deep the drains hang under the home, and whether the home stands high enough for that (directive 2026-12-27, section 8). */
import { formatLength, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { DRAIN_SLOPE, faceBuilds, type PlumbingPlan } from '@contain3r/engine';
import { floorOf } from '../sheetparts.js';

export interface DrainSpace {
  /** bottom of the lowest drain below the steel frame where it leaves the home, mm */
  deepestMm: number;
  /** underside of the ground floor's containers above the ground, mm; null while the floor or ground elevation is not entered */
  spaceMm: number | null;
  /** pipe outdoors to the sewer or septic inlet: the fall there is and the fall it needs at the usual slope, mm; null while an elevation or the length is not entered */
  outside: { fallMm: number; needMm: number } | null;
  /** in words, for the checks and the plans */
  text: string;
}
/** `len`: how lengths are written; the plans pass their own, so that the text and the tables beside it agree. */
export function drainSpace(d: Design, w: PlumbingPlan, len: (mm: number) => string = (mm) => formatLength(mm, d.units)): DrainSpace | null {
  const base = d.levels[0]?.id;
  const under = w.runs.filter((r) => r.system === 'drain' && r.levelId === base && r.belowMm);
  if (!under.length) return null;
  const deepestMm = Math.max(...under.map((r) => r.belowMm!.from));
  const at = (id: 'floorFt' | 'gradeFt' | 'sewerFt' | 'sewerAwayFt') => (typeof d.conditions?.[id]?.value === 'number' ? (d.conditions[id]!.value as number) : null);
  const [floor, grade] = [at('floorFt'), at('gradeFt')];
  const box = Object.values(d.entities).find((e): e is ContainerEntity => e.kind === 'container' && e.levelId === base);
  const spaceMm = floor === null || grade === null || !box ? null : Math.round((floor - grade) * 304.8 - floorOf(box) - (faceBuilds(d).get(box.id)?.floor ?? 0));
  const [sewer, away] = [at('sewerFt'), at('sewerAwayFt')];
  // from the bottom of the drain where it leaves the home
  const outside = spaceMm === null || grade === null || sewer === null || away === null ? null : { fallMm: Math.round((grade - sewer) * 304.8 + spaceMm - deepestMm), needMm: Math.round(away * 304.8 * DRAIN_SLOPE) };
  const text = `Hung right under the steel frame, the main drain reaches ${len(deepestMm)} below it where it leaves the home. ${
    spaceMm === null
      ? 'Whether there is room for it is not known: enter the elevations of the finished floor and of the ground.'
      : spaceMm < 0
        ? 'By the elevations entered, the frame itself is below the ground.'
        : spaceMm < deepestMm
          ? `By the elevations entered, the frame is ${len(spaceMm)} above level ground: part of the drain lies in the ground.`
          : `By the elevations entered, the frame is ${len(spaceMm)} above level ground: the drain hangs clear of it as far as the outside wall.`
  } ${
    !outside
      ? 'The depth of the sewer or septic inlet decides the rest: enter its elevation and how far away it is.'
      : outside.fallMm < 0
        ? `The sewer or septic inlet is ${len(-outside.fallMm)} higher than the drain where it leaves the home: waste does not run there by itself.`
        : outside.fallMm < outside.needMm
          ? `From there to the sewer or septic inlet the pipe can fall ${len(outside.fallMm)}, and at 1/4 in per foot it needs ${len(outside.needMm)}.`
          : `From there to the sewer or septic inlet the pipe can fall ${len(outside.fallMm)}; at 1/4 in per foot it needs ${len(outside.needMm)}. Slope, size and cover are the plumber’s and the code’s to settle.`
  }`;
  return { deepestMm, spaceMm, outside, text };
}
