/**
 * Project estimate data (construction estimating directive §14, §15, milestone 9): the cost
 * categories and phases of the dashboard, the owner's budget, saved estimate revisions and design
 * alternatives. Amounts are US cents. Nothing here is a price: a revision records what the estimate
 * said when the owner saved it, with how much of it was priced.
 */
import * as z from 'zod/mini';
import { PRICE_CLASSES, type PriceClass } from './rates.js';
import type { Design } from './types.js';

export const COST_CATEGORIES = {
  containers: 'Container purchase',
  site: 'Site preparation',
  foundation: 'Foundation',
  cutting: 'Cutting and fabrication',
  structure: 'Structural reinforcement',
  welding: 'Welding',
  waterproofing: 'Waterproofing and sealing',
  corrosion: 'Corrosion protection and coatings',
  roofing: 'Roofing and drainage',
  insulation: 'Insulation',
  framing: 'Interior framing',
  flooring: 'Flooring',
  openings: 'Windows and doors',
  hvac: 'HVAC and humidity control',
  other: 'Other project materials and trades',
  general: 'Labour, equipment and costs not tied to a part',
  delivery: 'Mobilization and delivery',
  engineering: 'Engineering, inspections and permits',
  taxes: 'Taxes',
  overhead: 'Contractor overhead and markup',
  contingency: 'Contingency',
} as const;
export type CostCategory = keyof typeof COST_CATEGORIES;
export const COST_CATEGORY_IDS = Object.keys(COST_CATEGORIES) as CostCategory[];

export const COST_PHASES = {
  design: 'Design, engineering and permits',
  site: 'Site and foundation',
  containers: 'Containers and delivery',
  fabrication: 'Steel fabrication',
  envelope: 'Weather envelope',
  interior: 'Insulation and framing',
  services: 'Plumbing, electrical and HVAC',
  finishes: 'Finishes and fixtures',
  whole: 'Whole project',
} as const;
export type CostPhase = keyof typeof COST_PHASES;
export const COST_PHASE_IDS = Object.keys(COST_PHASES) as CostPhase[];

export interface ProjectBudget {
  /** the whole project's budget, cents */
  totalCents?: number;
  /** optional budgets per category */
  byCategory?: Partial<Record<CostCategory, number>>;
}

/** The estimate as it stood when the owner saved it. */
export interface EstimateRevision {
  id: string;
  /** ISO time */
  at: string;
  label: string;
  totalCents: number;
  /** every item that needs a price had one */
  complete: boolean;
  priced: number;
  toPrice: number;
  livingSf: number;
  byCategory: Partial<Record<CostCategory, number>>;
  byClass: Partial<Record<PriceClass, number>>;
  /** price per selling unit of each approved product then, by takeoff item (price history) */
  unitPrices?: Record<string, number>;
}

/** A design kept beside the original to compare with it; never changes the original. */
export interface DesignAlternative {
  id: string;
  name: string;
  notes?: string;
  createdAt: string;
  design: AlternativeDesign;
}
/** what an alternative holds: a whole design without its own alternatives, history or budget */
export type AlternativeDesign = Omit<Design, 'alternatives' | 'estimateHistory' | 'budget' | 'frozenEstimate' | 'checklist'>;

export const ESTIMATE_LIMITS = { maxAlternatives: 8, maxRevisions: 100, maxCents: 1_000_000_000_00, maxPrices: 1000 } as const;

/** a design without what belongs to the project rather than to one version of it */
export function alternativeDesign(d: Design): AlternativeDesign {
  const c: Partial<Design> = { ...d };
  delete c.alternatives;
  delete c.estimateHistory;
  delete c.budget;
  delete c.frozenEstimate;
  delete c.checklist;
  return c as AlternativeDesign;
}

const cents = z.int().check(z.minimum(-ESTIMATE_LIMITS.maxCents), z.maximum(ESTIMATE_LIMITS.maxCents));
const positive = z.int().check(z.minimum(0), z.maximum(ESTIMATE_LIMITS.maxCents));
const count = z.int().check(z.minimum(0), z.maximum(1_000_000));
const recordId = z.string().check(z.regex(/^[A-Za-z0-9_-]{1,40}$/));
const categoryId = z.enum(COST_CATEGORY_IDS as [CostCategory, ...CostCategory[]]);
const time = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}T[\d:.]{5,15}Z$/));
export const budgetSchema = z.object({
  totalCents: z.optional(positive),
  byCategory: z.optional(z.partialRecord(categoryId, positive)),
});
export const estimateRevisionSchema = z.object({
  id: recordId,
  at: time,
  label: z.string().check(z.minLength(1), z.maxLength(200)),
  totalCents: cents,
  complete: z.boolean(),
  priced: count,
  toPrice: count,
  livingSf: z.number().check(z.minimum(0), z.maximum(1e9)),
  byCategory: z.partialRecord(categoryId, cents),
  byClass: z.partialRecord(z.enum(PRICE_CLASSES), cents),
  unitPrices: z.optional(z.record(z.string().check(z.maxLength(120)), positive)),
});
/** longer than other records: the program's own copies say in it what they are (`before-correct-optimize-…`) */
const alternativeId = z.string().check(z.regex(/^[A-Za-z0-9_-]{1,64}$/));
export const alternativeHeadSchema = z.object({
  id: alternativeId,
  name: z.string().check(z.minLength(1), z.maxLength(120)),
  notes: z.optional(z.string().check(z.maxLength(1000))),
  createdAt: time,
});
