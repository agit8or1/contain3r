/**
 * Documents of engineers, trades and makers, by discipline (cost directive, section 58). Each is the owner's record of who
 * said what, on which day and in which revision, for the design as it was then: a later change to what it covers makes it out
 * of date. A document settles nothing else, and none of them approves the whole project.
 */
import * as z from 'zod/mini';
import { foundationBasis } from './approvals.js';
import { CONDITION_IDS, CONDITIONS, type ConditionGroup } from './conditions.js';
import { documentFileSchema, fingerprint, structuralShape, type DocumentFile } from './structure.js';
import { tradeBasis } from './trade-records.js';
import type { Design } from './types.js';

export const REVIEW_GROUPS = {
  structural: 'Structure', foundation: 'Foundation', civil: 'Site and lot', drainage: 'Rain water', electrical: 'Electrical',
  plumbing: 'Plumbing', mechanical: 'Heating, cooling and air', energy: 'Energy and insulation', architectural: 'Rooms, doors and windows', products: 'Approval of products',
} as const;
export type ReviewGroup = keyof typeof REVIEW_GROUPS;
export const REVIEW_GROUP_IDS = Object.keys(REVIEW_GROUPS) as ReviewGroup[];
export const REVIEW_KINDS = {
  calculation: 'Engineering calculation', foundation: 'Foundation detail', members: 'Schedule of members', connection: 'Connection detail',
  product: 'Product specification', equipment: 'Approved equipment', survey: 'Survey', geotech: 'Soil report', report: 'Professional report', drawing: 'Drawing',
} as const;
export type ReviewKind = keyof typeof REVIEW_KINDS;
/** what the document says of the design, as its author put it */
export const REVIEW_SAYS = { applies: 'It applies to this design', changes: 'It asks for changes', note: 'For information' } as const;
export type ReviewSays = keyof typeof REVIEW_SAYS;
export interface ReviewRecord {
  id: string;
  group: ReviewGroup;
  kind: ReviewKind;
  title: string;
  /** who is responsible for it */
  by: string;
  /** YYYY-MM-DD */
  date: string;
  revision?: string;
  says: ReviewSays;
  file?: DocumentFile;
  /** of what it covers, when it was recorded or confirmed */
  fingerprint: string;
}
export const MAX_REVIEWS = 200;
const line = (n: number) => z.string().check(z.minLength(1), z.maxLength(n));
export const reviewSchema = z.object({
  id: z.string().check(z.regex(/^[\w-]{1,60}$/)),
  group: z.enum(REVIEW_GROUP_IDS as [ReviewGroup, ...ReviewGroup[]]),
  kind: z.enum(Object.keys(REVIEW_KINDS) as [ReviewKind, ...ReviewKind[]]),
  title: line(200), by: line(120),
  date: z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD')),
  revision: z.optional(line(40)),
  says: z.enum(Object.keys(REVIEW_SAYS) as [ReviewSays, ...ReviewSays[]]),
  file: z.optional(documentFileSchema),
  fingerprint: line(64),
});
/** From a file: what cannot be read is counted and left out. */
export function parseReviews(v: unknown): { reviews: ReviewRecord[]; bad: number } {
  if (!Array.isArray(v)) return { reviews: [], bad: 1 };
  const out = new Map<string, ReviewRecord>();
  for (const x of v.slice(0, MAX_REVIEWS)) { const r = reviewSchema.safeParse(x); if (r.success) out.set(r.data.id, r.data as ReviewRecord); }
  return { reviews: [...out.values()], bad: v.length - out.size };
}

const entered = (d: Design, ...groups: ConditionGroup[]) => CONDITION_IDS.filter((id) => groups.includes(CONDITIONS[id].group)).map((id) => [id, d.conditions?.[id]?.value ?? null]);
const drawn = (d: Design, ...kinds: string[]) => Object.values(d.entities).filter((e) => kinds.includes(e.kind)).map((e) => { const { updatedAt: _t, label: _l, notes: _n, auto: _a, ...rest } = e as unknown as Record<string, unknown>; void [_t, _l, _n, _a]; return rest; }).sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1));
/** What a document of a discipline covers. Names, notes and prices are in none of them. */
export function reviewBasis(d: Design, g: ReviewGroup): string {
  switch (g) {
    case 'structural': return fingerprint([structuralShape(d), d.structure ? { ...d.structure, documents: null } : null, entered(d, 'loads')]);
    case 'foundation': return foundationBasis(d);
    case 'civil': return fingerprint([structuralShape(d).containers, d.property ?? null, entered(d, 'lot', 'ground', 'water')]);
    case 'drainage': return fingerprint([structuralShape(d).containers, d.roofing ?? null, d.weatherproofing?.drainage ?? null, entered(d, 'lot', 'ground', 'water')]);
    case 'electrical': return tradeBasis(d, 'electrical');
    case 'plumbing': return tradeBasis(d, 'plumbing');
    case 'mechanical': return tradeBasis(d, 'hvac');
    case 'energy': return fingerprint([structuralShape(d), drawn(d, 'opening'), d.insulation ?? null, d.energyFigures ?? null, d.conditions?.facingDeg?.value ?? null]);
    case 'architectural': return fingerprint([structuralShape(d), drawn(d, 'opening', 'wall', 'furniture'), d.levels]);
    case 'products': return fingerprint([drawn(d, 'opening'), d.roofing ?? null, d.selections ?? null]);
  }
}
export const reviewCurrent = (d: Design, r: ReviewRecord): boolean => r.fingerprint === reviewBasis(d, r.group);
