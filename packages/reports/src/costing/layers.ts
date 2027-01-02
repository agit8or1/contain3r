/**
 * What each layer of the walls, roof and floor costs for a square foot (cost directive, section 46), at the rates the estimate
 * uses. It explains the estimate and is never added to it; a layer the estimate has no rate for is named without a price.
 */
import { SURFACE_LABELS, type Design, type InsulationLayer } from '@contain3r/model/v4';
import { assemblySchedule } from '@contain3r/engine';
import type { PlanCost } from '../costs.js';

export interface LayerCost { mark: string; surface: string; name: string; areaSf: number; /** cents a square foot; null: no rate in the estimate */ cents: number | null }
const SIDING = ['plan.outSidingCement', 'plan.outSidingVinyl', 'plan.outSidingMetal', 'plan.outSidingWood'];
export function layerCosts(d: Design, cost: PlanCost): LayerCost[] {
  const rates = new Map<string, number>();
  for (const r of cost.rows) if (!rates.has(r.key)) rates.set(r.key, r.rateCents);
  const rate = (k: string) => rates.get(k) ?? null;
  const plus = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b);
  const price = (l: InsulationLayer, up: boolean): number | null => {
    switch (l.kind) {
      case 'siding': {
        // one kind of siding in the estimate: that one; several: it is not known which is here
        const has = SIDING.filter((k) => rates.has(k));
        return has.length === 1 ? rate(has[0]!) : null;
      }
      case 'ventilated-cavity': return rate('plan.outBattens');
      case 'air-water-barrier': return up ? null : rate('plan.outWrap');
      case 'rigid-board': {
        if (!l.thicknessMm) return null;
        const more = Math.max(0, Math.round((l.thicknessMm / 25.4) * 10) / 10 - 1);
        return more ? plus(rate('plan.finBoardFoam'), rate('plan.finBoardMore') === null ? null : Math.round(more * rate('plan.finBoardMore')!)) : rate('plan.finBoardFoam');
      }
      case 'spray-foam-closed': { const r = rate('plan.finFoam'); return r === null || !l.thicknessMm ? null : Math.round((r * l.thicknessMm) / 25.4); }
      case 'batt': return rate(l.batt === 'mineral-wool' ? 'plan.finBattWool' : 'plan.finBattGlass');
      case 'service-cavity': return l.framing === 'none' ? null : up ? rate('plan.finCeilingFrame') : rate(/stud/.test(l.framing ?? '') ? 'plan.finLiningSteel' : 'plan.finLining');
      case 'drywall': return rate(up ? 'plan.finBoardCeiling' : 'plan.finBoardWall');
      case 'interior-finish': return rate(up ? 'plan.finPaintCeiling' : 'plan.finPaintWall');
      default: return null;
    }
  };
  return assemblySchedule(d).flatMap((b) => b.layers.filter((x) => x.where !== 'steel').map((x): LayerCost => ({ mark: b.mark, surface: SURFACE_LABELS[b.surface], name: x.name, areaSf: b.areaMm2 / 92903.04, cents: price(x.layer, b.surface === 'roof' || b.surface === 'ceiling-shared') })));
}
