/**
 * Contractor pricing (owner request 2026-12-18: "option to include contractor(s) pricing for
 * electrical, plumbing, etc."). Trade contractors' prices sit beside the materials: per trade a
 * written QUOTE from the contractor, or the owner's own ESTIMATE (a budget figure, not a quote).
 * Each line can be included in the project total or left out. Nothing here is invented: there are
 * no default labour rates, an unpriced line stays "not priced" (never zero), and a quote past its
 * expiry date is shown as expired.
 *
 * A price that includes the trade's materials would count them twice if the same materials are
 * also approved in Products and prices: `contractorSummary` reports that overlap (by the takeoff
 * trades the contractor trade covers) so the owner can remove one of them. It never removes
 * anything itself.
 */
import * as z from 'zod/mini';

export const CONTRACTOR_TRADES = {
  general: { label: 'General contractor', takeoff: [] },
  electrical: { label: 'Electrical', takeoff: [] },
  plumbing: { label: 'Plumbing', takeoff: ['plumbing'] },
  hvac: { label: 'HVAC (heating and cooling)', takeoff: [] },
  steel: { label: 'Container modification and welding', takeoff: ['steel', 'fabrication', 'welding'] },
  foundations: { label: 'Foundations and concrete', takeoff: ['concrete', 'foundations'] },
  framing: { label: 'Framing and carpentry', takeoff: ['framing', 'finish carpentry'] },
  insulation: { label: 'Insulation', takeoff: ['insulation'] },
  drywall: { label: 'Drywall', takeoff: ['drywall'] },
  roofing: { label: 'Roofing', takeoff: ['roofing'] },
  openings: { label: 'Doors and windows (installation)', takeoff: ['openings'] },
  flooring: { label: 'Flooring', takeoff: ['flooring'] },
  tile: { label: 'Tile', takeoff: ['tile'] },
  painting: { label: 'Painting', takeoff: ['painting'] },
  cabinets: { label: 'Cabinets and countertops', takeoff: ['casework'] },
  decks: { label: 'Decks, porches and stairs', takeoff: ['decks', 'stairs'] },
  exterior: { label: 'Exterior coatings and trim', takeoff: ['exterior', 'sealing', 'coatings'] },
  site: { label: 'Site work and utilities', takeoff: [] },
  engineering: { label: 'Engineering and design', takeoff: [] },
  other: { label: 'Other', takeoff: [] },
} as const satisfies Record<string, { label: string; takeoff: readonly string[] }>;
export type ContractorTrade = keyof typeof CONTRACTOR_TRADES;
export const CONTRACTOR_TRADE_IDS = Object.keys(CONTRACTOR_TRADES) as ContractorTrade[];

/** quote: a written quote from the contractor; estimate: the owner's own budget figure */
export type ContractorBasis = 'quote' | 'estimate';
export const CONTRACTOR_BASIS_LABELS: Readonly<Record<ContractorBasis, string>> = {
  quote: 'Contractor’s quote',
  estimate: 'Your estimate (not a quote)',
};

export interface ContractorPrice {
  id: string;
  trade: ContractorTrade;
  /** the contractor's name (or empty while still looking) */
  contractor?: string;
  /** what the price covers, in words */
  scope?: string;
  /** whole price in US cents; absent = not priced yet (never counted as zero) */
  amountCents?: number;
  basis: ContractorBasis;
  /** the trade's materials are in the price (the overlap with approved products is shown) */
  includesMaterials: boolean;
  /** counted in the project total */
  include: boolean;
  /** date of the quote or estimate, YYYY-MM-DD */
  date?: string;
  /** a quote's expiry date, YYYY-MM-DD */
  expires?: string;
  notes?: string;
}

export const CONTRACTOR_LIMITS = { maxLines: 200, maxCents: 100_000_000_00 } as const;

const ymd = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/));
const text = (max: number) => z.string().check(z.maxLength(max));
export const contractorPriceSchema = z.object({
  id: z.string().check(z.regex(/^[A-Za-z0-9_-]{1,40}$/)),
  trade: z.enum(CONTRACTOR_TRADE_IDS as [ContractorTrade, ...ContractorTrade[]]),
  contractor: z.optional(text(200)),
  scope: z.optional(text(500)),
  amountCents: z.optional(z.int().check(z.minimum(0), z.maximum(CONTRACTOR_LIMITS.maxCents))),
  basis: z.enum(['quote', 'estimate']),
  includesMaterials: z.boolean(),
  include: z.boolean(),
  date: z.optional(ymd),
  expires: z.optional(ymd),
  notes: z.optional(text(1000)),
});

export interface ContractorLineStatus {
  id: string;
  trade: ContractorTrade;
  label: string;
  priced: boolean;
  expired: boolean;
  /** approved product totals (cents) of the takeoff trades this price also covers */
  overlapCents: number;
  overlapItems: string[];
}

export interface ContractorSummary {
  lines: ContractorLineStatus[];
  /** included and priced, in cents */
  includedCents: number;
  /** of which written quotes, and owner estimates */
  quotedCents: number;
  estimatedCents: number;
  /** included lines without a price (the total is then incomplete) */
  includedUnpriced: number;
  /** included quotes past their expiry date */
  expired: number;
  /** left out of the total */
  excluded: number;
  /** included lines whose price includes materials that are also approved as products */
  doubleCounted: number;
}

/**
 * Totals and warnings for the contractor lines.
 * `approved`: the approved products' priced totals per takeoff item, with the item's trade
 * (from the last Products and prices check); used only to find materials counted twice.
 */
export function contractorSummary(
  prices: Readonly<Record<string, ContractorPrice>> | undefined,
  now: Date,
  approved: readonly { itemKey: string; trade: string; extendedCents: number | null }[] = [],
): ContractorSummary {
  const today = now.toISOString().slice(0, 10);
  const out: ContractorSummary = { lines: [], includedCents: 0, quotedCents: 0, estimatedCents: 0, includedUnpriced: 0, expired: 0, excluded: 0, doubleCounted: 0 };
  const list = Object.values(prices ?? {}).sort((a, b) => CONTRACTOR_TRADE_IDS.indexOf(a.trade) - CONTRACTOR_TRADE_IDS.indexOf(b.trade) || a.id.localeCompare(b.id));
  for (const p of list) {
    const priced = typeof p.amountCents === 'number';
    const expired = p.basis === 'quote' && !!p.expires && p.expires < today;
    const covers = new Set<string>(CONTRACTOR_TRADES[p.trade].takeoff);
    const overlap = p.includesMaterials ? approved.filter((a) => covers.has(a.trade) && a.extendedCents !== null) : [];
    const line: ContractorLineStatus = {
      id: p.id,
      trade: p.trade,
      label: `${CONTRACTOR_TRADES[p.trade].label}${p.contractor ? `: ${p.contractor}` : ''}`,
      priced,
      expired,
      overlapCents: overlap.reduce((s, a) => s + a.extendedCents!, 0),
      overlapItems: overlap.map((a) => a.itemKey),
    };
    out.lines.push(line);
    if (!p.include) {
      out.excluded++;
      continue;
    }
    if (!priced) out.includedUnpriced++;
    else {
      out.includedCents += p.amountCents!;
      if (p.basis === 'quote') out.quotedCents += p.amountCents!;
      else out.estimatedCents += p.amountCents!;
    }
    if (expired) out.expired++;
    if (line.overlapItems.length) out.doubleCounted++;
  }
  return out;
}
