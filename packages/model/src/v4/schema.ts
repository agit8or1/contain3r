/**
 * Validation of v4 design documents. Untrusted input in, a safe normalised Design out.
 * Never throws. A malformed root is rejected; malformed entities are dropped one by one and reported.
 */
import { UNIT_PAPERS, UNIT_WORKS } from './opening-clear.js';
import * as z from 'zod/mini';
import { ALLOWANCE_KEYS, MARKET_RESEARCHED, defaultAllowances, type AllowanceTable } from '../legacy/allowances.js';
import { FURNITURE_DEFS, OPENING_DEFS, OUTDOOR_DEFS, WALL_DEFS } from './catalog.js';
import { DEVICE_DEFS } from './devices.js';
import { takeoffSettingsSchema } from './takeoff.js';
import { WALKTHROUGH_LIMITS, normaliseYawDeg, type Tour, type Viewpoint, type WalkthroughData } from './walkthrough.js';
import { clampOffset, hostSideLengthMm, normaliseRotation } from './dims.js';
import { ID_PATTERN, newId } from './ids.js';
import { CONTAINER_SPECS, CUSTOM_LIMITS } from './specs.js';
import { parseOverhead } from './overhead.js';
import { PACKED_LIMITS } from './packed.js';
import { RAIL_LIMITS, RISER_LIMITS } from './stairs.js';
import { FINISHES, FINISH_SURFACES, isSiteGround, type FinishChoice } from './finishes.js';
import { DOOR_FINISH_IDS, DOOR_STYLE_IDS, doorOperation } from './doors.js';
import { CONTRACTOR_LIMITS, contractorPriceSchema } from './contractors.js';
import { PRICE_NOTE_LIMIT } from './price-notes.js';
import { costingSchema, type Costing } from './costing.js';
import { JOB_LIMITS } from './job-money.js';
import { ISSUE_KEY, ISSUE_LIMITS, issueMarkSchema, type IssueMark } from './issues.js';
import { CHECKLIST_KEY, CHECKLIST_LIMITS, checklistMarkSchema, type ChecklistMark } from './checklist.js';
import { ESTIMATE_LIMITS, alternativeDesign, alternativeHeadSchema, budgetSchema, estimateRevisionSchema, type DesignAlternative, type EstimateRevision, type ProjectBudget } from './estimate.js';
import { RATE_LIMITS, rateLineProblem, rateLineSchema, type RateLine } from './rates.js';
import { insulationDesignSchema, insulationProblem, type InsulationDesign } from './insulation.js';
import { structureDesignSchema, structureProblem, type StructureDesign } from './structure.js';
import { acousticsDesignSchema, type AcousticsDesign } from './acoustics.js';
import { weatherproofingDesignSchema, weatherproofingProblem, type WeatherproofingDesign } from './weatherproofing.js';
import { roofingDesignSchema, roofingProblem, type RoofingDesign } from './roofing.js';
import { isRoomAir } from './room-air.js';
import { parseNetwork, parsePower } from './systems.js';
import { energyFigureOk, isEnergy, isEnergyUse, isWaterHeater, WATER_HEATERS, type EnergyChoices, type EnergyFigure, type EnergyFigures, type WaterHeaterKind } from './energy.js';
import { parseIntent } from './intent.js';
import { parseAccess } from './access.js';
import { parseBody } from './body.js';
import { parseUseDistances } from './use-distances.js';
import { parseBoardCutting } from './board-cutting.js';
import { parseTradeRecords } from './trade-records.js';
import { parseAttachmentPolicy } from './attachment-policy.js';
import { parseContainerSupply } from './container-supply.js';
import { parseRoomRelations } from './room-relations.js';
import { parseSteelLimits } from './steel-limits.js';
import { parseSpaceBrief } from './space-brief.js';
import { parseCondition, type SiteConditions } from './conditions.js';
import { parseProperty } from './property.js';
import { parseReviews } from './reviews.js';
import { parsePermits } from './permit.js';
import { parseCrossings } from './crossings.js';
import { scheduleSchema, type BuildSchedule } from './schedule.js';
import { MAX_CORRECTIONS, parseCorrection } from './corrections.js';
import { foundationDesignSchema, foundationProblem, type FoundationDesign } from './foundation.js';
import { ROOM_SORTS, SCHEMA_ID, SCHEMA_VERSION, SPACE_USES, isRoomSort, type Design, type Entity, type Level } from './types.js';

export interface Issue {
  level: 'error' | 'warning';
  path: string;
  message: string;
}
export type ValidateResult = { ok: true; design: Design; issues: Issue[] } | { ok: false; issues: Issue[] };

export const V4_LIMITS = Object.freeze({
  maxBytes: 50 * 1024 * 1024,
  maxLevels: 100,
  maxEntities: 200_000,
  /** ±100,000 ft */
  maxCoordMm: 30_480_000,
  maxSizeMm: 609_600,
  maxNameLength: 120,
});

const coord = z.number().check(z.gte(-V4_LIMITS.maxCoordMm), z.lte(V4_LIMITS.maxCoordMm));
const size = z.number().check(z.gt(0), z.lte(V4_LIMITS.maxSizeMm));
const packedSide = z.number().check(z.gte(PACKED_LIMITS[0]), z.lte(PACKED_LIMITS[1]));
const nonNeg = z.number().check(z.gte(0), z.lte(V4_LIMITS.maxSizeMm));
const rot = z.number();
const id = z.string().check(z.regex(ID_PATTERN, 'must be 1-64 letters, digits, _ or -'));
const name = z.string().check(z.maxLength(V4_LIMITS.maxNameLength));
const keys = <T extends object>(o: T) => Object.keys(o) as [string, ...string[]];
const side = z.enum(['N', 'E', 'S', 'W']);
const base = { id, levelId: id, groupId: z.optional(id), locked: z.optional(z.boolean()) };

const range = (r: readonly [number, number]) => z.number().check(z.gte(r[0]), z.lte(r[1]));

const text = (max: number) => z.string().check(z.minLength(1), z.maxLength(max));
const dims = z.optional(z.object({ widthMm: size, heightMm: size, source: text(500) }));
const selectionSchema = z.object({
  id,
  entityId: id,
  slot: z.literal('main'),
  product: z.object({
    productId: text(64),
    category: text(64),
    manufacturer: text(200),
    model: z.optional(text(120)),
    name: text(300),
    level: z.enum(['verified-manufacturer', 'verified-supplier', 'imported', 'user', 'ai-suggested', 'unverified']),
    source: text(500),
    roughOpening: dims,
    unitSize: dims,
    synthetic: z.optional(z.literal(true)),
  }),
  offerId: z.optional(text(64)),
  selectedAt: text(40),
  substitutionOf: z.optional(text(64)),
});

export const MATERIAL_ITEM_KEY = /^[a-z0-9][a-z0-9._-]{0,80}$/;
const materialSchema = z.object({
  itemKey: z.string().check(z.regex(MATERIAL_ITEM_KEY, 'must be a takeoff item key')),
  productId: text(64),
  offerId: text(64),
  productName: text(300),
  manufacturer: z.optional(text(200)),
  model: z.optional(text(120)),
  supplierName: z.optional(text(200)),
  approvedAt: text(40),
  substitutionOf: z.optional(text(64)),
});

const specKey = z.string().check(z.regex(/^[a-z0-9][a-z0-9-]{0,59}$/));
const materialRequirementSchema = z.object({
  ranges: z.array(z.object({ key: specKey, min: z.optional(z.number()), max: z.optional(z.number()), unit: z.optional(text(8)) })).check(z.maxLength(20)),
  equals: z.array(z.object({ key: specKey, value: z.union([text(200), z.number(), z.boolean()]) })).check(z.maxLength(20)),
  certifications: z.array(z.object({ scheme: text(40) })).check(z.maxLength(10)),
  minLevel: z.optional(z.enum(['verified-manufacturer', 'verified-supplier', 'imported', 'user'])),
  why: z.optional(text(300)),
});

const cents = z.nullable(z.number().check(z.int(), z.gte(0), z.lte(1e13)));
const frozenLineSchema = z.object({
  itemKey: z.string().check(z.regex(MATERIAL_ITEM_KEY)),
  label: text(300),
  productId: text(64),
  offerId: text(64),
  productName: text(300),
  supplierName: z.optional(text(200)),
  quantity: z.number().check(z.gte(0), z.lte(1e9)),
  unit: text(8),
  packs: z.nullable(z.number().check(z.int(), z.gte(0), z.lte(1e9))),
  sellUnit: text(8),
  packPriceCents: cents,
  extendedCents: cents,
  priceSource: z.optional(text(40)),
  observationId: z.optional(text(64)),
  observedAt: z.optional(text(40)),
});
const frozenEstimateSchema = z.object({
  frozenAt: text(40),
  zip: z.optional(z.string().check(z.regex(/^\d{5}$/))),
  totalCents: cents,
  lines: z.record(z.string().check(z.regex(MATERIAL_ITEM_KEY)), frozenLineSchema),
});

const finishChoice = z.object({ id: z.enum(keys(FINISHES)), color: z.optional(z.string().check(z.regex(/^#[0-9a-fA-F]{6}$/))) });
const finishes = z.optional(z.partialRecord(z.enum(FINISH_SURFACES as unknown as [string, ...string[]]), finishChoice));

const openingClear = z.optional(
  z.object({ widthMm: z.optional(size), heightMm: z.optional(size), fromMm: z.optional(nonNeg), glassMm2: z.optional(z.number().check(z.gt(0), z.lte(1e9))), airMm2: z.optional(z.number().check(z.gt(0), z.lte(1e9))), works: z.optional(z.enum(keys(UNIT_WORKS))), safetyGlass: z.optional(z.boolean()), screen: z.optional(z.boolean()), papers: z.optional(z.partialRecord(z.enum(keys(UNIT_PAPERS)), z.string().check(z.minLength(1), z.maxLength(200)))), source: z.string().check(z.minLength(1), z.maxLength(300)), unit: z.object({ type: z.enum(keys(OPENING_DEFS)), widthMm: size, heightMm: size }) }),
);
const doorOptions = z.optional(
  z.object({
    style: z.optional(z.enum(DOOR_STYLE_IDS as [string, ...string[]])),
    finish: z.optional(z.enum(DOOR_FINISH_IDS as [string, ...string[]])),
    color: z.optional(z.string().check(z.regex(/^#[0-9a-fA-F]{6}$/))),
    hinge: z.optional(z.enum(['start', 'end'])),
  }),
);

const SCHEMAS = {
  container: z.object({
    ...base,
    kind: z.literal('container'),
    spec: z.enum([...keys(CONTAINER_SPECS), 'custom'] as [string, ...string[]]),
    custom: z.optional(
      z.object({
        lengthMm: range(CUSTOM_LIMITS.lengthMm),
        widthMm: range(CUSTOM_LIMITS.widthMm),
        heightMm: range(CUSTOM_LIMITS.heightMm),
      }),
    ),
    cx: coord,
    cy: coord,
    rot,
    label: z.optional(name),
    finishes,
  }),
  hostedOpening: z.object({
    ...base,
    kind: z.literal('opening'),
    type: z.enum(keys(OPENING_DEFS)),
    hostId: id,
    side,
    offsetMm: coord,
    widthMm: size,
    heightMm: size,
    sillMm: nonNeg,
    door: doorOptions,
    clear: openingClear,
  }),
  freeOpening: z.object({
    ...base,
    kind: z.literal('opening'),
    type: z.enum(keys(OPENING_DEFS)),
    hostId: z.null(),
    cx: coord,
    cy: coord,
    rot,
    widthMm: size,
    heightMm: size,
    sillMm: nonNeg,
    door: doorOptions,
    clear: openingClear,
  }),
  wall: z.object({
    ...base,
    kind: z.literal('wall'),
    type: z.enum(keys(WALL_DEFS)),
    x1: coord,
    y1: coord,
    x2: coord,
    y2: coord,
    thicknessMm: size,
    finishes,
  }),
  furniture: z.object({
    ...base,
    kind: z.literal('furniture'),
    type: z.enum(keys(FURNITURE_DEFS)),
    cx: coord,
    cy: coord,
    rot,
    packed: z.optional(z.object({ widthMm: packedSide, depthMm: packedSide, heightMm: packedSide, type: z.enum(keys(FURNITURE_DEFS)) })),
  }),
  outdoor: z.object({
    ...base,
    kind: z.literal('outdoor'),
    type: z.enum(keys(OUTDOOR_DEFS)),
    cx: coord,
    cy: coord,
    rot,
    widthMm: size,
    depthMm: size,
    risers: z.optional(z.int().check(z.gte(RISER_LIMITS[0]), z.lte(RISER_LIMITS[1]))),
    guardMm: z.optional(z.number().check(z.gte(RAIL_LIMITS[0]), z.lte(RAIL_LIMITS[1]))),
    railMm: z.optional(z.number().check(z.gte(RAIL_LIMITS[0]), z.lte(RAIL_LIMITS[1]))),
    finishes,
  }),
  device: z.object({
    ...base,
    kind: z.literal('device'),
    type: z.enum(keys(DEVICE_DEFS)),
    cx: coord,
    cy: coord,
    rot,
    heightMm: z.number().check(z.gte(0), z.lte(6000)),
    circuit: z.optional(text(60)),
    outRot: z.optional(rot),
    auto: z.optional(z.literal(true)),
  }),
  join: z.object({
    ...base,
    kind: z.literal('join'),
    a: id,
    b: id,
    status: z.enum(['preliminary-engineering', 'engineer-specified']),
    removal: z.optional(
      z.object({
        offsetMm: z.number().check(z.gte(0), z.lte(100_000)),
        widthMm: z.number().check(z.gt(0), z.lte(100_000)),
        sillMm: z.number().check(z.gte(0), z.lte(10_000)),
        headMm: z.number().check(z.gt(0), z.lte(10_000)),
      }),
    ),
  }),
} as const;

const allowanceSchema = z.object({
  rateCents: z.int().check(z.gte(0), z.lte(1e11)),
  source: z.enum(['market-average', 'legacy-placeholder', 'user']),
  updatedAt: z.optional(z.string().check(z.maxLength(40))),
});

export function describeZodIssue(i: z.core.$ZodIssue): string {
  const p = i.path.join('.') || '(value)';
  switch (i.code) {
    case 'invalid_type':
      return `${p}: expected ${i.expected}`;
    case 'too_big':
      return `${p}: must be at most ${String(i.maximum)}`;
    case 'too_small':
      return `${p}: must be at least ${String(i.minimum)}`;
    case 'invalid_value':
      return `${p}: must be one of ${i.values.map((v) => JSON.stringify(v)).join(', ')}`;
    default:
      return `${p}: ${i.message}`;
  }
}

function pick(raw: Record<string, unknown>) {
  switch (raw.kind) {
    case 'opening':
      return raw.hostId === null ? SCHEMAS.freeOpening : SCHEMAS.hostedOpening;
    case 'container':
    case 'wall':
    case 'furniture':
    case 'outdoor':
    case 'join':
    case 'device':
      return SCHEMAS[raw.kind];
    default:
      return null;
  }
}

export function emptyDesign(nameStr = 'Untitled design', now = new Date()): Design {
  const levelId = newId();
  return {
    schema: SCHEMA_ID,
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    name: nameStr,
    units: 'imperial',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    levels: [{ id: levelId, name: 'Ground' }],
    entities: {},
    spaces: {},
    allowances: defaultAllowances(),
  };
}

/** Validate and normalise a v4 document (already JSON-parsed). */
export function validateDesign(input: unknown): ValidateResult {
  const issues: Issue[] = [];
  const fail = (path: string, message: string): ValidateResult => ({
    ok: false,
    issues: [...issues, { level: 'error', path, message }],
  });
  const warn = (path: string, message: string) => {
    if (issues.length < 1000) issues.push({ level: 'warning', path, message });
  };
  if (!input || typeof input !== 'object' || Array.isArray(input)) return fail('', 'not a design (expected an object)');
  const root = input as Record<string, unknown>;
  if (root.schema !== SCHEMA_ID) return fail('schema', 'not a Contain3r design');
  if (root.schemaVersion !== SCHEMA_VERSION)
    return fail(
      'schemaVersion',
      typeof root.schemaVersion === 'number' && root.schemaVersion > SCHEMA_VERSION
        ? `made by a newer version of Contain3r (schema ${root.schemaVersion})`
        : 'unsupported schema version',
    );
  const now = new Date().toISOString();
  const str = (v: unknown, fallback: string) =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, V4_LIMITS.maxNameLength) : fallback;

  // levels
  const levels: Level[] = [];
  const levelIds = new Set<string>();
  const rawLevels = Array.isArray(root.levels) ? root.levels.slice(0, V4_LIMITS.maxLevels) : [];
  rawLevels.forEach((l: unknown, i: number) => {
    const lo = l && typeof l === 'object' ? (l as Record<string, unknown>) : {};
    let lid = typeof lo.id === 'string' && ID_PATTERN.test(lo.id) ? lo.id : '';
    if (!lid || levelIds.has(lid)) {
      if (lid) warn(`levels[${i}]`, 'duplicate level id replaced');
      lid = newId();
    }
    levelIds.add(lid);
    levels.push({ id: lid, name: str(lo.name, i === 0 ? 'Ground' : `Level ${i + 1}`) });
  });
  if (!levels.length) {
    warn('levels', 'design had no levels; added "Ground"');
    const lid = newId();
    levels.push({ id: lid, name: 'Ground' });
    levelIds.add(lid);
  }

  // entities
  const entities: Record<string, Entity> = {};
  const rawEnts =
    root.entities && typeof root.entities === 'object' && !Array.isArray(root.entities)
      ? Object.entries(root.entities as Record<string, unknown>)
      : [];
  if (rawEnts.length > V4_LIMITS.maxEntities) warn('entities', `only the first ${V4_LIMITS.maxEntities} entities were loaded`);
  for (const [key, raw] of rawEnts.slice(0, V4_LIMITS.maxEntities)) {
    const path = `entities.${key.slice(0, 64)}`;
    if (!raw || typeof raw !== 'object') {
      warn(path, 'removed: not an object');
      continue;
    }
    const schema = pick(raw as Record<string, unknown>);
    if (!schema) {
      warn(path, 'removed: unknown entity kind');
      continue;
    }
    // a bad finish choice loses the finishes, never the item (finishes are drawing choices)
    let input = raw as Record<string, unknown>;
    if ('finishes' in input && !finishes.safeParse(input.finishes).success) {
      warn(`${path}.finishes`, 'removed: unknown finish, surface or colour (default finishes are drawn)');
      input = { ...input };
      delete input.finishes;
    }
    // likewise bad door options lose the options (the type's defaults apply), never the door
    if ('door' in input && (input.kind !== 'opening' || !doorOptions.safeParse(input.door).success || !doorOperation(input.type as keyof typeof OPENING_DEFS))) {
      warn(`${path}.door`, 'removed: door options that are unknown or not on a door (the type’s defaults are used)');
      input = { ...input };
      delete input.door;
    }
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      warn(path, `removed: ${parsed.error.issues.map(describeZodIssue).join('; ')}`);
      continue;
    }
    const e = { ...(parsed.data as Record<string, unknown>) } as unknown as Entity;
    if (e.id !== key) {
      warn(path, 'removed: id does not match its key');
      continue;
    }
    if (!levelIds.has(e.levelId)) {
      warn(path, 'removed: refers to a level that does not exist');
      continue;
    }
    if ('rot' in e) {
      const r = normaliseRotation(e.rot);
      if (r !== e.rot) warn(path, `rotation ${e.rot}° snapped to ${r}°`);
      e.rot = r;
    }
    if (e.kind === 'container' && e.spec === 'custom' && !e.custom) {
      warn(path, 'removed: custom container without dimensions');
      continue;
    }
    if (e.kind === 'container' && e.spec !== 'custom') delete e.custom;
    entities[key] = e;
  }

  // references: openings → host containers on the same level; joins → two containers
  for (const key of Object.keys(entities)) {
    const e = entities[key]!;
    const path = `entities.${key}`;
    if (e.kind === 'opening' && e.hostId !== null) {
      const host = entities[e.hostId];
      if (!host || (host.kind !== 'container' && host.kind !== 'wall') || host.levelId !== e.levelId) {
        warn(path, 'removed: opening refers to a container or wall that does not exist on its level');
        delete entities[key];
        continue;
      }
      if (host.kind === 'wall' && (e.side === 'E' || e.side === 'W')) e.side = e.side === 'E' ? 'N' : 'S';
      const len = hostSideLengthMm(host, e.side);
      const off = clampOffset(e.offsetMm, len, e.widthMm);
      if (e.widthMm > len) warn(path, 'opening is wider than its wall');
      else if (Math.abs(off - e.offsetMm) > 1e-6) warn(path, 'opening moved onto its wall');
      e.offsetMm = off;
    } else if (e.kind === 'join') {
      const a = entities[e.a];
      const b = entities[e.b];
      if (!a || !b || a.kind !== 'container' || b.kind !== 'container' || e.a === e.b) {
        warn(path, 'removed: join must connect two containers');
        delete entities[key];
      }
    }
  }

  // space tags
  const spaces: Design['spaces'] = {};
  if (root.spaces && typeof root.spaces === 'object') {
    for (const [k, v] of Object.entries(root.spaces as Record<string, unknown>).slice(0, 10_000)) {
      const vo = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
      if (k.length > 4096 || !SPACE_USES.includes(vo.use as never)) continue;
      spaces[k] = { use: vo.use as Design['spaces'][string]['use'] };
      if (typeof vo.name === 'string' && vo.name.trim()) spaces[k].name = vo.name.trim().slice(0, V4_LIMITS.maxNameLength);
      if (isRoomSort(vo.sort) && ROOM_SORTS[vo.sort].use === vo.use) spaces[k].sort = vo.sort;
      if (vo.locked === true) spaces[k].locked = true;
      if (isRoomAir(vo.air)) spaces[k].air = vo.air;
      if (vo.floor !== undefined) {
        const f = finishChoice.safeParse(vo.floor);
        if (f.success && (FINISHES[f.data.id as keyof typeof FINISHES].surfaces as readonly string[]).includes('floor')) spaces[k].floor = f.data as FinishChoice;
        else warn(`spaces.${k}.floor`, 'ignored: not a floor finish');
      }
    }
  }

  // allowances
  const allowances: AllowanceTable = defaultAllowances();
  let replaced = 0;
  if (root.allowances && typeof root.allowances === 'object') {
    for (const [k, v] of Object.entries(root.allowances as Record<string, unknown>)) {
      const plan = /^plan\.\w{1,30}$/.test(k);
      if (!plan && !ALLOWANCE_KEYS.includes(k)) continue;
      const p = allowanceSchema.safeParse(v);
      if (!p.success) warn(`allowances.${k}`, 'ignored: invalid allowance');
      // the original tool's unsourced placeholders give way to the published averages (ADR 0023); edited rates are kept
      else if (p.data.source === 'legacy-placeholder') replaced++;
      // the owner's own rate for the build plans' cost pages (packages/reports/src/cost-averages.ts)
      else if (plan) {
        if (p.data.source === 'user') allowances[k] = { label: k, unit: 'ea', ...p.data };
      } else Object.assign(allowances[k]!, p.data);
    }
    if (replaced) warn('allowances', `${replaced} unsourced placeholder rate${replaced === 1 ? '' : 's'} from the original tool replaced by published average prices (${MARKET_RESEARCHED}); your own edited rates are kept.`);
  }

  // product selections (C2): invalid ones are dropped with a warning; orphans (entity gone) are kept
  let selections: Design['selections'];
  if (root.selections && typeof root.selections === 'object') {
    selections = {};
    const seen = new Set<string>();
    for (const [k, v] of Object.entries(root.selections as Record<string, unknown>).slice(0, V4_LIMITS.maxEntities)) {
      const path = `selections.${k}`;
      const p = selectionSchema.safeParse(v);
      if (!p.success) {
        warn(path, `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
        continue;
      }
      if (p.data.id !== k) {
        warn(path, 'removed: id does not match its key');
        continue;
      }
      const slotKey = `${p.data.entityId}/${p.data.slot}`;
      if (seen.has(slotKey)) {
        warn(path, 'removed: a product is already selected for this item');
        continue;
      }
      seen.add(slotKey);
      if (!entities[p.data.entityId]) warn(path, 'kept: the item it was selected for no longer exists (orphaned)');
      selections[k] = p.data as NonNullable<Design['selections']>[string];
    }
  }

  // approved materials: invalid ones are dropped with a warning
  let materials: Design['materials'];
  if (root.materials && typeof root.materials === 'object') {
    materials = {};
    for (const [k, v] of Object.entries(root.materials as Record<string, unknown>).slice(0, V4_LIMITS.maxEntities)) {
      const path = `materials.${k}`;
      const p = materialSchema.safeParse(v);
      if (!p.success) {
        warn(path, `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
        continue;
      }
      if (p.data.itemKey !== k) {
        warn(path, 'removed: item key does not match its key');
        continue;
      }
      materials[k] = p.data as NonNullable<Design['materials']>[string];
    }
  }

  // product requirements per takeoff item: invalid ones are dropped with a warning
  let materialRequirements: Design['materialRequirements'];
  if (root.materialRequirements && typeof root.materialRequirements === 'object') {
    materialRequirements = {};
    for (const [k, v] of Object.entries(root.materialRequirements as Record<string, unknown>).slice(0, V4_LIMITS.maxEntities)) {
      const p = materialRequirementSchema.safeParse(v);
      if (!MATERIAL_ITEM_KEY.test(k)) warn(`materialRequirements.${k}`, 'removed: not a takeoff item key');
      else if (!p.success) warn(`materialRequirements.${k}`, `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
      else materialRequirements[k] = p.data as NonNullable<Design['materialRequirements']>[string];
    }
  }

  // contractor prices: invalid lines are dropped with a warning
  let contractors: Design['contractors'];
  if (root.contractors && typeof root.contractors === 'object') {
    contractors = {};
    for (const [k, v] of Object.entries(root.contractors as Record<string, unknown>).slice(0, CONTRACTOR_LIMITS.maxLines)) {
      const p = contractorPriceSchema.safeParse(v);
      if (!p.success) warn(`contractors.${k}`, `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
      else if (p.data.id !== k) warn(`contractors.${k}`, 'removed: id does not match its key');
      else contractors[k] = p.data as NonNullable<Design['contractors']>[string];
    }
  }

  // rate library: invalid lines are dropped with a warning
  let rates: Design['rates'];
  if (root.rates && typeof root.rates === 'object') {
    rates = {};
    for (const [k, v] of Object.entries(root.rates as Record<string, unknown>).slice(0, RATE_LIMITS.maxLines)) {
      const p = rateLineSchema.safeParse(v);
      const problem = p.success ? rateLineProblem(p.data as RateLine) : null;
      if (!p.success) warn(`rates.${k}`, `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
      else if (p.data.id !== k) warn(`rates.${k}`, 'removed: id does not match its key');
      else if (problem) warn(`rates.${k}`, `removed: ${problem}`);
      else rates[k] = p.data as RateLine;
    }
  }

  // budget, saved estimate revisions and design alternatives (milestone 9)
  let budget: ProjectBudget | undefined;
  if (root.budget !== undefined) {
    const p = budgetSchema.safeParse(root.budget);
    if (!p.success) warn('budget', `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
    else budget = p.data as ProjectBudget;
  }
  const estimateHistory: EstimateRevision[] = [];
  if (Array.isArray(root.estimateHistory))
    root.estimateHistory.slice(-ESTIMATE_LIMITS.maxRevisions).forEach((v: unknown, i: number) => {
      const p = estimateRevisionSchema.safeParse(v);
      if (!p.success) warn(`estimateHistory[${i}]`, `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
      else if (estimateHistory.some((r) => r.id === p.data.id)) warn(`estimateHistory[${i}]`, 'removed: duplicate id');
      else estimateHistory.push(p.data as EstimateRevision);
    });
  let checklist: Design['checklist'];
  if (root.checklist && typeof root.checklist === 'object') {
    checklist = {};
    for (const [k, v] of Object.entries(root.checklist as Record<string, unknown>).slice(0, CHECKLIST_LIMITS.marks)) {
      const p = checklistMarkSchema.safeParse(v);
      if (!CHECKLIST_KEY.test(k)) warn('checklist', 'removed a mark with an invalid task name');
      else if (!p.success) warn(`checklist.${k}`, `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
      else checklist[k] = p.data as ChecklistMark;
    }
  }
  let alternatives: Design['alternatives'];
  if (root.alternatives && typeof root.alternatives === 'object') {
    alternatives = {};
    const all = Object.entries(root.alternatives as Record<string, unknown>);
    if (all.length > ESTIMATE_LIMITS.maxAlternatives) warn('alternatives', `only the first ${ESTIMATE_LIMITS.maxAlternatives} alternatives were loaded`);
    for (const [k, v] of all.slice(0, ESTIMATE_LIMITS.maxAlternatives)) {
      const path = `alternatives.${k}`;
      const head = alternativeHeadSchema.safeParse(v);
      const body = v && typeof v === 'object' ? (v as Record<string, unknown>).design : undefined;
      if (!head.success) warn(path, `removed: ${head.error.issues.map(describeZodIssue).join('; ')}`);
      else if (head.data.id !== k) warn(path, 'removed: id does not match its key');
      else if (!body || typeof body !== 'object') warn(path, 'removed: it has no design');
      else {
        // checked like the design itself; an alternative never holds alternatives of its own
        const r = validateDesign(alternativeDesign(body as Design));
        if (!r.ok) warn(path, `removed: ${r.issues.map((x) => x.message).join('; ')}`);
        else {
          for (const x of r.issues) warn(`${path}.${x.path}`, x.message);
          alternatives[k] = { ...head.data, design: r.design } as DesignAlternative;
        }
      }
    }
  }

  // insulation design: dropped as a whole when invalid (a partial build-up would mislead)
  let insulation: InsulationDesign | undefined;
  if (root.insulation !== undefined) {
    const p = insulationDesignSchema.safeParse(root.insulation);
    const problem = p.success ? insulationProblem(p.data as InsulationDesign) : null;
    if (!p.success) warn('insulation', `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
    else if (problem) warn('insulation', `removed: ${problem}`);
    else insulation = p.data as InsulationDesign;
  }

  let acoustics: AcousticsDesign | undefined;
  if (root.acoustics !== undefined) {
    const p = acousticsDesignSchema.safeParse(root.acoustics);
    if (!p.success) warn('acoustics', `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
    else acoustics = p.data as AcousticsDesign;
  }

  // structure: dropped as a whole when invalid (members without their sections would mislead)
  let structure: StructureDesign | undefined;
  if (root.structure !== undefined) {
    const p = structureDesignSchema.safeParse(root.structure);
    const problem = p.success ? structureProblem(p.data as StructureDesign) : null;
    if (!p.success) warn('structure', `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
    else if (problem) warn('structure', `removed: ${problem}`);
    else structure = p.data as StructureDesign;
  }

  // weatherproofing: dropped as a whole when invalid
  let weatherproofing: WeatherproofingDesign | undefined;
  if (root.weatherproofing !== undefined) {
    const p = weatherproofingDesignSchema.safeParse(root.weatherproofing);
    const problem = p.success ? weatherproofingProblem(p.data as WeatherproofingDesign) : null;
    if (!p.success) warn('weatherproofing', `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
    else if (problem) warn('weatherproofing', `removed: ${problem}`);
    else weatherproofing = p.data as WeatherproofingDesign;
  }

  // roofing and foundation (milestone 8): dropped as a whole when invalid
  let roofing: RoofingDesign | undefined;
  if (root.roofing !== undefined) {
    const p = roofingDesignSchema.safeParse(root.roofing);
    const problem = p.success ? roofingProblem(p.data as RoofingDesign) : null;
    if (!p.success) warn('roofing', `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
    else if (problem) warn('roofing', `removed: ${problem}`);
    else roofing = p.data as RoofingDesign;
  }
  let foundation: FoundationDesign | undefined;
  if (root.foundation !== undefined) {
    const p = foundationDesignSchema.safeParse(root.foundation);
    const problem = p.success ? foundationProblem(p.data as FoundationDesign) : null;
    if (!p.success) warn('foundation', `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
    else if (problem) warn('foundation', `removed: ${problem}`);
    else foundation = p.data as FoundationDesign;
  }

  // site conditions: each stands alone, so one bad entry does not take the others with it
  const conditions: SiteConditions = {};
  if (root.conditions !== undefined) {
    if (!root.conditions || typeof root.conditions !== 'object' || Array.isArray(root.conditions)) warn('conditions', 'removed: not a set of entries');
    else
      for (const [k, v] of Object.entries(root.conditions)) {
        const p = parseCondition(k, v);
        if (p.ok) conditions[k as keyof SiteConditions] = p.value;
        else warn(`conditions.${k.slice(0, 40)}`, `removed: ${p.error}`);
      }
  }

  // frozen estimate: dropped as a whole when invalid (a partial estimate would mislead)
  let frozenEstimate: Design['frozenEstimate'];
  if (root.frozenEstimate !== undefined) {
    const p = frozenEstimateSchema.safeParse(root.frozenEstimate);
    if (!p.success) warn('frozenEstimate', `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
    else if (Object.entries(p.data.lines).some(([k, l]) => l.itemKey !== k)) warn('frozenEstimate', 'removed: a line key does not match its item');
    else frozenEstimate = p.data as Design['frozenEstimate'];
  }

  // takeoff settings (T1): an invalid section is dropped with a warning, the design still opens
  let takeoff: Design['takeoff'];
  if (root.takeoff !== undefined) {
    const p = takeoffSettingsSchema.safeParse(root.takeoff);
    if (!p.success) warn('takeoff', `ignored: ${p.error.issues.map(describeZodIssue).join('; ')}`);
    else takeoff = p.data as Design['takeoff'];
  }
  const walkthrough = root.walkthrough !== undefined ? validateWalkthrough(root.walkthrough, levelIds, warn) : undefined;
  const prov = root.provenance && typeof root.provenance === 'object' ? (root.provenance as Record<string, unknown>) : null;
  const design: Design = {
    schema: SCHEMA_ID,
    schemaVersion: SCHEMA_VERSION,
    id: typeof root.id === 'string' && ID_PATTERN.test(root.id) ? root.id : newId(),
    name: str(root.name, 'Untitled design'),
    units: root.units === 'metric' ? 'metric' : 'imperial',
    createdAt: typeof root.createdAt === 'string' ? root.createdAt.slice(0, 40) : now,
    updatedAt: typeof root.updatedAt === 'string' ? root.updatedAt.slice(0, 40) : now,
    levels,
    entities,
    spaces,
    allowances,
  };
  if (selections && Object.keys(selections).length) design.selections = selections;
  if (materials && Object.keys(materials).length) design.materials = materials;
  if (materialRequirements && Object.keys(materialRequirements).length) design.materialRequirements = materialRequirements;
  if (contractors && Object.keys(contractors).length) design.contractors = contractors;
  if (rates && Object.keys(rates).length) design.rates = rates;
  if (budget && (budget.totalCents !== undefined || Object.keys(budget.byCategory ?? {}).length)) design.budget = budget;
  if (estimateHistory.length) design.estimateHistory = estimateHistory;
  if (alternatives && Object.keys(alternatives).length) design.alternatives = alternatives;
  if (checklist && Object.keys(checklist).length) design.checklist = checklist;
  if (insulation) design.insulation = insulation;
  if (acoustics) design.acoustics = acoustics;
  if (root.backing !== undefined) {
    const all = root.backing && typeof root.backing === 'object' && !Array.isArray(root.backing) ? Object.entries(root.backing) : [];
    const kept = all.flatMap(([k, v]) => (typeof v === 'string' && v.trim() && Object.hasOwn(entities, k) ? [[k, v.trim().slice(0, 200)] as const] : []));
    if (!all.length || kept.length !== all.length) warn('backing', 'entries without a text or for things that are not in the design were removed');
    if (kept.length) design.backing = Object.fromEntries(kept);
  }
  if (structure) design.structure = structure;
  if (weatherproofing) design.weatherproofing = weatherproofing;
  if (roofing) design.roofing = roofing;
  if (foundation) design.foundation = foundation;
  if (Object.keys(conditions).length) design.conditions = conditions;
  if (root.schedule !== undefined) {
    const r = scheduleSchema.safeParse(root.schedule);
    if (r.success) design.schedule = r.data as BuildSchedule;
    else warn('schedule', `removed: ${r.error.issues.map(describeZodIssue).join('; ')}`);
  }
  if (root.crossings !== undefined) {
    const r = parseCrossings(root.crossings);
    if (Object.keys(r.crossings).length) design.crossings = r.crossings;
    if (r.bad) warn('crossings', `${r.bad} could not be read and ${r.bad === 1 ? 'was' : 'were'} left out`);
  }
  if (root.permits !== undefined) {
    const r = parsePermits(root.permits);
    if (r.permits.length) design.permits = r.permits;
    if (r.bad) warn('permits', `${r.bad} could not be read and ${r.bad === 1 ? 'was' : 'were'} left out`);
  }
  if (root.reviews !== undefined) {
    const r = parseReviews(root.reviews);
    if (r.reviews.length) design.reviews = r.reviews;
    if (r.bad) warn('reviews', `${r.bad} could not be read and ${r.bad === 1 ? 'was' : 'were'} left out`);
  }
  if (root.property !== undefined) {
    const p = parseProperty(root.property);
    if (p.ok) design.property = p.value;
    else warn('property', `removed: ${p.error}`);
  }
  if (root.corrections !== undefined) {
    const kept = Array.isArray(root.corrections) ? root.corrections.flatMap((c) => parseCorrection(c) ?? []) : [];
    if (!Array.isArray(root.corrections) || kept.length !== root.corrections.length) warn('corrections', 'entries that could not be read were removed');
    if (kept.length) design.corrections = kept.slice(-MAX_CORRECTIONS);
  }
  if (frozenEstimate) design.frozenEstimate = frozenEstimate;
  if (takeoff && Object.keys(takeoff).length) design.takeoff = takeoff;
  if (walkthrough && (walkthrough.viewpoints.length || walkthrough.tours.length)) design.walkthrough = walkthrough;
  if (root.outdoorRoutes === true) design.outdoorRoutes = true;
  else if (root.outdoorRoutes !== undefined && root.outdoorRoutes !== false) warn('outdoorRoutes', 'ignored: not true or false');
  if (root.energy !== undefined) {
    const energy: EnergyChoices = {};
    if (!root.energy || typeof root.energy !== 'object' || Array.isArray(root.energy)) warn('energy', 'removed: not a set of choices');
    else
      for (const [k, v] of Object.entries(root.energy)) {
        if (isEnergyUse(k) && isEnergy(v)) energy[k] = v;
        else warn(`energy.${k.slice(0, 40)}`, 'removed: not electric or gas');
      }
    if (Object.keys(energy).length) design.energy = energy;
  }
  if (root.waterHeater !== undefined) {
    const needs = isWaterHeater(root.waterHeater) ? WATER_HEATERS[root.waterHeater].energy : undefined;
    if (needs === undefined) warn('waterHeater', 'removed: no kind of water heater');
    else if (needs && design.energy?.water !== needs) warn('waterHeater', 'removed: against the choice of electric or gas');
    else design.waterHeater = root.waterHeater as WaterHeaterKind;
  }
  if (root.network !== undefined) {
    const { network, bad } = parseNetwork(root.network);
    for (const b of bad) warn(b, 'removed: not a figure in its range');
    if (network) design.network = network;
  }
  if (root.power !== undefined) {
    const { power, bad } = parsePower(root.power);
    for (const b of bad) warn(b, 'removed: not a figure in its range');
    if (power) design.power = power;
  }
  if (root.overhead !== undefined) {
    const { overhead, bad } = parseOverhead(root.overhead);
    for (const b of bad) warn(b, 'removed: not a height in its range');
    if (overhead) design.overhead = overhead;
  }
  if (root.energyFigures !== undefined) {
    const figures: EnergyFigures = {};
    if (!root.energyFigures || typeof root.energyFigures !== 'object' || Array.isArray(root.energyFigures)) warn('energyFigures', 'removed: not a set of figures');
    else
      for (const [k, v] of Object.entries(root.energyFigures)) {
        if (energyFigureOk(k, v)) figures[k as EnergyFigure] = v;
        else warn(`energyFigures.${k.slice(0, 40)}`, 'removed: not a figure in its range');
      }
    if (Object.keys(figures).length) design.energyFigures = figures;
  }
  if (root.issues && typeof root.issues === 'object') {
    const kept: NonNullable<Design['issues']> = {};
    for (const [k, v] of Object.entries(root.issues as Record<string, unknown>).slice(0, ISSUE_LIMITS.marks)) {
      const p = issueMarkSchema.safeParse(v);
      if (!ISSUE_KEY.test(k)) warn('issues', 'removed a note on a finding with an invalid name');
      else if (!p.success) warn(`issues.${k}`, `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
      else kept[k] = p.data as IssueMark;
    }
    if (Object.keys(kept).length) design.issues = kept;
  }
  if (root.costing !== undefined) {
    // one bad choice or price does not take the others with it
    const whole = costingSchema.safeParse(root.costing);
    if (whole.success) { if (Object.keys(whole.data).length) design.costing = whole.data as Costing; }
    else if (!root.costing || typeof root.costing !== 'object' || Array.isArray(root.costing)) warn('costing', 'removed: not readable');
    else {
      const kept: Record<string, unknown> = {};
      const LISTS: Readonly<Record<string, number>> = { prices: PRICE_NOTE_LIMIT, bids: JOB_LIMITS.bids, ledger: JOB_LIMITS.entries, kept: JOB_LIMITS.kept };
      const seen: Record<string, Set<string>> = {};
      for (const [k, v] of Object.entries(root.costing)) {
        const parts: [string | null, unknown][] = (Object.hasOwn(LISTS, k) && Array.isArray(v)) || (k === 'scopes' && v && typeof v === 'object' && !Array.isArray(v)) ? Object.entries(v as object) : [[null, v]];
        for (const [at, x] of parts) {
          const p = costingSchema.safeParse({ [k]: at === null ? x : Object.hasOwn(LISTS, k) ? [x] : { [at]: x } });
          const got = p.success ? (p.data as Record<string, unknown>)[k] : undefined;
          if (got === undefined) warn(`costing.${k.slice(0, 40)}${at === null ? '' : `.${at.slice(0, 40)}`}`, `removed: ${p.success ? 'not known' : p.error.issues.map(describeZodIssue).join('; ')}`);
          else if (at === null) kept[k] = got;
          else if (Object.hasOwn(LISTS, k)) {
            // one that does not go with those before it, such as a second quote chosen for the same part, is left out
            const list = (kept[k] ??= []) as { id?: string; chosen?: true; scopes?: string[] }[];
            const one = (got as typeof list)[0]!;
            const taken = (seen[k] ??= new Set());
            const names = k === 'prices' ? [] : [`id ${one.id}`, ...(one.chosen ? one.scopes! : [])];
            if (list.length >= LISTS[k]! || names.some((n) => taken.has(n))) warn(`costing.${k}.${at.slice(0, 40)}`, 'removed: it does not go with the ones before it');
            else { list.push(one); for (const n of names) taken.add(n); }
          }
          else Object.assign((kept[k] ??= {}) as object, got);
        }
      }
      if (Object.keys(kept).length) design.costing = kept as Costing;
    }
  }
  if (root.quietAdvice !== undefined) {
    const all = Array.isArray(root.quietAdvice) ? root.quietAdvice : [];
    const rules = [...new Set(all.filter((x): x is string => typeof x === 'string' && /^livable\.[a-z-]{1,40}$/.test(x)))].slice(0, 50);
    if (!Array.isArray(root.quietAdvice) || rules.length !== all.length) warn('quietAdvice', 'entries that could not be read were removed');
    if (rules.length) design.quietAdvice = rules;
  }
  if (root.access !== undefined) {
    const { access, bad } = parseAccess(root.access);
    if (access) design.access = access;
    for (const k of bad) warn(k, 'removed: could not be read');
  }
  if (root.body !== undefined) {
    const { body, bad } = parseBody(root.body);
    if (body) design.body = body;
    for (const k of bad) warn(k, 'removed: could not be read');
  }
  if (root.boardCutting !== undefined) {
    const { cutting, bad } = parseBoardCutting(root.boardCutting);
    if (cutting) design.boardCutting = cutting;
    for (const k of bad) warn(k, 'removed: could not be read');
  }
  if (root.tradeRecords !== undefined) {
    const { records, bad } = parseTradeRecords(root.tradeRecords);
    if (records) design.tradeRecords = records;
    for (const k of bad) warn(k, 'removed: could not be read');
  }
  if (root.steelLimits !== undefined) {
    const { limits, bad } = parseSteelLimits(root.steelLimits);
    if (limits) design.steelLimits = limits;
    for (const k of bad) warn(k, 'removed: could not be read');
  }
  if (root.roomRelations !== undefined) {
    const { relations, bad } = parseRoomRelations(root.roomRelations);
    if (relations) design.roomRelations = relations;
    for (const k of bad) warn(k, 'removed: could not be read');
  }
  if (root.containerSupply !== undefined) {
    const { supply, bad } = parseContainerSupply(root.containerSupply);
    if (supply) design.containerSupply = supply;
    for (const k of bad) warn(k, 'removed: could not be read');
  }
  if (root.attachmentPolicy !== undefined) {
    const { policy, bad } = parseAttachmentPolicy(root.attachmentPolicy);
    if (policy) design.attachmentPolicy = policy;
    for (const k of bad) warn(k, 'removed: could not be read');
  }
  if (root.useDistances !== undefined) {
    const { distances, bad } = parseUseDistances(root.useDistances);
    if (distances) design.useDistances = distances;
    for (const k of bad) warn(k, 'removed: could not be read');
  }
  if (root.intent !== undefined) {
    const { intent, bad } = parseIntent(root.intent);
    if (intent) design.intent = intent;
    for (const k of bad) warn(k, 'removed: not understood');
  }
  if (root.space !== undefined) {
    const { brief, bad } = parseSpaceBrief(root.space);
    if (brief) design.space = brief;
    for (const k of bad) warn(k, 'removed: not understood');
  }
  if (root.site !== undefined) {
    const g = root.site && typeof root.site === 'object' ? (root.site as Record<string, unknown>).ground : undefined;
    if (isSiteGround(g)) design.site = { ground: g };
    else if (g !== undefined || !root.site || typeof root.site !== 'object') warn('site', 'ignored: unknown ground surface');
  }
  if (prov) {
    design.provenance = {};
    if (typeof prov.importedFrom === 'string') design.provenance.importedFrom = prov.importedFrom.slice(0, 120);
    if (typeof prov.importedAt === 'string') design.provenance.importedAt = prov.importedAt.slice(0, 40);
    if (Array.isArray(prov.notes))
      design.provenance.notes = prov.notes.filter((n): n is string => typeof n === 'string').slice(0, 50).map((n) => n.slice(0, 500));
  }
  return { ok: true, design, issues };
}

const W = WALKTHROUGH_LIMITS;
const wName = z.string().check(z.minLength(1), z.maxLength(W.maxNameLength));
const viewpointSchema = z.object({
  id,
  name: wName,
  levelId: id,
  x: coord,
  y: coord,
  yawDeg: z.number().check(z.gte(-3600), z.lte(3600)),
  pitchDeg: z.number().check(z.gte(-W.maxPitchDeg), z.lte(W.maxPitchDeg)),
});
const tourSchema = z.object({
  id,
  name: wName,
  stops: z.array(z.object({ viewpointId: id, dwellS: z.number().check(z.gte(0), z.lte(W.maxDwellS)) })),
});

/**
 * Saved viewpoints and tours (3D directive §8). Invalid entries are dropped with a warning; a
 * viewpoint on a level that no longer exists is dropped, and so is every tour stop that names a
 * missing viewpoint (a tour left without stops is dropped too). Order is kept.
 */
export function validateWalkthrough(raw: unknown, levelIds: ReadonlySet<string>, warn: (path: string, message: string) => void): WalkthroughData {
  const out: WalkthroughData = { viewpoints: [], tours: [] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    warn('walkthrough', 'ignored: not an object');
    return out;
  }
  const r = raw as Record<string, unknown>;
  const vps = Array.isArray(r.viewpoints) ? r.viewpoints : [];
  if (vps.length > W.maxViewpoints) warn('walkthrough.viewpoints', `only the first ${W.maxViewpoints} viewpoints were loaded`);
  const seen = new Set<string>();
  vps.slice(0, W.maxViewpoints).forEach((v: unknown, i: number) => {
    const path = `walkthrough.viewpoints[${i}]`;
    const p = viewpointSchema.safeParse(v);
    if (!p.success) return warn(path, `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
    if (seen.has(p.data.id)) return warn(path, 'removed: duplicate id');
    if (!levelIds.has(p.data.levelId)) return warn(path, 'removed: its level no longer exists');
    seen.add(p.data.id);
    const vp: Viewpoint = { ...p.data, name: p.data.name.trim() || 'Viewpoint', yawDeg: normaliseYawDeg(p.data.yawDeg) };
    out.viewpoints.push(vp);
  });
  const tours = Array.isArray(r.tours) ? r.tours : [];
  if (tours.length > W.maxTours) warn('walkthrough.tours', `only the first ${W.maxTours} tours were loaded`);
  const tourIds = new Set<string>();
  tours.slice(0, W.maxTours).forEach((t: unknown, i: number) => {
    const path = `walkthrough.tours[${i}]`;
    const p = tourSchema.safeParse(t);
    if (!p.success) return warn(path, `removed: ${p.error.issues.map(describeZodIssue).join('; ')}`);
    if (tourIds.has(p.data.id)) return warn(path, 'removed: duplicate id');
    const stops = p.data.stops.slice(0, W.maxStops).filter((s) => seen.has(s.viewpointId));
    if (stops.length < Math.min(p.data.stops.length, W.maxStops)) warn(path, 'stops naming a missing viewpoint were removed');
    if (!stops.length) return warn(path, 'removed: no stops left');
    tourIds.add(p.data.id);
    const tour: Tour = { id: p.data.id, name: p.data.name.trim() || 'Tour', stops };
    out.tours.push(tour);
  });
  return out;
}
