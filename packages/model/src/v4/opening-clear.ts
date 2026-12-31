/**
 * What is clear when a window or door stands open, and how much of it is glass, as printed in its maker's data
 * sheet. The program never works these out from the size of the unit. They belong to one kind and size of unit:
 * once that changes they no longer count.
 */
import { OPENING_DEFS, type OpeningType } from './catalog.js';
import { DOOR_STYLES, resolveDoor } from './doors.js';
import type { OpeningEntity } from './types.js';

/** how a window or door opens, as its maker calls it */
export const UNIT_WORKS = {
  fixed: 'Fixed, does not open', 'single-hung': 'Single hung', 'double-hung': 'Double hung', slider: 'Horizontal slider', casement: 'Casement', awning: 'Awning', hopper: 'Hopper', tilt: 'Tilt and turn', hinged: 'Hinged', sliding: 'Sliding door', folding: 'Folding',
} as const;
export type UnitWorks = keyof typeof UNIT_WORKS;
/** what else a data sheet or an approval says, written down as printed: the program compares none of it with a rule */
export const UNIT_PAPERS = {
  pressure: 'Design pressure',
  impact: 'Impact rating',
  approval: 'Product approval',
  install: 'Installation instructions',
} as const;
export type UnitPaper = keyof typeof UNIT_PAPERS;

export interface OpeningClear {
  /** clear when open */
  widthMm?: number;
  heightMm?: number;
  /** the opening part starts this far above the bottom of the unit */
  fromMm?: number;
  glassMm2?: number;
  /** what it opens for air, with its screen in when the sheet says so */
  airMm2?: number;
  works?: UnitWorks;
  safetyGlass?: boolean;
  screen?: boolean;
  papers?: Partial<Record<UnitPaper, string>>;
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
export function clearProblem(o: Pick<OpeningEntity, 'widthMm' | 'heightMm'>, c: Pick<OpeningClear, 'widthMm' | 'heightMm' | 'fromMm' | 'glassMm2' | 'airMm2' | 'works' | 'source'>): string | null {
  if (!c.source.trim()) return 'name the document these sizes are from';
  if ((c.widthMm === undefined) !== (c.heightMm === undefined)) return 'enter the clear width and the clear height, or neither';
  if ((c.widthMm ?? 0) > o.widthMm || (c.heightMm ?? 0) + (c.fromMm ?? 0) > o.heightMm) return 'the clear opening is larger than the unit';
  if ((c.glassMm2 ?? 0) > o.widthMm * o.heightMm) return 'the glass is larger than the unit';
  if ((c.airMm2 ?? 0) > o.widthMm * o.heightMm) return 'the opening for air is larger than the unit';
  if (c.works === 'fixed' && (c.widthMm || c.airMm2)) return 'a fixed unit does not open';
  return null;
}
/** a unit that cannot be opened, by its kind or by its data sheet */
export const isFixedUnit = (o: OpeningEntity): boolean => o.type === 'picWindow' || clearOf(o)?.works === 'fixed';

/** glass of a whole unit, frames included: windows, and doors by their style, mm² */
export function unitGlassMm2(o: OpeningEntity): number {
  if (OPENING_DEFS[o.type].kind === 'window') return o.widthMm * o.heightMm;
  const door = resolveDoor(o);
  const g = door ? DOOR_STYLES[door.style].glass : 'none';
  return g === 'none' ? 0 : o.widthMm * o.heightMm * (g === 'half' ? 0.5 : 1);
}
