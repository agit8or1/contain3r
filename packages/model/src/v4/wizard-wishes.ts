/**
 * What the owner may say before a home is made (space-planning directive 2026-12-28, section 21): who will live
 * there, what counts most, and the limits of the lot. Every answer is optional. A wish is never met by leaving out
 * a bedroom, a bathroom or a bed: when it cannot be met, that is said, with other homes for the same rooms.
 */
import { DESIGN_TYPES } from './wizard-buildings.js';
import type { BedroomType } from './wizard-rooms.js';
import type { Design } from './types.js';
import { SCORE_PARTS, SPACE_ROOMS, type ScorePart, type SpaceBrief } from './space-brief.js';
import { WIZARD_LAYOUTS, WIZARD_LENGTHS, WIZARD_LIMITS, wizardContainerCounts, wizardDesign, type WizardLayout, type WizardOptions } from './wizard.js';
import { containerDims } from './dims.js';

/** What counts most: the shares of the score, and what else follows from it. */
export const WISH_FIRST = {
  balanced: { label: 'Balanced', about: 'Everything counts as usual.', shares: {} },
  living: { label: 'More living space', about: 'Open floor and room sizes count more.', shares: { space: 30, rooms: 30, circulation: 10 } },
  bedrooms: { label: 'Larger bedrooms', about: 'Room sizes and furniture fit count more.', shares: { rooms: 40, furniture: 20 } },
  storage: { label: 'More storage', about: 'Closets and cabinets count more, and are added where they fit.', shares: { storage: 25 } },
  cost: { label: 'Lower cost', about: 'Less steel work and shorter pipes count more, rooms are compact, and more of the steel is kept (see Walls between containers).', shares: { cost: 20, systems: 15 } },
  privacy: { label: 'More privacy', about: 'Quiet bedrooms and doors out of sight count more.', shares: { privacy: 30 } },
  steel: { label: 'Fewer openings in the steel', about: 'Openings 6 to 12 ft wide in place of whole walls, where everything still works.', shares: { cost: 30 } },
  closed: { label: 'Separate rooms', about: 'Kitchen, dining and living room divided by the steel that is there, with openings 6 to 12 ft wide between them, where everything still works. Privacy counts more.', shares: { privacy: 20 } },
  outdoors: { label: 'More outdoor space', about: 'A deck at the back door, if you chose nothing there. Daylight counts more.', shares: { light: 15 } },
} as const satisfies Record<string, { label: string; about: string; shares: Partial<Record<ScorePart, number>> }>;
export type WishFirst = keyof typeof WISH_FIRST;

export interface WizardWishes {
  people?: SpaceBrief['people'];
  mode?: SpaceBrief['mode'];
  first?: WishFirst;
  /** seats at the table */
  seats?: number;
  /** finished floor of the primary bedroom, and of each other bedroom, at least, m² */
  primaryM2?: number;
  bedroomM2?: number;
  /** a pantry, and closets for coats and linen, wherever they fit */
  storage?: boolean;
  /** most containers, storeys, and outside size, mm; missing: no limit */
  containers?: number;
  storeys?: number;
  widthMm?: number;
  depthMm?: number;
  budgetCents?: number;
}

/** The brief kept with the project. */
export function briefOf(w: WizardWishes): SpaceBrief | null {
  const people = Object.fromEntries(Object.entries(w.people ?? {}).filter(([, n]) => n > 0));
  const shares = WISH_FIRST[w.first ?? 'balanced'].shares;
  const mode = w.mode ?? (w.first === 'cost' ? 'compact' : undefined);
  // from the size wished for to the upper end of what is usual, or half as much again
  const from = (k: 'primary' | 'bedroom' | 'twin', least: number): [number, number] => [least, Math.max(SPACE_ROOMS[k].good[1], least * 1.5)];
  const sizes = { ...(w.primaryM2 ? { primary: from('primary', w.primaryM2) } : {}), ...(w.bedroomM2 ? { bedroom: from('bedroom', w.bedroomM2), twin: from('twin', w.bedroomM2) } : {}) };
  const b: SpaceBrief = { ...(Object.keys(sizes).length ? { sizes } : {}), ...(Object.keys(people).length ? { people } : {}), ...(mode ? { mode } : {}), ...(Object.keys(shares).length ? { shares: { ...Object.fromEntries((Object.keys(SCORE_PARTS) as ScorePart[]).map((k) => [k, SCORE_PARTS[k].share])), ...shares } } : {}) };
  return Object.keys(b).length ? b : null;
}

/**
 * Changes of the wizard's choices that give a home for a wheelchair room to turn and to get to a bed, where the usual
 * plan has none: side by side with one or two bedrooms. Found by making and checking the homes (easier-plans.test.ts).
 */
export function easierPlans(o: Pick<WizardOptions, 'type' | 'access' | 'layout' | 'length' | 'bedrooms' | 'bathrooms' | 'suite' | 'storeys'>): { label: string; change: Partial<WizardOptions> }[] {
  if (o.type !== 'home' || (o.access !== 'wheelchair' && o.access !== 'aging') || o.layout !== 'side' || o.storeys !== 1 || o.bedrooms > 2 || o.suite) return [];
  if (o.length === 45 && o.bedrooms === 2 && o.bathrooms >= 2) return [];
  // the only bathroom has a bathtub unless another kind is chosen: one with a level shower in its place
  const [bath, and] = o.bathrooms === 1 ? [{ bathroomTypes: ['openFloor' as const] }, ', with a level shower'] : [{}, ''];
  return [
    { label: `L-shape${and}`, change: { layout: 'l', length: 40, ...bath } },
    { label: `In a line${and}`, change: { layout: 'line', length: 40, ...bath } },
    ...(o.bedrooms === 2 ? [{ label: '45′ containers and two bathrooms', change: { length: 45 as const, bathrooms: 2 } }] : []),
  ];
}

/** Bedrooms and bathrooms for the people; `over`: more than the wizard can build a bedroom for. */
export function roomsFor(people: NonNullable<SpaceBrief['people']>): { bedrooms: number; bathrooms: number; bedroomTypes: BedroomType[]; over: number } | null {
  const [adults, children, guests] = [people.adults ?? 0, people.children ?? 0, people.guests ?? 0];
  if (adults + children + guests < 1) return null;
  const most = WIZARD_LIMITS.bedrooms[1];
  const types: BedroomType[] = [];
  if (adults) types.push(adults > 1 ? 'king' : 'queen');
  for (let i = 2; i < adults; i++) types.push('queen');
  const guestRooms = Math.ceil(guests / 2);
  // a bedroom for each child as long as there are enough; then two share one
  const left = Math.max(0, most - types.length - guestRooms);
  const pairs = Math.min(Math.max(0, children - left), Math.floor(children / 2));
  for (let i = 0; i < children - pairs; i++) types.push(i < pairs ? 'twoTwins' : 'twin');
  for (let i = 0; i < guestRooms; i++) types.push('queen');
  const over = Math.max(0, types.length - most);
  const bedroomTypes = types.slice(0, most);
  return { bedrooms: bedroomTypes.length, bathrooms: Math.min(WIZARD_LIMITS.bathrooms[1], Math.max(1, Math.ceil(bedroomTypes.length / 2))), bedroomTypes, over };
}

export interface HomeSize { containers: number; storeys: number; widthMm: number; depthMm: number }
/** Outside size of what stands on the ground, buildings and yards between them together; without decks. */
export function sizeOf(d: Design): HomeSize {
  const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [e] : []));
  const b = boxes.map((e) => {
    const { lengthMm: l, widthMm: w } = containerDims(e);
    const [x, y] = e.rot % 180 ? [w, l] : [l, w];
    return { x: [e.cx - x / 2, e.cx + x / 2], y: [e.cy - y / 2, e.cy + y / 2] } as const;
  });
  const side = (k: 'x' | 'y') => (b.length ? Math.max(...b.map((r) => r[k][1])) - Math.min(...b.map((r) => r[k][0])) : 0);
  return { containers: boxes.length, storeys: d.levels.filter((l) => boxes.some((e) => e.levelId === l.id)).length, widthMm: side('x'), depthMm: side('y') };
}
/** chairs at tables and stools at counters */
export const seatsOf = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'furniture' && /^(diningChair|barStool)$/.test(e.type)).length;

export interface BedroomSize { name: string; areaMm2: number; primary: boolean }
/** The bedrooms smaller than wished for; a square foot less is the same. */
export const smallBedrooms = (list: readonly BedroomSize[], w: WizardWishes) => list.flatMap((b) => { const wantMm2 = ((b.primary ? w.primaryM2 : w.bedroomM2) ?? 0) * 1e6; return b.areaMm2 < wantMm2 - 93_000 ? [{ ...b, wantMm2 }] : []; });

export type WishLimit = 'containers' | 'storeys' | 'width' | 'depth';
/** Which limits a home of this size does not keep. */
export function beyond(s: HomeSize, w: WizardWishes): WishLimit[] {
  return [
    ...(w.containers && s.containers > w.containers ? (['containers'] as const) : []),
    ...(w.storeys && s.storeys > w.storeys ? (['storeys'] as const) : []),
    ...(w.widthMm && s.widthMm > w.widthMm + 1 ? (['width'] as const) : []),
    ...(w.depthMm && s.depthMm > w.depthMm + 1 ? (['depth'] as const) : []),
  ];
}
export interface WishOption { change: Pick<WizardOptions, 'layout' | 'storeys' | 'length' | 'containers'>; size: HomeSize }
/** Other homes for the same rooms that keep every limit, the fewest containers first; and the one nearest to them when none does. */
export function wishOptions(o: WizardOptions, w: WizardWishes, most = 4): { fit: WishOption[]; nearest: WishOption | null } {
  if (!(o.type in DESIGN_TYPES) || o.type === 'tiny') return { fit: [], nearest: null };
  const all: (WishOption & { off: number })[] = [];
  for (const layout of Object.keys(WIZARD_LAYOUTS) as WizardLayout[])
    for (let storeys: number = WIZARD_LIMITS.storeys[0]; storeys <= Math.min(WIZARD_LIMITS.storeys[1], w.storeys ?? 9); storeys++)
      for (const length of WIZARD_LENGTHS) {
        const change = { layout, storeys, length, containers: null };
        const with_ = { ...o, ...change };
        if (!wizardContainerCounts(with_).length) continue;
        const size = sizeOf(wizardDesign(with_));
        const off = Math.max(0, size.containers / (w.containers ?? Infinity) - 1) + Math.max(0, size.widthMm / (w.widthMm ?? Infinity) - 1) + Math.max(0, size.depthMm / (w.depthMm ?? Infinity) - 1);
        all.push({ change, size, off });
      }
  all.sort((a, b) => a.off - b.off || a.size.containers - b.size.containers || a.size.storeys - b.size.storeys);
  const strip = ({ change, size }: WishOption): WishOption => ({ change, size });
  const fit = all.filter((x) => !beyond(x.size, w).length);
  return { fit: fit.slice(0, most).map(strip), nearest: fit.length || !all.length ? null : strip(all[0]!) };
}
