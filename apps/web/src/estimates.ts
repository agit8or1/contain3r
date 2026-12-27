/**
 * Estimates for the cost dashboard, the cost bar and the alternatives: computed once per design
 * object and products check (designs are immutable), so the panels can ask as often as they draw.
 */
import { useDeferredValue, useMemo, useState } from 'react';
import { TakeoffV2Engine, compareEstimates, computeTakeoffV2, projectEstimate, type EstimateChange, type PriceBook, type ProjectEstimate, type TakeoffV2 } from '@contain3r/engine';
import type { AlternativeDesign, Design } from '@contain3r/model/v4';
import { useMatching } from './matchingStore';
import { priceBook } from './priceBook';
import { useStore, useUi } from './ui/hooks';

type AnyDesign = Design | AlternativeDesign;
const takeoffs = new WeakMap<AnyDesign, TakeoffV2>();
const cache = new WeakMap<AnyDesign, { prices: PriceBook | null; est: ProjectEstimate }>();
export function estimateOf(doc: AnyDesign, prices: PriceBook | null, takeoff?: TakeoffV2): ProjectEstimate {
  const hit = cache.get(doc);
  if (hit && hit.prices === prices) return hit.est;
  let t = takeoff ?? takeoffs.get(doc);
  if (!t) takeoffs.set(doc, (t = computeTakeoffV2(doc as Design)));
  const est = projectEstimate({ doc, takeoff: t, prices, now: new Date() });
  cache.set(doc, { prices, est });
  return est;
}

const live = new TakeoffV2Engine();
/** the design on screen; follows a drag as it happens (the editor's own takeoff waits for the drop) */
export function useEstimate(): { est: ProjectEstimate; prices: PriceBook | null; doc: Design } {
  const s = useStore();
  const { derived } = useUi();
  const prices = priceBook(useMatching());
  const doc = useDeferredValue(s.doc);
  const dragging = s.inTransaction;
  const est = useMemo(() => estimateOf(doc, prices, dragging || doc !== s.doc ? live.update(doc) : derived.takeoff2), [doc, prices, dragging, derived.takeoff2, s.doc]);
  return { est, prices, doc };
}

/** the change made by the last edit that altered the estimate */
export function useLastChange(est: ProjectEstimate, projectId: string): EstimateChange | null {
  const [h, setH] = useState<{ id: string; est: ProjectEstimate; change: EstimateChange | null }>({ id: projectId, est, change: null });
  if (h.est !== est || h.id !== projectId) {
    const c = h.id === projectId ? compareEstimates(h.est, est) : null;
    const next = { id: projectId, est, change: c && c.items.length ? c : h.id === projectId ? h.change : null };
    setH(next);
    return next.change;
  }
  return h.change;
}
