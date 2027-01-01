/**
 * Quotes, purchases and payments of a building project (cost directive, sections 65 and 66). All of it is what the owner
 * entered: it stays in the design file, is sent to nobody and changes no published price.
 */
import * as z from 'zod/mini';
import type { CostScope } from './costing.js';
import { PRICE_KEY } from './price-notes.js';

/** what a quote can have in it; absent: the quote does not say, which is to ask and not to assume */
export const BID_PARTS = { materials: 'Materials', labor: 'Labor', equipment: 'Equipment', delivery: 'Delivery', tax: 'Sales tax' } as const;
export type BidPart = keyof typeof BID_PARTS;
export const BID_PART_IDS = Object.keys(BID_PARTS) as BidPart[];
export interface Bid {
  id: string;
  from: string;
  /** the parts of the project it is for, each once */
  scopes: CostScope[];
  cents: number;
  /** YYYY-MM-DD */
  date?: string;
  validTo?: string;
  has: Partial<Record<BidPart, 'in' | 'out'>>;
  /** what it leaves out, in its own words */
  without?: string;
  product?: string;
  warranty?: string;
  terms?: string;
  leadDays?: number;
  /** where the paper is: a file name or a folder; the file itself is not in the design */
  paper?: string;
  note?: string;
  /** its sum takes the place of the estimate for its parts */
  chosen?: true;
}

export const MONEY_KINDS = {
  order: 'Order or contract', change: 'Change order', invoice: 'Invoice', deposit: 'Deposit paid', payment: 'Payment', receipt: 'Receipt: bought and paid',
} as const;
export type MoneyKind = keyof typeof MONEY_KINDS;
export interface MoneyEntry {
  id: string;
  kind: MoneyKind;
  scope: CostScope;
  /** less than zero only for a change order that takes work away */
  cents: number;
  /** YYYY-MM-DD */
  date: string;
  from?: string;
  note?: string;
  /** hours of work in it */
  hours?: number;
  /** the line of the estimate it is for and how much of it, to work out what one unit cost */
  line?: { key: string; quantity: number; includes: 'installed' | 'material' };
}

/** the estimate as it was on a day: written once, never worked out again */
export interface KeptEstimate {
  id: string;
  label: string;
  /** ISO time */
  at: string;
  cents: number;
  /** parts with an amount; one named in `open` had none, or none for all of it */
  parts: Partial<Record<CostScope, number>>;
  open: CostScope[];
}
export const JOB_LIMITS = { bids: 300, entries: 3000, kept: 50 } as const;

const isDay = (x: string) => { const t = Date.parse(`${x}T00:00:00Z`); return /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(t) && new Date(t).toISOString().startsWith(x); };
const day = z.string().check(z.refine(isDay));
const words = (n: number) => z.string().check(z.minLength(1), z.maxLength(n));
const id = z.string().check(z.regex(/^[A-Za-z0-9_-]{1,40}$/));
const MAX = 100_000_000_000;
/** made here with the names of the parts, which costing.ts has */
export function jobSchemas<T extends z.ZodMiniType<CostScope, CostScope>>(scope: T) {
  const side = z.enum(['in', 'out']);
  return {
    bid: z.object({
      id, from: words(120), scopes: z.array(scope).check(z.minLength(1), z.maxLength(70), z.refine((x) => new Set(x).size === x.length)), cents: z.int().check(z.minimum(1), z.maximum(MAX)),
      date: z.optional(day), validTo: z.optional(day),
      has: z.object({ materials: z.optional(side), labor: z.optional(side), equipment: z.optional(side), delivery: z.optional(side), tax: z.optional(side) }),
      without: z.optional(words(500)), product: z.optional(words(200)), warranty: z.optional(words(200)), terms: z.optional(words(200)),
      leadDays: z.optional(z.int().check(z.minimum(0), z.maximum(3650))), paper: z.optional(words(200)), note: z.optional(words(500)), chosen: z.optional(z.literal(true)),
    }),
    entry: z.object({
      id, kind: z.enum(Object.keys(MONEY_KINDS) as [MoneyKind, ...MoneyKind[]]), scope, cents: z.int().check(z.minimum(-MAX), z.maximum(MAX)), date: day,
      from: z.optional(words(120)), note: z.optional(words(500)), hours: z.optional(z.number().check(z.gt(0), z.lte(100_000))),
      line: z.optional(z.object({ key: z.string().check(z.regex(PRICE_KEY)), quantity: z.number().check(z.gt(0), z.lte(10_000_000)), includes: z.enum(['installed', 'material']) })),
    }).check(z.refine((x) => x.cents > 0 || (x.kind === 'change' && x.cents < 0))),
    kept: z.object({ id, label: words(120), at: z.string().check(z.refine((x) => Number.isFinite(Date.parse(x))), z.maxLength(40)), cents: z.int().check(z.minimum(0), z.maximum(MAX)), parts: z.partialRecord(scope, z.int().check(z.minimum(0), z.maximum(MAX))), open: z.array(scope).check(z.maxLength(70)) }),
    day,
  };
}
