/**
 * Door and window units matched by type and size (MATERIAL-ESTIMATING.md §13).
 *
 * The takeoff counts one unit per opening under a key that carries the opening's type, where a
 * door sits (an exterior door in a container wall, an interior door in a partition) and its size
 * in whole inches: `opening.door.exterior.36x80`, `opening.window.36x48`. Openings of the same
 * type, place and size are one line, bought and priced together; a different size is a
 * different line. An opening with a product chosen in its own properties gets its own line
 * (`….p-{product}`), so two chosen products are never counted as one.
 *
 * Each key maps to the catalog categories of its type, and carries a size requirement: the
 * product's unit width and height must be within ±1 in of the opening's (stated in the check),
 * so a 30 in door is never offered for a 36 in opening. A product that does not state its size
 * is "needs verification", never a match. The owner's own requirement for the line replaces the
 * automatic one for the same specification.
 */
import type { CategoryPath } from './categories.js';
import type { Requirement } from './requirements.js';

/** Catalog categories per opening type (types as the design names them). */
const TYPE_CATEGORIES: Readonly<Record<string, { kind: 'door' | 'window'; exterior?: readonly CategoryPath[]; interior?: readonly CategoryPath[]; any?: readonly CategoryPath[] }>> = {
  door: { kind: 'door', exterior: ['doors/exterior-entry'], interior: ['doors/interior-prehung'] },
  doubleDoor: { kind: 'door', exterior: ['doors/exterior-entry', 'doors/french'], interior: ['doors/interior-prehung', 'doors/french'] },
  frenchDoor: { kind: 'door', any: ['doors/french'] },
  slidingDoor: { kind: 'door', any: ['doors/sliding-patio'] },
  pocketDoor: { kind: 'door', any: ['doors/pocket'] },
  barnDoor: { kind: 'door', any: ['doors/barn'] },
  bifoldDoor: { kind: 'door', any: ['doors/bifold'] },
  window: { kind: 'window', any: ['windows/single-hung', 'windows/double-hung', 'windows/casement', 'windows/sliding', 'windows/awning'] },
  largeWindow: { kind: 'window', any: ['windows/single-hung', 'windows/double-hung', 'windows/casement', 'windows/sliding'] },
  picWindow: { kind: 'window', any: ['windows/picture'] },
};

/** Tolerance on the unit width and height, in inches. */
export const OPENING_SIZE_TOLERANCE_IN = 1;
const MM_PER_IN = 25.4;

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const camel = (s: string) => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

export interface OpeningUnit {
  /** the design's opening type, e.g. 'doubleDoor' */
  type: string;
  /** doors only: in a container wall (exterior) or an interior wall */
  place?: 'exterior' | 'interior';
  widthIn: number;
  heightIn: number;
  /** the product chosen in the opening's own properties (its key slug) */
  product?: string;
}

/** Whether the design's opening type is one this module knows. */
export const isOpeningUnitType = (type: string): boolean => type in TYPE_CATEGORIES;

/** Whole inches of a size in millimetres (to the nearest inch). */
export const wholeInches = (mm: number): number => Math.max(1, Math.round(mm / MM_PER_IN));

const slug = (id: string) =>
  id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || 'x';

/** The takeoff item key of a unit (lower case, as matching item keys must be). */
export function openingUnitKey(u: { type: string; place?: 'exterior' | 'interior'; widthMm: number; heightMm: number; productId?: string }): string {
  const def = TYPE_CATEGORIES[u.type];
  const place = def?.kind === 'door' && u.place ? `.${u.place}` : '';
  return `opening.${kebab(u.type)}${place}.${wholeInches(u.widthMm)}x${wholeInches(u.heightMm)}${u.productId ? `.p-${slug(u.productId)}` : ''}`;
}

/** Label of a unit line: "Door, exterior, 36 × 80 in". */
export function openingUnitLabel(typeLabel: string, u: { type: string; place?: 'exterior' | 'interior'; widthMm: number; heightMm: number }, product?: string): string {
  const place = TYPE_CATEGORIES[u.type]?.kind === 'door' && u.place ? `, ${u.place}` : '';
  return `${typeLabel}${place}, ${wholeInches(u.widthMm)} × ${wholeInches(u.heightMm)} in${product ? `: ${product}` : ''}`;
}

const KEY = /^opening\.([a-z-]+?)(?:\.(exterior|interior))?\.(\d{1,4})x(\d{1,4})(?:\.p-([a-z0-9-]+))?$/;

/** Reads a unit key back; null for any other key (older 'opening.{type}' keys included). */
export function parseOpeningUnitKey(itemKey: string): OpeningUnit | null {
  const m = KEY.exec(itemKey);
  if (!m) return null;
  const type = camel(m[1]!);
  if (!TYPE_CATEGORIES[type]) return null;
  return {
    type,
    ...(m[2] ? { place: m[2] as 'exterior' | 'interior' } : {}),
    widthIn: Number(m[3]),
    heightIn: Number(m[4]),
    ...(m[5] ? { product: m[5] } : {}),
  };
}

/** Categories to search for a unit key, or null when it is not one. */
export function openingUnitCategories(itemKey: string): readonly CategoryPath[] | null {
  const u = parseOpeningUnitKey(itemKey);
  if (!u) return null;
  const d = TYPE_CATEGORIES[u.type]!;
  return d.any ?? (u.place === 'interior' ? d.interior! : u.place === 'exterior' ? d.exterior! : [...new Set([...d.exterior!, ...d.interior!])]);
}

/** The size requirement of a unit key (unit width and height within the tolerance), or null. */
export function openingUnitRequirement(itemKey: string): Requirement | null {
  const u = parseOpeningUnitKey(itemKey);
  if (!u) return null;
  const t = OPENING_SIZE_TOLERANCE_IN;
  return {
    ranges: [
      { key: 'width', min: u.widthIn - t, max: u.widthIn + t, unit: 'in' },
      { key: 'height', min: u.heightIn - t, max: u.heightIn + t, unit: 'in' },
    ],
    certifications: [],
    minLevel: 'user',
    why: `Unit size ${u.widthIn} × ${u.heightIn} in from the openings in the design (±${t} in).`,
  };
}

/**
 * The requirement a line is checked against: the owner's, plus the automatic size requirement
 * for any specification the owner's does not already set. The owner's minimum verification
 * level and reason are kept when given.
 */
export function withOpeningRequirement(itemKey: string, own: Requirement | undefined): Requirement | undefined {
  const auto = openingUnitRequirement(itemKey);
  if (!auto) return own;
  if (!own) return auto;
  const set = new Set((own.ranges ?? []).map((r) => r.key));
  return {
    ...own,
    ranges: [...(own.ranges ?? []), ...(auto.ranges ?? []).filter((r) => !set.has(r.key))],
    why: own.why ? `${own.why} ${auto.why}` : auto.why!,
  };
}
