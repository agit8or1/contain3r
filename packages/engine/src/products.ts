/**
 * Product-to-design checks and schedules (C2). Everything is DERIVED from the design on demand:
 * fit is recomputed against the opening as it is now, so moving or resizing an opening can never
 * leave a stale "fits". Nothing here edits the design.
 */
import { checkFit, type FitResult, type SpecClaim } from '@contain3r/catalog';
import { DOOR_COLORS, DOOR_FINISHES, DOOR_STYLES, OPENING_DEFS, resolveDoor, type Design, type OpeningEntity, type ProductRef, type ProductSelection } from '@contain3r/model/v4';

export type SelectionStatus = { selection: ProductSelection; state: 'orphaned' } | { selection: ProductSelection; state: 'checked'; fit: FitResult };

/** Claims for the fit check from the snapshot carried in the design (values with their source). */
function claimsFrom(p: ProductRef): SpecClaim[] {
  const out: SpecClaim[] = [];
  const add = (key: string, mm: number, source: string) => out.push({ key, value: mm, unit: 'mm', verification: { level: p.level, source: { kind: 'user', ref: source } } } as SpecClaim);
  if (p.roughOpening) {
    add('rough-opening-width', p.roughOpening.widthMm, p.roughOpening.source);
    add('rough-opening-height', p.roughOpening.heightMm, p.roughOpening.source);
  }
  if (p.unitSize) {
    add('width', p.unitSize.widthMm, p.unitSize.source);
    add('height', p.unitSize.heightMm, p.unitSize.source);
  }
  return out;
}

export function selectionStatuses(d: Design): SelectionStatus[] {
  const out: SelectionStatus[] = [];
  for (const sel of Object.values(d.selections ?? {})) {
    const e = d.entities[sel.entityId];
    if (!e || e.kind !== 'opening') out.push({ selection: sel, state: 'orphaned' });
    else out.push({ selection: sel, state: 'checked', fit: checkFit({ specs: claimsFrom(sel.product) }, { widthMm: e.widthMm, heightMm: e.heightMm }) });
  }
  return out;
}

export interface ScheduleRow {
  mark: string; // D-01, W-01 … numbered per kind in level order
  entityId: string;
  kind: 'door' | 'window';
  typeLabel: string;
  /** doors: style · finish · colour (· hinge side), from the door options and type defaults */
  doorSpec?: string;
  levelName: string;
  widthMm: number;
  heightMm: number;
  sillMm: number;
  product: { name: string; manufacturer: string; model?: string; level: ProductRef['level']; source: string; substitutionOf?: string; synthetic?: true } | null;
  fit: FitResult['status'] | null;
  fitMessage: string | null;
  /** Prices are never carried in the design file: the schedule shows "No price" until P1. */
  price: null;
}

/** A door's options in words for schedules: "Shaker · Painted on site · #f5f5f0 · hinged at the end". */
export function doorSpecOf(o: Extract<Design['entities'][string], { kind: 'opening' }>): string | null {
  const d = resolveDoor(o);
  if (!d) return null;
  const colour = DOOR_COLORS.find(([c]) => c === d.color)?.[1] ?? d.color;
  const parts = [DOOR_STYLES[d.style].label, DOOR_FINISHES[d.finish].label, colour];
  if (d.operation === 'swing') parts.push(d.hinge === 'end' ? 'hinged at the end' : 'hinged at the start');
  else if (d.operation === 'pocket' || d.operation === 'barn') parts.push(d.hinge === 'end' ? 'opens to the end' : 'opens to the start');
  return parts.join(' · ');
}

/** Door and window schedule: every opening, with its selected product (or none) and fit. */
export function openingSchedule(d: Design): ScheduleRow[] {
  const levelIdx = new Map(d.levels.map((l, i) => [l.id, i]));
  const levelName = new Map(d.levels.map((l) => [l.id, l.name]));
  const byEntity = new Map(selectionStatuses(d).filter((s) => s.state === 'checked').map((s) => [s.selection.entityId, s]));
  const openings = Object.values(d.entities)
    .filter((e): e is OpeningEntity => e.kind === 'opening' && e.type !== 'cutout')
    .sort((a, b) => (levelIdx.get(a.levelId) ?? 0) - (levelIdx.get(b.levelId) ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const counters = { door: 0, window: 0 };
  return openings.map((o) => {
    const def = OPENING_DEFS[o.type];
    const n = ++counters[def.kind];
    const st = byEntity.get(o.id);
    const p = st?.selection.product;
    return {
      mark: `${def.kind === 'door' ? 'D' : 'W'}-${String(n).padStart(2, '0')}`,
      entityId: o.id,
      kind: def.kind,
      typeLabel: def.label,
      ...(doorSpecOf(o) ? { doorSpec: doorSpecOf(o)! } : {}),
      levelName: levelName.get(o.levelId) ?? '',
      widthMm: o.widthMm,
      heightMm: o.heightMm,
      sillMm: o.sillMm,
      product: p
        ? { name: p.name, manufacturer: p.manufacturer, ...(p.model ? { model: p.model } : {}), level: p.level, source: p.source, ...(st!.selection.substitutionOf ? { substitutionOf: st!.selection.substitutionOf } : {}), ...(p.synthetic ? { synthetic: true as const } : {}) }
        : null,
      fit: st && st.state === 'checked' ? st.fit.status : null,
      fitMessage: st && st.state === 'checked' ? st.fit.message : null,
      price: null,
    };
  });
}
