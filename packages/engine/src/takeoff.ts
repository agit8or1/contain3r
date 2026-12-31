/**
 * Quantity takeoff (Phase 2 scope: what the design itself determines) and placeholder
 * allowance roll-up. Pure and independent of the editor: input is a design, output is data.
 *
 * - Quantities are measured from the model: counts, wall lengths, outdoor areas and container
 *   footprints. Classes follow MATERIAL-ESTIMATING.md: `design-quantity` is read directly from
 *   the drawing; `preliminary-engineering` depends on engineering that has not been done
 *   (e.g. wall removals between combined containers).
 * - Allowances are the unsourced placeholder rates (ADR 0002), never estimates. Items without a
 *   placeholder (10' and 45' boxes, custom sizes, wall removals) are listed as "No price".
 *
 * `TakeoffEngine.update(doc)` is incremental: per-entity contributions are cached by object
 * identity (unchanged entities are the same objects after an Immer update), and per-level
 * footprints are reused while that level's containers are unchanged. The result always equals
 * `computeTakeoff(doc)` (property-tested).
 */
import {
  CONTAINER_SPECS,
  FURNITURE_DEFS,
  OPENING_DEFS,
  OUTDOOR_DEFS,
  type OutdoorEntity,
  WALL_DEFS,
  containerDims,
  deviceDef,
  defaultAllowances,
  sqMmToSqFt,
  mmToFt,
  type AllowanceTable,
  type ContainerEntity,
  type Design,
  type Entity,
} from '@contain3r/model/v4';
import { containerRect, outdoorFloor, unionArea, wallLength } from '@contain3r/geometry';

export type QuantityUnit = 'ea' | 'lf' | 'sf';
export type QuantityClass = 'design-quantity' | 'preliminary-engineering';
export type Category = 'containers' | 'openings' | 'walls' | 'outdoor' | 'furniture' | 'electrical' | 'hvac' | 'structure' | 'finish';

export interface QuantityLine {
  key: string;
  category: Category;
  label: string;
  quantity: number;
  unit: QuantityUnit;
  class: QuantityClass;
  note?: string;
}

export interface AllowanceLine {
  key: string;
  category: Category;
  label: string;
  quantity: number;
  unit: QuantityUnit;
  rateCents: number;
  amountCents: number;
  source: 'market-average' | 'legacy-placeholder' | 'user';
}

export interface LevelSummary {
  levelId: string;
  name: string;
  containers: number;
  footprintMm2: number;
}

export interface Takeoff {
  lines: QuantityLine[];
  levels: LevelSummary[];
  totals: {
    containers: number;
    openings: number;
    doors: number;
    windows: number;
    furniture: number;
    walls: number;
    wallLengthMm: number;
    joins: number;
    /** sum over levels of the union of container footprints */
    footprintMm2: number;
  };
  allowances: { lines: AllowanceLine[]; totalCents: number; unpriced: QuantityLine[] };
}

type Contribution = { key: string; category: Category; label: string; unit: QuantityUnit; cls: QuantityClass; q: number; note?: string };

const CATEGORY_ORDER: Category[] = ['containers', 'openings', 'walls', 'outdoor', 'furniture', 'electrical', 'hvac', 'structure', 'finish'];

function contribution(e: Entity): Contribution | null {
  switch (e.kind) {
    case 'container': {
      if (e.spec === 'custom') {
        const d = containerDims(e);
        const key = `container.custom.${d.lengthMm}x${d.widthMm}x${d.heightMm}`;
        return { key, category: 'containers', label: `Custom container ${(d.lengthMm / 1000).toFixed(3)} × ${(d.widthMm / 1000).toFixed(3)} × ${(d.heightMm / 1000).toFixed(3)} m`, unit: 'ea', cls: 'design-quantity', q: 1 };
      }
      return { key: `container.${e.spec}`, category: 'containers', label: CONTAINER_SPECS[e.spec].label, unit: 'ea', cls: 'design-quantity', q: 1 };
    }
    case 'opening':
      return { key: `opening.${e.type}`, category: 'openings', label: OPENING_DEFS[e.type].label, unit: 'ea', cls: 'design-quantity', q: 1 };
    case 'wall':
      return { key: `wall.${e.type}`, category: 'walls', label: WALL_DEFS[e.type].label, unit: 'lf', cls: 'design-quantity', q: mmToFt(wallLength(e)) };
    case 'outdoor': {
      const def = OUTDOOR_DEFS[e.type];
      if (def.kind === 'site') return null; // landscaping and site works are drawn only, never counted
      return { key: `outdoor.${e.type}`, category: 'outdoor', label: def.label, unit: def.unit, cls: 'design-quantity', q: def.unit === 'ea' ? 1 : sqMmToSqFt(e.widthMm * e.depthMm) };
    }
    case 'furniture':
      return { key: `furniture.${e.type}`, category: 'furniture', label: FURNITURE_DEFS[e.type].label, unit: 'ea', cls: 'design-quantity', q: 1 };
    case 'device':
      return { key: `device.${e.type}`, category: deviceDef(e.type).group === 'hvac' ? 'hvac' : 'electrical', label: deviceDef(e.type).label, unit: 'ea', cls: 'design-quantity', q: 1 };
    case 'join':
      return {
        key: 'structure.wallRemoval',
        category: 'structure',
        label: 'Shared wall removal (combined containers)',
        unit: 'ea',
        cls: 'preliminary-engineering',
        q: 1,
        note: 'Requires a licensed engineer’s design (header, reinforcement).',
      };
  }
}

export class TakeoffEngine {
  private cache = new WeakMap<Entity, Contribution | null>();
  private levelCache = new Map<string, { members: ContainerEntity[]; area: number }>();
  /** number of entity contributions recomputed by the last update (for tests/telemetry) */
  lastRecomputed = 0;
  lastLevelsRecomputed = 0;

  update(doc: Design): Takeoff {
    this.lastRecomputed = 0;
    this.lastLevelsRecomputed = 0;
    const agg = new Map<string, Contribution>();
    const perLevel = new Map<string, ContainerEntity[]>();
    const floors: OutdoorEntity[] = [];
    let openings = 0;
    let doors = 0;
    let windows = 0;
    let furniture = 0;
    let walls = 0;
    let wallLengthMm = 0;
    let joins = 0;
    let containers = 0;
    for (const id in doc.entities) {
      const e = doc.entities[id]!;
      let c = this.cache.get(e);
      if (c === undefined) {
        c = contribution(e);
        this.cache.set(e, c);
        this.lastRecomputed++;
      }
      // a deck or patio is measured against the containers beside it, once these are all known
      if (c && e.kind === 'outdoor' && c.unit !== 'ea' && OUTDOOR_DEFS[e.type].kind === 'deck') {
        floors.push(e);
        if (!agg.has(c.key)) agg.set(c.key, { ...c, q: 0 });
      } else if (c) {
        const a = agg.get(c.key);
        if (a) a.q += c.q;
        else agg.set(c.key, { ...c });
      }
      switch (e.kind) {
        case 'container': {
          containers++;
          let arr = perLevel.get(e.levelId);
          if (!arr) perLevel.set(e.levelId, (arr = []));
          arr.push(e);
          break;
        }
        case 'opening':
          openings++;
          if (e.type === 'cutout') break;
          if (OPENING_DEFS[e.type].kind === 'door') doors++;
          else windows++;
          break;
        case 'wall':
          walls++;
          wallLengthMm += wallLength(e);
          break;
        case 'furniture':
          furniture++;
          break;
        case 'join':
          joins++;
          break;
      }
    }

    const boxes = new Map([...perLevel].map(([id, cs]) => [id, cs.map(containerRect)]));
    for (const e of floors) agg.get(`outdoor.${e.type}`)!.q += sqMmToSqFt(outdoorFloor(doc, e, boxes.get(e.levelId) ?? []).areaMm2);

    const levels: LevelSummary[] = [];
    let footprintMm2 = 0;
    const seen = new Set<string>();
    for (const l of doc.levels) {
      seen.add(l.id);
      const members = perLevel.get(l.id) ?? [];
      const cached = this.levelCache.get(l.id);
      let area: number;
      if (cached && cached.members.length === members.length && cached.members.every((m, i) => m === members[i])) area = cached.area;
      else {
        area = unionArea(members.map(containerRect));
        this.levelCache.set(l.id, { members, area });
        this.lastLevelsRecomputed++;
      }
      footprintMm2 += area;
      levels.push({ levelId: l.id, name: l.name, containers: members.length, footprintMm2: area });
    }
    for (const k of this.levelCache.keys()) if (!seen.has(k)) this.levelCache.delete(k);

    const lines: QuantityLine[] = [...agg.values()].map((c) => ({
      key: c.key,
      category: c.category,
      label: c.label,
      quantity: c.q,
      unit: c.unit,
      class: c.cls,
      ...(c.note ? { note: c.note } : {}),
    }));
    if (footprintMm2 > 0)
      lines.push({
        key: 'finish.interior',
        category: 'finish',
        label: 'Container footprint (all levels)',
        quantity: sqMmToSqFt(footprintMm2),
        unit: 'sf',
        class: 'design-quantity',
      });
    lines.sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.key.localeCompare(b.key));

    return {
      lines,
      levels,
      totals: { containers, openings, doors, windows, furniture, walls, wallLengthMm, joins, footprintMm2 },
      allowances: rollUpAllowances(lines, doc.allowances),
    };
  }
}

/** Apply placeholder allowance rates to quantity lines. Furniture is not priced (as in the legacy tool). */
export function rollUpAllowances(lines: readonly QuantityLine[], table: AllowanceTable = defaultAllowances()): Takeoff['allowances'] {
  const out: AllowanceLine[] = [];
  const unpriced: QuantityLine[] = [];
  for (const l of lines) {
    if (l.category === 'furniture') continue;
    const a = table[l.key];
    if (!a) {
      unpriced.push(l);
      continue;
    }
    out.push({
      key: l.key,
      category: l.category,
      label: a.label,
      quantity: l.quantity,
      unit: a.unit,
      rateCents: a.rateCents,
      amountCents: Math.round(l.quantity * a.rateCents),
      source: a.source,
    });
  }
  return { lines: out, totalCents: out.reduce((s, l) => s + l.amountCents, 0), unpriced };
}

/** Non-incremental reference implementation. */
export function computeTakeoff(doc: Design): Takeoff {
  return new TakeoffEngine().update(doc);
}
