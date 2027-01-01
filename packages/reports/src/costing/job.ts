/**
 * Quotes side by side, and what was ordered and paid against the estimate (cost directive, sections 65 and 66). Quotes
 * are compared on the same parts: what one leaves out is named and, where the estimate has a figure, put on top of it.
 */
import { BID_PARTS, BID_PART_IDS, COST_SCOPES, COST_SCOPE_IDS, FIXED_SCOPES, type Bid, type CostScope, type Costing, type Design, type KeptEstimate, type MoneyEntry, type PriceNote } from '@contain3r/model/v4';
import { planCost, type PlanCost } from '../costs.js';
import { openScopes, scopeLines } from './scopes.js';

export interface BidLine {
  bid: Bid;
  expired: boolean;
  /** parts another quote of the group has and this one does not */
  missing: { id: CostScope; label: string; /** what the estimate has for it; null: no price */ cents: number | null }[];
  /** the quote with the estimate for what it misses; null: one of those has no price */
  sameCents: number | null;
  /** to ask before it is compared or chosen */
  ask: string[];
  /** its own sum is the lowest of the group, yet it has less in it than another */
  lowButLess: boolean;
}
export interface BidGroup { scopes: CostScope[]; lines: BidLine[] }

/** Quotes that share a part of the project, each group on all parts that any of them has. */
export function compareBids(d: Design, today: string): BidGroup[] {
  const bids = d.costing?.bids ?? [];
  // the estimate as it is without any quote chosen: a quote is not compared with itself
  const free = { ...d, costing: { ...d.costing, bids: [] } } as Design;
  const lines = bids.length ? new Map(scopeLines(planCost(free)).map((x) => [x.id, x])) : new Map();
  const groups: Bid[][] = [];
  for (const b of bids) {
    const mine = groups.filter((g) => g.some((x) => x.scopes.some((s) => b.scopes.includes(s))));
    for (const g of mine) groups.splice(groups.indexOf(g), 1);
    groups.push([...mine.flat(), b]);
  }
  return groups.map((g): BidGroup => {
    const scopes = COST_SCOPE_IDS.filter((s) => g.some((b) => b.scopes.includes(s)));
    const least = Math.min(...g.map((b) => b.cents));
    return {
      scopes,
      lines: g.map((bid): BidLine => {
        const missing = scopes.filter((s) => !bid.scopes.includes(s)).map((id) => ({ id, label: COST_SCOPES[id], cents: lines.get(id)?.cents ?? null }));
        const has = (b: Bid) => BID_PART_IDS.filter((p) => b.has[p] === 'in').length;
        const unsaid = BID_PART_IDS.filter((p) => !bid.has[p]).map((p) => BID_PARTS[p].toLowerCase());
        const out = BID_PART_IDS.filter((p) => bid.has[p] === 'out').map((p) => BID_PARTS[p].toLowerCase());
        return {
          bid, missing, expired: !!bid.validTo && bid.validTo < today,
          sameCents: missing.some((m) => m.cents === null) || out.length || unsaid.length || bid.without ? null : bid.cents + missing.reduce((t, m) => t + m.cents!, 0),
          ask: [
            ...(out.length ? [`what it costs more with ${out.join(', ')}`] : []), ...(unsaid.length ? [`whether it has ${unsaid.join(', ')} in it`] : []), ...(bid.without ? [`what this costs: ${bid.without}`] : []),
            ...(bid.validTo ? [] : ['until when it holds']), ...(bid.product ? [] : ['which product and specification']), ...(bid.warranty ? [] : ['what warranty']),
          ],
          lowButLess: g.length > 1 && bid.cents === least && (missing.length > 0 || g.some((b) => has(b) > has(bid))),
        };
      }).sort((a, b) => a.bid.cents - b.bid.cents),
    };
  });
}

/** Take a quote into the estimate: others for the same parts, and what was said about those parts, go out. Null: it is for nothing that can be replaced. */
export function choosingBid(c: Costing | undefined, id: string): Pick<Costing, 'bids' | 'scopes'> | null {
  const bid = c?.bids?.find((b) => b.id === id);
  if (!bid || bid.scopes.some((s) => FIXED_SCOPES.has(s))) return null;
  const mine = new Set(bid.scopes);
  return {
    bids: c!.bids!.map((b) => { const { chosen: _was, ...rest } = b; void _was; return b.id === id || (b.chosen && !b.scopes.some((s) => mine.has(s))) ? { ...rest, chosen: true as const } : rest; }),
    scopes: Object.fromEntries(Object.entries(c?.scopes ?? {}).filter(([s]) => !mine.has(s as CostScope))),
  };
}

/** The estimate of this day, to be kept as it is. */
export function keepEstimate(c: PlanCost, id: string, label: string, at: Date): KeptEstimate {
  const lines = scopeLines(c);
  return {
    id, label, at: at.toISOString(), cents: c.totalCents + c.added.reduce((t, a) => t + a.cents, 0),
    parts: Object.fromEntries(lines.filter((x) => x.cents !== null).map((x) => [x.id, x.cents!])), open: openScopes(lines).map((x) => x.id),
  };
}

export interface JobLine {
  id: CostScope;
  label: string;
  /** in the first estimate kept; null: none kept, or no price in it */
  originalCents: number | null;
  /** its money is in the sum of another part, as this says; then it has no figure of its own */
  within: string | null;
  /** in the estimate of today */
  nowCents: number | null;
  orderedCents: number;
  invoicedCents: number;
  paidCents: number;
  /** ordered, or billed beyond the orders */
  committedCents: number;
  done: string | null;
  /** what it will have cost; null: no price and nothing ordered */
  forecastCents: number | null;
  hours: number;
}
export interface JobMoney {
  lines: JobLine[];
  originalCents: number | null;
  nowCents: number;
  committedCents: number;
  paidCents: number;
  /** of all with a figure: what is named in `open` comes on top */
  forecastCents: number;
  toPayCents: number;
  open: string[];
  /** the budget less what is committed; null: no budget */
  budgetLeftCents: number | null;
  budgetEndCents: number | null;
}
/** Orders, bills and payments for each part, against the first and the present estimate. */
export function jobMoney(d: Design, c: PlanCost = planCost(d)): JobMoney {
  const all = d.costing?.ledger ?? [];
  const first = d.costing?.kept?.[0];
  const now = scopeLines(c);
  const sum = (xs: readonly MoneyEntry[], ...k: MoneyEntry['kind'][]) => xs.filter((x) => k.includes(x.kind)).reduce((t, x) => t + x.cents, 0);
  const lines = now.map((x): JobLine => {
    const mine = all.filter((e) => e.scope === x.id);
    const receipts = sum(mine, 'receipt');
    const ordered = sum(mine, 'order', 'change');
    const invoiced = sum(mine, 'invoice');
    const paid = sum(mine, 'deposit', 'payment') + receipts;
    const committed = Math.max(ordered, invoiced, paid - receipts) + receipts;
    const done = d.costing?.done?.[x.id] ?? null;
    const planned = x.cents;
    return {
      id: x.id, label: x.label, originalCents: first?.parts[x.id] ?? null, within: x.state === 'within' ? x.why : null, nowCents: planned, orderedCents: ordered, invoicedCents: invoiced + receipts, paidCents: paid, committedCents: committed, done,
      // finished: what was billed or paid is what it cost; until then no less than the estimate
      forecastCents: done ? (mine.length ? Math.max(invoiced + receipts, paid) : planned) : planned === null && !mine.length ? null : Math.max(planned ?? 0, committed),
      hours: mine.reduce((t, e) => t + (e.hours ?? 0), 0),
    };
  });
  const total = (f: (x: JobLine) => number | null) => lines.reduce((t, x) => t + (f(x) ?? 0), 0);
  const [forecast, paid, committed] = [total((x) => x.forecastCents), total((x) => x.paidCents), total((x) => x.committedCents)];
  const budget = d.budget?.totalCents;
  const building = d.costing?.budget?.scope !== 'all-in';
  // a budget for the building does not pay for the land or the loan
  const apart = building ? lines.filter((x) => x.id === 'land' || x.id === 'financing') : [];
  const less = (f: (x: JobLine) => number | null) => apart.reduce((t, x) => t + (f(x) ?? 0), 0);
  const open = openScopes(now).filter((x) => !d.costing?.done?.[x.id]).map((x) => x.label);
  return {
    lines, originalCents: first?.cents ?? null, nowCents: c.totalCents + c.added.reduce((t, a) => t + a.cents, 0), committedCents: committed, paidCents: paid, forecastCents: forecast, toPayCents: Math.max(0, forecast - paid), open,
    budgetLeftCents: budget === undefined ? null : budget - committed + less((x) => x.committedCents), budgetEndCents: budget === undefined ? null : budget - forecast + less((x) => x.forecastCents),
  };
}

/** What one unit really cost, from bills and receipts that say how much they are for: offered as prices of the owner's own, used only when they are taken over. */
export function paidPrices(d: Design, c: PlanCost = planCost(d)): PriceNote[] {
  return (d.costing?.ledger ?? []).flatMap((e): PriceNote[] => {
    const unit = c.rows.find((r) => r.key === e.line?.key)?.unit;
    if (!e.line || (e.kind !== 'invoice' && e.kind !== 'receipt') || (unit !== 'ea' && unit !== 'sf' && unit !== 'lf')) return [];
    const cents = Math.round(e.cents / e.line.quantity);
    return cents > 0 ? [{ key: e.line.key, cents, unit, supplier: e.from ?? 'paid on this project', date: e.date, includes: e.line.includes }] : [];
  });
}

const COST_INPUTS = ['id', 'entities', 'levels', 'allowances', 'rates', 'conditions', 'containerSupply', 'roofing', 'insulation', 'weatherproofing', 'foundation', 'waterHeater', 'budget', 'spaces'] as const;
/** Something a price or a ranking by cost is made from is different: what was worked out before is out of date. Keeping a plan or a note is no such change. */
export const costInputsChanged = (was: Design, now: Design): boolean => {
  if (COST_INPUTS.some((k) => (was as unknown as Record<string, unknown>)[k] !== (now as unknown as Record<string, unknown>)[k])) return true;
  // payments, kept estimates and quotes that were not chosen change no price
  const prices = (d: Design) => { const { ledger: _l, kept: _k, done: _d, bids, ...rest } = d.costing ?? {}; void _l; void _k; void _d; return JSON.stringify([rest, (bids ?? []).filter((b) => b.chosen)]); };
  return was.costing !== now.costing && prices(was) !== prices(now);
};
