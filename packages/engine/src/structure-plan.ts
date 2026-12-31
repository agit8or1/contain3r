/**
 * Preliminary steel cut list (construction estimating directive §4: "steel stock cutting
 * optimization … do not assume multiple short stock sections can be spliced into a longer
 * structural member"). Pure: the schedule's pieces cut from each stock length entered for the
 * section, never spliced; a piece longer than every stock length is listed, not supplied.
 */
import { cutStock, KERF_MM, type StockResult } from './linear.js';
import type { ContainerEntity, Design, OpeningEntity } from '@contain3r/model/v4';
import { openingNeighbour, openingPieces, removalPieces, type SteelCut } from '@contain3r/geometry';
import { interiorSize, type TakeoffV2 } from './takeoff2/engine.js';
import { steelSchedule, structureChecks, structuralElements, type ScheduleSection, type StructuralElement, type StructureFlag } from './structure.js';

const FT = 304.8;

export interface SectionCutPlan {
  sectionId: string;
  designation: string;
  results: StockResult[];
  /** least length bought among the results that supply every piece; null when none can */
  recommended: string | null;
  /** no stock lengths entered: no cut list */
  noStock: boolean;
}

export function steelCutPlan(sections: readonly ScheduleSection[], kerfMm = KERF_MM): SectionCutPlan[] {
  return sections
    .filter((s) => s.pieces.length)
    .map((s) => {
      const stock = (s.section.stockFt ?? []).map((f) => ({ id: `${f}ft`, label: `${f} ft`, lengthMm: f * FT, system: 'imperial' as const }));
      const results = stock.map((st) => cutStock(s.pieces, st, kerfMm, { splice: false }));
      const ok = results.filter((r) => !r.tooLong.length);
      const best = ok.reduce<StockResult | null>((b, r) => (!b || r.boughtMm < b.boughtMm - 1e-6 || (Math.abs(r.boughtMm - b.boughtMm) <= 1e-6 && r.stock.lengthMm < b.stock.lengthMm) ? r : b), null);
      return { sectionId: s.section.id, designation: s.section.designation, results, recommended: best ? best.stock.id : null, noStock: !stock.length };
    });
}

/* ------------------------------------------------------------------ the whole structure report (editor panel, reports) */


/** every steel cut of the design, as the takeoff makes them (removals and openings in container walls) */
export function designSteelCuts(doc: Design): SteelCut[] {
  const heightOf = (c: ContainerEntity) => interiorSize(c).H;
  const containers = Object.values(doc.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  const out: SteelCut[] = [];
  for (const e of Object.values(doc.entities)) {
    if (e.kind === 'opening' && e.hostId) {
      const host = doc.entities[e.hostId];
      if (host?.kind !== 'container') continue;
      const nb = openingNeighbour(e, host, containers.filter((c) => c !== host && c.levelId === host.levelId));
      const ro = Object.values(doc.selections ?? {}).find((s) => s.slot === 'main' && s.entityId === e.id)?.product.roughOpening;
      out.push({ ownerId: e.id, kind: 'opening', pieces: openingPieces(e, host, nb, ro ? ro.widthMm : e.widthMm, ro ? ro.heightMm : e.heightMm, heightOf) });
    } else if (e.kind === 'join') {
      const a = doc.entities[e.a];
      const b = doc.entities[e.b];
      if (a?.kind === 'container' && b?.kind === 'container') out.push({ ownerId: e.id, kind: 'removal', pieces: removalPieces(a, b, e, heightOf) });
    }
  }
  return out;
}

/** less than this of both is a touch, not a place cut twice */
const TWICE_MM = 5;
/**
 * Openings drawn twice in a wall that two containers share, one in each container (brief of 2026-12-31, section 20).
 * One opening there already cuts both walls: the second is another entry in the steel schedule, with its own frame.
 * Two openings in the same container's wall are not meant: those overlap, which is another fault.
 */
export function openingsTwice(d: Design): [OpeningEntity, OpeningEntity][] {
  const through = designSteelCuts(d).filter((c) => c.kind === 'opening' && c.pieces.length > 1);
  const out: [OpeningEntity, OpeningEntity][] = [];
  through.forEach((a, i) => {
    for (const b of through.slice(i + 1)) {
      const [p, q] = [d.entities[a.ownerId] as OpeningEntity, d.entities[b.ownerId] as OpeningEntity];
      if (p.hostId === q.hostId) continue;
      const same = a.pieces.some((x) => b.pieces.some((y) => x.wall === y.wall && Math.min(x.rect.to, y.rect.to) - Math.max(x.rect.from, y.rect.from) > TWICE_MM && Math.min(x.rect.h1, y.rect.h1) - Math.max(x.rect.h0, y.rect.h0) > TWICE_MM));
      if (same) out.push([p, q]);
    }
  });
  return out;
}

export interface StructureReport {
  elements: StructuralElement[];
  flags: StructureFlag[];
  schedule: ReturnType<typeof steelSchedule>;
  cutPlan: SectionCutPlan[];
  /** weld length by category and place (from the takeoff), ft */
  welds: { itemKey: string; label: string; lf: number; gaps: number }[];
}

/** elements, flags, the steel schedule and cut list, weld totals: one pass over the takeoff */
export function structureReport(doc: Design, takeoff: Pick<TakeoffV2, 'records'>): StructureReport {
  const cuts = designSteelCuts(doc);
  const elements = structuralElements(doc, cuts);
  const foam = takeoff.records.some((r) => r.itemKey.startsWith('insulation.spray-foam') && (r.required ?? 0) > 0);
  const heightOf = (id: string) => {
    const c = doc.entities[id];
    return c?.kind === 'container' ? interiorSize(c).H : Infinity;
  };
  const schedule = steelSchedule(doc, takeoff.records);
  const welds = new Map<string, { itemKey: string; label: string; lf: number; gaps: number }>();
  for (const r of takeoff.records) {
    if (r.slot !== 'connection.method' || !/^weld\.[a-z-]+\.(shop|site)$/.test(r.itemKey)) continue;
    const w = welds.get(r.itemKey) ?? { itemKey: r.itemKey, label: r.label.replace(/\s*\(weld length\)$/, ''), lf: 0, gaps: 0 };
    if (r.required === null) w.gaps++;
    else w.lf += r.required;
    welds.set(r.itemKey, w);
  }
  return { elements, flags: structureChecks(doc, elements, heightOf, foam), schedule, cutPlan: steelCutPlan(schedule.sections), welds: [...welds.values()].sort((a, b) => (a.itemKey < b.itemKey ? -1 : 1)) };
}
