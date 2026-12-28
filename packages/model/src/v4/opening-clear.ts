/**
 * What is clear when a window or door stands open, and how much of it is glass, as printed in its maker's data
 * sheet. The program never works these out from the size of the unit. They belong to one kind and size of unit:
 * once that changes they no longer count.
 */
import { OPENING_DEFS, type OpeningType } from './catalog.js';
import { DOOR_STYLES, resolveDoor } from './doors.js';
import type { OpeningEntity } from './types.js';

export interface OpeningClear {
  /** clear when open */
  widthMm?: number;
  heightMm?: number;
  /** the opening part starts this far above the bottom of the unit */
  fromMm?: number;
  glassMm2?: number;
  /** the document they are from */
  source: string;
  /** the unit they were entered for */
  unit: { type: OpeningType; widthMm: number; heightMm: number };
}
/** the data entered for an opening as it is drawn now; null when there is none or it was for another unit */
export function clearOf(o: OpeningEntity): OpeningClear | null {
  const c = o.clear;
  return c && c.unit.type === o.type && c.unit.widthMm === o.widthMm && c.unit.heightMm === o.heightMm ? c : null;
}
/** why these cannot be the sizes of this unit; null when they can */
export function clearProblem(o: Pick<OpeningEntity, 'widthMm' | 'heightMm'>, c: Pick<OpeningClear, 'widthMm' | 'heightMm' | 'fromMm' | 'glassMm2' | 'source'>): string | null {
  if (!c.source.trim()) return 'name the document these sizes are from';
  if ((c.widthMm === undefined) !== (c.heightMm === undefined)) return 'enter the clear width and the clear height, or neither';
  if ((c.widthMm ?? 0) > o.widthMm || (c.heightMm ?? 0) + (c.fromMm ?? 0) > o.heightMm) return 'the clear opening is larger than the unit';
  if ((c.glassMm2 ?? 0) > o.widthMm * o.heightMm) return 'the glass is larger than the unit';
  return null;
}

/** glass of a whole unit, frames included: windows, and doors by their style, mm² */
export function unitGlassMm2(o: OpeningEntity): number {
  if (OPENING_DEFS[o.type].kind === 'window') return o.widthMm * o.heightMm;
  const door = resolveDoor(o);
  const g = door ? DOOR_STYLES[door.style].glass : 'none';
  return g === 'none' ? 0 : o.widthMm * o.heightMm * (g === 'half' ? 0.5 : 1);
}
