/**
 * Validating importer for the legacy design format (v2 Oasis files and v3 Contain3r
 * files). Untrusted input in, a safe normalised Design out — it never throws.
 *
 * Policy: a malformed root is rejected; malformed items are dropped individually
 * and reported, so one bad item never makes a whole design (or the autosave) unusable.
 */
import * as z from 'zod/mini';
import { ALLOWANCE_KEYS, MARKET_RESEARCHED, defaultAllowances, type AllowanceTable } from './allowances.js';
import { CONTAINERS, FURN, OPENINGS, OUTDOOR, WALLS } from './catalog.js';
import { computeFloorElevations } from './derived.js';
import { clampOpeningPosition, sideLength, snapRotation } from './geometry.js';
import { CURRENT_VERSION, type Design, type Floor, type Item } from './types.js';

export interface ImportIssue {
  level: 'error' | 'warning';
  path: string;
  message: string;
}
export type ImportResult = { ok: true; design: Design; issues: ImportIssue[] } | { ok: false; issues: ImportIssue[] };

export const LIMITS = Object.freeze({
  maxBytes: 20 * 1024 * 1024,
  maxFloors: 100,
  maxItemsPerFloor: 20_000,
  maxCoordFt: 100_000,
  maxSizeFt: 2_000,
  maxNameLength: 120,
});

// `+ 0` turns -0 into 0: JSON writes -0 as 0, so keeping it would make import → save → import differ.
const noNegZero = (v: number) => v + 0;
const coord = z.pipe(z.number().check(z.gte(-LIMITS.maxCoordFt), z.lte(LIMITS.maxCoordFt)), z.transform(noNegZero));
const size = z.number().check(z.gte(0.5), z.lte(LIMITS.maxSizeFt));
const rotation = z._default(z.pipe(z.number(), z.transform(noNegZero)), 0);
const id = z.string().check(z.regex(/^[A-Za-z0-9_-]{1,64}$/, 'must be 1-64 letters, digits, _ or -'));
const keys = <T extends object>(o: T) => Object.keys(o) as [string, ...string[]];

const ITEM_SCHEMAS = {
  container: z.object({
    id,
    kind: z.literal('container'),
    type: z.enum(keys(CONTAINERS)),
    x: coord,
    y: coord,
    rotation,
  }),
  wall: z.object({
    id,
    kind: z.literal('wall'),
    type: z.enum(keys(WALLS)),
    x1: coord,
    y1: coord,
    x2: coord,
    y2: coord,
  }),
  openingAttached: z.object({
    id,
    kind: z.literal('opening'),
    type: z.enum(keys(OPENINGS)),
    parentId: id,
    side: z.enum(['N', 'E', 'S', 'W']),
    positionFt: coord,
  }),
  openingFree: z.object({
    id,
    kind: z.literal('opening'),
    type: z.enum(keys(OPENINGS)),
    x: coord,
    y: coord,
    rotation,
    free: z.literal(true),
  }),
  furn: z.object({
    id,
    kind: z.literal('furn'),
    type: z.enum(keys(FURN)),
    x: coord,
    y: coord,
    rotation,
  }),
  outdoor: z.object({
    id,
    kind: z.literal('outdoor'),
    type: z.enum(keys(OUTDOOR)),
    x: coord,
    y: coord,
    rotation,
    widthFt: z.optional(size),
    lengthFt: z.optional(size),
  }),
} as const;

const allowanceSchema = z.object({
  rateCents: z.int().check(z.gte(0), z.lte(1e11)),
  source: z.enum(['market-average', 'legacy-placeholder', 'user']),
  updatedAt: z.optional(z.string().check(z.maxLength(40))),
});

function describeIssue(i: z.core.$ZodIssue): string {
  switch (i.code) {
    case 'invalid_type':
      return `expected ${i.expected}`;
    case 'too_big':
      return `must be at most ${String(i.maximum)}`;
    case 'too_small':
      return `must be at least ${String(i.minimum)}`;
    case 'invalid_value':
      return `must be one of ${i.values.map((v) => JSON.stringify(v)).join(', ')}`;
    case 'invalid_format':
      return i.message && i.message !== 'Invalid input' ? i.message : 'invalid format';
    default:
      return i.message;
  }
}

function fmtZod(err: z.core.$ZodError): string {
  return err.issues.map((i) => `${i.path.join('.') || '(item)'} ${describeIssue(i)}`).join('; ');
}

function pickSchema(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const kind = (raw as { kind?: unknown }).kind;
  if (kind === 'opening')
    return (raw as { free?: unknown }).free === true ? ITEM_SCHEMAS.openingFree : ITEM_SCHEMAS.openingAttached;
  if (kind === 'container' || kind === 'wall' || kind === 'furn' || kind === 'outdoor') return ITEM_SCHEMAS[kind];
  return null;
}

export function importDesign(input: unknown): ImportResult {
  const issues: ImportIssue[] = [];
  const err = (path: string, message: string): ImportResult => ({
    ok: false,
    issues: [...issues, { level: 'error', path, message }],
  });
  const warn = (path: string, message: string) => issues.push({ level: 'warning', path, message });

  let raw: unknown = input;
  if (typeof input === 'string') {
    if (input.length > LIMITS.maxBytes) return err('', `file is larger than ${LIMITS.maxBytes / 1048576} MB`);
    try {
      raw = JSON.parse(input);
    } catch {
      return err('', 'not valid JSON');
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return err('', 'not a design file (expected a JSON object)');
  const root = raw as Record<string, unknown>;
  const version = root.version ?? 2;
  if (version !== 2 && version !== 3) {
    return err(
      'version',
      typeof version === 'number' && version > CURRENT_VERSION
        ? `made by a newer version (format ${version})`
        : 'unknown format version',
    );
  }
  if (!Array.isArray(root.floors) || root.floors.length === 0) return err('floors', 'design has no floors');
  if (root.floors.length > LIMITS.maxFloors) return err('floors', `more than ${LIMITS.maxFloors} floors`);

  const seenIds = new Set<string>();
  let maxNumericId = 0;
  let nextId = typeof root.nextId === 'number' && Number.isInteger(root.nextId) && root.nextId > 0 ? root.nextId : 1;
  const floors: Floor[] = [];

  root.floors.forEach((rf: unknown, fi: number) => {
    const fpath = `floors[${fi}]`;
    const fo = rf && typeof rf === 'object' ? (rf as Record<string, unknown>) : {};
    if (!rf || typeof rf !== 'object') warn(fpath, 'floor is not an object; replaced with an empty floor');
    let name = typeof fo.name === 'string' ? fo.name.trim().slice(0, LIMITS.maxNameLength) : '';
    if (!name) name = fi === 0 ? 'Ground' : `Floor ${fi + 1}`;
    const rawItems = Array.isArray(fo.items) ? fo.items : [];
    if (rawItems.length > LIMITS.maxItemsPerFloor)
      warn(`${fpath}.items`, `only the first ${LIMITS.maxItemsPerFloor} items were loaded`);
    const items: Item[] = [];
    rawItems.slice(0, LIMITS.maxItemsPerFloor).forEach((ri: unknown, ii: number) => {
      const ipath = `${fpath}.items[${ii}]`;
      const schema = pickSchema(ri);
      if (!schema) return warn(ipath, `removed: unknown item kind`);
      const parsed = schema.safeParse(ri);
      if (!parsed.success) return warn(ipath, `removed: ${fmtZod(parsed.error)}`);
      const item = { ...parsed.data } as Record<string, unknown> & Item;
      if ('rotation' in item) {
        const r = snapRotation(item.rotation as number);
        if (Math.abs((((((item.rotation as number) - r) % 360) + 540) % 360) - 180) > 1e-9)
          warn(ipath, `rotation ${item.rotation}° snapped to ${r}°`);
        item.rotation = r;
      }
      if (item.kind === 'outdoor') {
        item.widthFt ??= OUTDOOR[item.type].widthFt;
        item.lengthFt ??= OUTDOOR[item.type].lengthFt;
      }
      const m = /^i(\d+)$/.exec(item.id);
      if (m) maxNumericId = Math.max(maxNumericId, Number(m[1]));
      items.push(item as Item);
    });
    floors.push({ name, elevation: 0, items });
  });

  // ids must be unique across the design; later duplicates get a fresh id
  nextId = Math.max(nextId, maxNumericId + 1);
  floors.forEach((f, fi) =>
    f.items.forEach((it, ii) => {
      if (seenIds.has(it.id)) {
        const fresh = `i${nextId++}`;
        warn(`floors[${fi}].items[${ii}]`, `duplicate id "${it.id}" renamed to ${fresh}`);
        it.id = fresh;
      }
      seenIds.add(it.id);
    }),
  );

  // attached openings need a container host on the same floor and must lie on its side
  floors.forEach((f, fi) => {
    const hosts = new Map(f.items.filter((i) => i.kind === 'container').map((c) => [c.id, c]));
    f.items = f.items.filter((it, ii) => {
      if (it.kind !== 'opening' || 'free' in it) return true;
      const host = hosts.get(it.parentId);
      if (!host || host.kind !== 'container') {
        warn(`floors[${fi}].items[${ii}]`, 'removed: opening refers to a container that does not exist on this floor');
        return false;
      }
      const len = sideLength(host.type, it.side);
      const pos = clampOpeningPosition(it.positionFt, len, OPENINGS[it.type].widthFt);
      if (OPENINGS[it.type].widthFt > len)
        warn(`floors[${fi}].items[${ii}]`, `${OPENINGS[it.type].label} is wider than its ${len} ft wall`);
      else if (Math.abs(pos - it.positionFt) > 1e-9)
        warn(
          `floors[${fi}].items[${ii}]`,
          `opening moved onto its wall (${it.positionFt.toFixed(2)} → ${pos.toFixed(2)} ft)`,
        );
      it.positionFt = pos;
      return true;
    });
  });

  const elevations = computeFloorElevations(floors);
  floors.forEach((f, i) => (f.elevation = elevations[i]!));

  const allowances: AllowanceTable = defaultAllowances();
  let replaced = 0;
  if (root.allowances && typeof root.allowances === 'object') {
    for (const [k, v] of Object.entries(root.allowances as Record<string, unknown>)) {
      if (!ALLOWANCE_KEYS.includes(k)) {
        warn(`allowances.${k.slice(0, 40)}`, 'ignored: unknown allowance');
        continue;
      }
      const p = allowanceSchema.safeParse(v);
      if (!p.success) warn(`allowances.${k}`, `ignored: ${fmtZod(p.error)}`);
      // the original tool's unsourced placeholders give way to the published averages (ADR 0023); edited rates are kept
      else if (p.data.source === 'legacy-placeholder') replaced++;
      else Object.assign(allowances[k]!, p.data);
    }
    if (replaced) warn('allowances', `${replaced} unsourced placeholder rate${replaced === 1 ? '' : 's'} from the original tool replaced by published average prices (${MARKET_RESEARCHED}); your own edited rates are kept.`);
  }

  return {
    ok: true,
    design: { version: CURRENT_VERSION, floors, nextId, allowances },
    issues,
  };
}

export function serializeDesign(d: Design): string {
  const allowances: Record<string, unknown> = {};
  for (const [k, a] of Object.entries(d.allowances)) {
    allowances[k] = a.updatedAt
      ? { rateCents: a.rateCents, source: a.source, updatedAt: a.updatedAt }
      : { rateCents: a.rateCents, source: a.source };
  }
  return JSON.stringify(
    {
      version: CURRENT_VERSION,
      floors: d.floors,
      nextId: d.nextId,
      allowances,
      savedAt: new Date().toISOString(),
    },
    null,
    2,
  );
}
