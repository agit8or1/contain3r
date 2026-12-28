/**
 * What a room is, from what stands in it (directive R2 2026-12-27, section 2). One bed does not make a
 * bedroom of a whole connected house: where people also cook, or in a large room where they also sit, eat or
 * work, the room is a common one with a bed standing in the open. That is said; it is never counted as a
 * bedroom. A person's own choice of use always comes first and is not looked at here.
 */
import type { FurnitureEntity } from '@contain3r/model/v4';

const any = (fs: readonly Pick<FurnitureEntity, 'type'>[], re: RegExp) => fs.some((f) => re.test(f.type));
const BED = /^(bed|crib|bunk)/i;
const COOK = /^(stove|fridge|island)$/i;
const COMMON = /^(sofa|loveseat|sectional|tvStand|theater|dining|desk|recliner)/i;
const BATH = /^(toilet|bathtub|shower|tubFreestanding|bidet)/i;
/** a bedroom larger than this (280 sq ft) with a sitting or dining place in it is an open room: a planning value */
export const BEDROOM_MOST_MM2 = 26e6;

export interface RoomMix {
  beds: boolean;
  /** beds in a room that is not a bedroom */
  openBeds: boolean;
  /** a toilet, tub or shower makes it a bathroom: nobody sleeps or cooks in it */
  bath: boolean;
  /** a toilet where people sleep or cook, without a room of its own */
  openToilet: boolean;
  cooks: boolean;
}
export function roomMix(fs: readonly Pick<FurnitureEntity, 'type'>[], areaMm2: number): RoomMix {
  const beds = any(fs, BED);
  const cooks = any(fs, COOK);
  const wet = any(fs, BATH);
  return { beds, cooks, openBeds: beds && (cooks || (areaMm2 > BEDROOM_MOST_MM2 && any(fs, COMMON))), bath: wet && !beds && !cooks, openToilet: any(fs, /^toilet/i) && (beds || cooks) };
}
