/**
 * The last material-matching check, shared by Products and prices (which runs it) and the
 * report builder (which reports from it). Kept per session in memory; the design keeps only
 * approvals and requirements.
 */
import { useSyncExternalStore } from 'react';
import type { SupplierTerms, TaxRate } from '@contain3r/catalog';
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
