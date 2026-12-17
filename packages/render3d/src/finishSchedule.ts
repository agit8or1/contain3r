/**
 * Finish schedule (realistic-renderer directive §4, §9, §13): the finish of every surface of every
 * item that has one, as the 3D view draws it: the item's own choice, else the renderer's default.
 * Rows group items that share level, surface, finish, colour and source. A finish is a selection,
 * not a product: the schedule carries no price, brand or quantity.
 */
import {
  FINISHES,
  FINISH_SURFACES,
  FINISH_SURFACE_LABELS,
  OUTDOOR_DEFS,
  WALL_DEFS,
  containerLabel,
  finishSurfacesOf,
  type Design,
  type Entity,
  type FinishChoice,
  type FinishSurface,
} from '@contain3r/model/v4';
import { finishForBucket, siteDefaultFinish } from './materials.js';
import type { Bucket } from './parts.js';

export interface FinishScheduleRow {
  /** level name, or "Site" for the ground */
  level: string;
  /** surface label, e.g. "Exterior walls" */
  surface: string;
  /** finish label from the catalog */
  finish: string;
  /** #rrggbb for a paintable finish with a chosen colour; '' otherwise */
  colour: string;
  /** whether the finish is paintable (a colour applies) */
  paintable: boolean;
  /** item names and how many of each, in design order */
  items: { name: string; count: number }[];
  /** true: chosen in the design; false: the default the 3D view draws */
  chosen: boolean;
}

/** The scene bucket that draws a surface of an item (its default finish comes from there). */
function bucketOf(e: Entity, surface: FinishSurface): Bucket | 'gable' {
  if (e.kind === 'wall') return 'wall';
  if (e.kind === 'outdoor') {
    const d = OUTDOOR_DEFS[e.type];
    const k = d.kind;
    if (k === 'site') return d.site === 'fence' ? 'fence' : 'paving';
    if (k === 'deck') return 'deck';
    if (k === 'stairs') return 'stair';
    return e.type === 'roofFlat' ? 'roof' : 'gable';
  }
  const map: Record<FinishSurface, Bucket> = {
    exterior: 'container',
    interiorWalls: 'lining',
    floor: 'floor',
    ceiling: 'ceiling',
    roof: 'roof',
    trim: 'trim',
  };
  return map[surface];
}

/** The finish a surface of an item is drawn with, and whether the design chose it. */
export function surfaceFinish(e: Entity, surface: FinishSurface): { choice: FinishChoice; chosen: boolean } {
  const own = (e as { finishes?: Partial<Record<FinishSurface, FinishChoice>> }).finishes?.[surface];
  if (own) return { choice: own, chosen: true };
  return { choice: finishForBucket(bucketOf(e, surface), undefined, e.kind, siteDefaultFinish(e)), chosen: false };
}

/** The name an item goes by in the schedule: its own label, else its type. */
function itemName(e: Entity): string {
  switch (e.kind) {
    case 'container':
      return e.label?.trim() || containerLabel({ spec: e.spec, ...(e.custom ? { custom: e.custom } : {}) });
    case 'wall':
      return WALL_DEFS[e.type].label;
    case 'outdoor':
      return OUTDOOR_DEFS[e.type].label;
    default:
      return e.kind;
  }
}

export function finishSchedule(doc: Design): FinishScheduleRow[] {
  const levelIndex = new Map(doc.levels.map((l, i) => [l.id, i]));
  type Acc = FinishScheduleRow & { li: number; si: number; names: Map<string, number> };
  const rows = new Map<string, Acc>();
  for (const e of Object.values(doc.entities)) {
    const surfaces = finishSurfacesOf(e);
    if (!surfaces.length) continue;
    const li = levelIndex.get(e.levelId) ?? doc.levels.length;
    const name = itemName(e);
    for (const sf of surfaces) {
      const { choice, chosen } = surfaceFinish(e, sf);
      const def = FINISHES[choice.id];
      const colour = def.paintable && choice.color ? choice.color.toLowerCase() : '';
      const key = [li, sf, choice.id, colour, chosen].join('|');
      let r = rows.get(key);
      if (!r) {
        r = {
          level: doc.levels[li]?.name ?? '',
          surface: FINISH_SURFACE_LABELS[sf],
          finish: def.label,
          colour,
          paintable: def.paintable,
          items: [],
          chosen,
          li,
          si: FINISH_SURFACES.indexOf(sf),
          names: new Map(),
        };
        rows.set(key, r);
      }
      r.names.set(name, (r.names.get(name) ?? 0) + 1);
    }
  }
  const out = [...rows.values()]
    .sort((a, b) => a.li - b.li || a.si - b.si || Number(b.chosen) - Number(a.chosen) || a.finish.localeCompare(b.finish) || a.colour.localeCompare(b.colour))
    .map((r): FinishScheduleRow => ({
      level: r.level,
      surface: r.surface,
      finish: r.finish,
      colour: r.colour,
      paintable: r.paintable,
      items: [...r.names].map(([name, count]) => ({ name, count })),
      chosen: r.chosen,
    }));
  const ground = doc.site?.ground;
  out.push({
    level: 'Site',
    surface: 'Ground',
    finish: FINISHES[ground ?? 'grass'].label,
    colour: '',
    paintable: false,
    items: [{ name: 'Site ground', count: 1 }],
    chosen: !!ground,
  });
  return out;
}
