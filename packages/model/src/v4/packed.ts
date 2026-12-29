/**
 * The size of a piece of furniture or equipment as it is delivered, box included, as its data sheet or shop says it.
 * It belongs to one kind of thing: once that changes it no longer counts. It never changes what is drawn.
 */
import type { FurnitureType } from './catalog.js';

export interface PackedSize {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  /** what it was entered for */
  type: FurnitureType;
}
/** smallest and largest side that can be entered, mm */
export const PACKED_LIMITS = [50, 12_000] as const;
export const packedOf = (e: { type: FurnitureType; packed?: PackedSize }): PackedSize | null => (e.packed?.type === e.type ? e.packed : null);
