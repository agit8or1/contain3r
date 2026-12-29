/** What the owner asked for against what the design has (directive R2 2026-12-27, section 20). */
import { FEATURE_NEEDS, NEEDS, isNumberNeed, wizardContainerCounts, type Design, type Need, type NeedKey, type WizardOptions } from '@contain3r/model/v4';
import { containerRect, type Rect } from '@contain3r/geometry';
import { homeCounts } from './counts.js';
import type { Facts } from './facts.js';

export interface AskedState {
  key: NeedKey;
  label: string;
  need: Need | null;
  /** how many there are; null: the program cannot tell */
  has: number | null;
  met: boolean | null;
}
const ITEMS: Readonly<Record<Exclude<keyof typeof FEATURE_NEEDS, 'courtyard' | 'garage' | 'theater'>, RegExp>> = { laundry: /^washer/, study: /^desk/ };
/** theater furniture, or a room of its own with a screen and rows of seats, as the wizard makes it in a narrow part */
const hasTheater = (f: Facts) =>
  f.rooms.some((r) => {
    const has = (t: RegExp) => r.furniture.filter((e) => t.test(e.type)).length;
    return has(/^theater/) > 0 || (r.kind === 'living' && has(/^tvStand/) > 0 && has(/^(loveseat|sofa)/) > 1 && !has(/^(stove|fridge|diningTable)/));
  });

/** Open ground with containers on all four sides of it, on the lowest floor. */
export function hasCourtyard(d: Design): boolean {
  const ground = d.levels[0]?.id;
  const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' && e.levelId === ground ? [containerRect(e)] : []));
  if (boxes.length < 3) return false;
  const [x0, x1] = [Math.min(...boxes.map((r) => r.minX)), Math.max(...boxes.map((r) => r.maxX))];
  const [y0, y1] = [Math.min(...boxes.map((r) => r.minY)), Math.max(...boxes.map((r) => r.maxY))];
  const on = (r: Rect, x: number, y: number) => x > r.minX && x < r.maxX && y > r.minY && y < r.maxY;
  for (let x = x0 + 250; x < x1; x += 500)
    for (let y = y0 + 250; y < y1; y += 500) {
      if (boxes.some((r) => on(r, x, y))) continue;
      const across = boxes.filter((r) => y > r.minY && y < r.maxY);
      const along = boxes.filter((r) => x > r.minX && x < r.maxX);
      if (across.some((r) => r.maxX <= x) && across.some((r) => r.minX >= x) && along.some((r) => r.maxY <= y) && along.some((r) => r.minY >= y)) return true;
    }
  return false;
}

export function needStates(f: Facts): AskedState[] {
  const counts = homeCounts(f);
  const types = Object.values(f.d.entities).flatMap((e) => (e.kind === 'furniture' ? [e.type as string] : []));
  return (Object.keys(NEEDS) as NeedKey[]).map((key) => {
    const need = f.d.intent?.needs[key] ?? null;
    const has = isNumberNeed(key) ? counts[key] : key === 'garage' ? null : key === 'courtyard' ? Number(hasCourtyard(f.d)) : key === 'theater' ? Number(hasTheater(f)) : Number(types.some((t) => ITEMS[key].test(t)));
    // more bedrooms than asked for is no lack of them; one more container or floor is another house
    const met = has === null || !need ? null : key === 'containers' || key === 'floors' ? has === need.want : has >= need.want;
    return { key, label: NEEDS[key], need, has, met };
  });
}

const some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

export interface IntentGap {
  key: NeedKey | 'conflict';
  must: boolean;
  text: string;
}
export function intentGaps(f: Facts): IntentGap[] {
  if (!f.d.intent) return [];
  const gaps = needStates(f)
    .filter((s) => s.met === false)
    .map((s): IntentGap => {
      const { want, must } = s.need!;
      const what = isNumberNeed(s.key) ? `${s.label}: ${want} asked for, ${s.has} in the design.` : `${s.label}: asked for, not in the design.`;
      return { key: s.key, must, text: `${what} Change the design, or what you asked for.` };
    });
  const clash = gaps.some((g) => g.must) ? conflict(f.d) : null;
  return clash ? [...gaps, { key: 'conflict', must: true, text: clash }] : gaps;
}

/** Wishes that the wizard cannot bring together, with what would give; null when it can, or cannot say. */
export function conflict(d: Design): string | null {
  const { needs, wizard } = d.intent ?? {};
  const boxes = needs?.containers;
  if (!wizard || !needs || !boxes?.must) return null;
  const homes = wizard.type === 'duplex' ? 2 : 1;
  const bedrooms = Math.ceil((needs.bedrooms?.want ?? Number(wizard.bedrooms ?? 1) * homes) / homes);
  const bathrooms = Math.ceil((needs.bathrooms?.want ?? Number(wizard.bathrooms ?? 1) * homes) / homes);
  // beyond what the wizard draws it has nothing to say
  if (bedrooms > 8 || bathrooms > 5 || (needs.floors?.want ?? 1) > 3) return null;
  const options = { ...wizard, bedrooms, bathrooms, storeys: needs.floors?.want ?? wizard.storeys, laundry: !!needs.laundry, study: !!needs.study } as Partial<WizardOptions>;
  const counts = wizardContainerCounts(options);
  if (counts.some((n) => n <= boxes.want)) return null;
  const least = counts.length ? Math.min(...counts) : null;
  let fits = 0;
  for (let n = bedrooms - 1; n >= 1 && !fits; n--) if (wizardContainerCounts({ ...options, bedrooms: n }).some((c) => c <= boxes.want)) fits = n;
  // the same bedrooms with fewer baths, never none
  let baths = 0;
  for (let n = bathrooms - 1; n >= 1 && !baths; n--) if (wizardContainerCounts({ ...options, bathrooms: n }).some((c) => c <= boxes.want)) baths = n;
  const ways = [least ? `${least} containers` : '', baths ? `${some(baths * homes, 'bathroom')} with all bedrooms in ${boxes.want}` : '', fits ? `${some(fits * homes, 'bedroom')} in ${boxes.want}` : ''].filter(Boolean);
  return `What you asked for does not fit together the way the wizard lays a home out: ${some(bedrooms * homes, 'bedroom')} and ${some(bathrooms * homes, 'bathroom')} need more than ${some(boxes.want, 'container')}. ${ways.length ? `It would fit with ${ways.join(', or with ')}.` : 'Ask for fewer rooms, or another shape.'}`;
}
