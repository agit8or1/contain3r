/**
 * The last material-matching check, shared by Products and prices (which runs it) and the
 * report builder (which reports from it). Kept per session in memory; the design keeps only
 * approvals and requirements.
 */
import { useSyncExternalStore } from 'react';
import { summariseMatches, type MatchResult, type SupplierTerms, type TaxRate } from '@contain3r/catalog';
import type { SupplierContact } from '@contain3r/reports';

export interface MatchingSnapshot {
  zip: string | null;
  checkedAt: string;
  /** takeoff design revision the check was run for */
  designRevision: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  results: Record<string, any>[];
  terms: Map<string, SupplierTerms>;
  /** supplier websites and branches (shopping lists) */
  contacts: SupplierContact[];
  taxRate: TaxRate | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  summary: Record<string, any>;
  pickup: boolean;
  /** when items were last re-checked on their own (checkedAt stays the time of the last full check, the oldest price) */
  partialCheckedAt?: string;
}

/** What a check of some items returns, before it is merged into the last full check. */
export interface PartialCheck {
  checkedAt: string;
  /** takeoff revision the re-check was made for */
  designRevision: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  results: Record<string, any>[];
  terms: Map<string, SupplierTerms>;
  contacts: SupplierContact[];
  taxRate: TaxRate | null;
}

/**
 * Merges a re-check of some items into the last full check: those rows are replaced in place
 * (and stamped with their own check time), every other row is kept as it was, supplier terms and
 * contacts are updated, and the summary is recomputed from the merged rows. Rows the full check
 * did not have are added at the end.
 */
export function mergeMatching(prev: MatchingSnapshot, part: PartialCheck): MatchingSnapshot {
  const fresh = new Map(part.results.map((r) => [String(r.itemKey), { ...r, checkedAt: part.checkedAt }]));
  const results = prev.results.map((r) => fresh.get(String(r.itemKey)) ?? r);
  const had = new Set(prev.results.map((r) => String(r.itemKey)));
  for (const [k, r] of fresh) if (!had.has(k)) results.push(r);
  const terms = new Map(prev.terms);
  for (const [k, t] of part.terms) terms.set(k, t);
  const contacts = new Map(prev.contacts.map((c) => [c.supplierId, c]));
  for (const c of part.contacts) contacts.set(c.supplierId, c);
  return {
    ...prev,
    designRevision: part.designRevision,
    results,
    terms,
    contacts: [...contacts.values()],
    taxRate: part.taxRate,
    summary: summariseMatches(results as MatchResult[]) as unknown as MatchingSnapshot['summary'],
    partialCheckedAt: part.checkedAt,
  };
}

/**
 * Whether a re-check of some items can be merged into this check: every takeoff item (with a
 * quantity) has a row with the same unit and quantity, and there is no row for an item that is
 * gone, so the rows not re-checked are still right. Edits that change no quantity (approvals,
 * requirements) keep a check mergeable.
 */
export function mergeable(
  snapshot: MatchingSnapshot | null,
  items: readonly { itemKey: string; unit: string; quantity: number }[],
): boolean {
  if (!snapshot) return false;
  const rows = new Map(snapshot.results.map((r) => [String(r.itemKey), r]));
  if (rows.size !== items.length) return false;
  return items.every((i) => {
    const r = rows.get(i.itemKey);
    return !!r && r.unit === i.unit && r.quantity === i.quantity;
  });
}

/** Suppliers offering any product to the given items (approved, suggested or other options). */
export function suppliersOf(snapshot: MatchingSnapshot, itemKeys: Iterable<string>): string[] {
  const want = new Set(itemKeys);
  const out = new Set<string>();
  for (const r of snapshot.results)
    if (want.has(String(r.itemKey)))
      for (const o of [r.approved, r.recommended, ...(r.options ?? [])]) if (o?.supplierId) out.add(String(o.supplierId));
  return [...out];
}

let current: MatchingSnapshot | null = null;
const listeners = new Set<() => void>();

export function setMatching(s: MatchingSnapshot | null): void {
  current = s;
  for (const l of listeners) l();
}
export const getMatching = (): MatchingSnapshot | null => current;

export function useMatching(): MatchingSnapshot | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
