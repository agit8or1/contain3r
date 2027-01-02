/**
 * Commands: the only way the editor changes the design. Each returns a Mutation for
 * EditorStore.execute (one undo step). Recipes validate their input and throw CommandError
 * to reject a change without touching the design.
 */
import { current, type Draft } from 'immer';
import { inText,
  ACCESS_LEVELS,
  parseAccess,
  parseBody,
  parseUseDistances,
  parseBoardCutting,
  parseSteelLimits, type SteelLimits, parseRoomRelations, relationProblem, type RoomRelation, parseAttachmentPolicy, type AttachmentPolicy, parseContainerSupply, type SupplyKind, type SupplyOffer,
  TRADE_RECORDS, TRADE_REFERENCE_LENGTH, tradeBasis, type TradeRecordId,
  type Body,
  type BoardCutting, type UseDistances,
  parseSpaceBrief,
  type SpaceBrief,
  type AccessGoal,
  CONNECTION_METHOD_LABELS,
  MEMBER_ROLE_LABELS,
  ROLE_LENGTH,
  approvalFingerprints,
  emptyStructure,
  structureDesignSchema,
  structureProblem,
  type Connection,
  type ConnectionCategory,
  type ConnectionMethod,
  type EngineeringDocument,
  type MemberRole,
  type SafetyItem,
  type SteelSection,
  type StructuralMember,
  type StructureDesign,
  PROTECTION_TEMPLATES,
  WEATHERPROOFING_LIMITS,
  starterWeatherproofing,
  starterRoofing,
  factoryRoofing,
  type RoofSystem,
  type FactoryRoofSurvey,
  roofingDesignSchema,
  roofingProblem,
  ROOFING_LIMITS,
  starterFoundation,
  foundationDesignSchema,
  foundationProblem,
  parseCondition,
  parseProperty,
  CROSSING_KEY,
  MAX_CROSSINGS,
  crossingSchema,
  type CrossingEntry,
  scheduleSchema,
  type BuildSchedule,
  type TaskTime,
  MAX_REVIEWS,
  reviewBasis,
  permitBasis,
  permitSchema,
  PERMIT_STEP_IDS,
  type PermitRecord,
  type PermitStep,
  reviewSchema,
  type ReviewRecord,
  type Property,
  MAX_NEED, NEEDS, isNumberNeed, type Need, type NeedKey,
  CONDITIONS, ENERGIES, ENERGY_FIGURES, ENERGY_USES, energyFigureOk, type Energy, type EnergyFigure, type EnergyUse,
  weatherproofingDesignSchema,
  weatherproofingProblem,
  type CorrugationProfile,
  type Exposure,
  type JointKind,
  type JointSeal,
  type Penetration,
  type PenetrationKind,
  type ProtectedSurface,
  type ProtectionSystem,
  type ProtectionTemplate,
  type Sealant,
  type SealantProduct,
  type WeatherproofingDesign,
  type YardDrainage,
  type WaterHeaterKind,
  isRoomAir,
  waterHeaterDef,
  parseNetwork,
  parsePower,
  type NetworkPlan,
  type PowerPlan,
  yardPlanOf,
  yardRecordOf,
  type RoofingDesign,
  type RoofOverride,
  type RoofLowSide,
  type RoofOpening,
  type FoundationDesign,
  type Condition,
  type ConditionId,
  INSULATION_LIMITS,
  insulationDesignSchema,
  acousticsDesignSchema,
  type AcousticsDesign,
  insulationProblem,
  freeOfShell,
  presetDesign,
  type FaceLining,
  type ShellException,
  type FaceSide,
  presetLayers,
  PRESET_LABELS,
  type InsulationDesign,
  type InsulationSystem,
  type PresetId,
  type SurfaceClass,
  CONTRACTOR_LIMITS,
  contractorPriceSchema,
  type ContractorPrice,
  RATE_LIMITS,
  rateLineProblem,
  rateLineSchema,
  type RateLine,
  CONTAINER_SPECS,
  DOOR_FINISHES,
  DOOR_STYLES,
  type DoorOptions,
  FINISHES,
  isFinishId,
  CUSTOM_LIMITS,
  DEVICE_DEFS,
  FURNITURE_DEFS,
  OPENING_DEFS,
  OUTDOOR_DEFS,
  OVERHEAD,
  PACKED_LIMITS,
  overheadOk,
  type OverheadId,
  RAIL_LIMITS,
  type PackedSize,
  RISER_LIMITS,
  V4_LIMITS,
  WALL_DEFS,
  clampOffset,
  doorOperation,
  FRONT_TURNED,
  hostSideLengthMm,
  defaultAllowances,
  newId,
  normaliseRotation,
  turnedRot,
  type ContainerEntity,
  type Design,
  type Entity,
  type DeviceType,
  type FurnitureType,
  type OpeningType,
  type OutdoorType,
  type ProductRef,
  type ProductSelection,
  type MaterialApproval,
  type MaterialRequirement,
  type FrozenEstimateRecord,
  MATERIAL_ITEM_KEY,
  type Rotation,
  type Side,
  type SpaceTag,
  ROOM_SORTS,
  type SpecId,
  type WallType,
  type Assembly,
  assemblySchema,
  WALKTHROUGH_LIMITS,
  ID_PATTERN,
  normaliseYawDeg,
  type Tour,
  type Viewpoint,
  type JoinRemoval, foundationBasis, recorded, upliftBasis
} from '@contain3r/model/v4';
import { containerRect, entityRect, freeSpanForRemoval, rotateQ, sharedFace, unionRect, type Rect } from '@contain3r/geometry';
import { ISSUE_KEY, ISSUE_LIMITS, ISSUE_STATES,
  costingSchema,
  type Costing, clearProblem, issueWants, type DeviceEntity, type IssueState, type OpeningClear } from '@contain3r/model/v4';
import { CommandError, type Mutation } from './store.js';

type D = Draft<Design>;

/** Minimum shared face length for combining two containers (mm). */
export const MIN_COMBINE_FACE_MM = 600;

function assertLevel(d: D, levelId: string) {
  if (!d.levels.some((l) => l.id === levelId)) throw new CommandError('level does not exist');
}
function assertCoord(...vs: number[]) {
  for (const v of vs)
    if (!Number.isFinite(v) || Math.abs(v) > V4_LIMITS.maxCoordMm) throw new CommandError('position is out of range');
}
function get(d: D, id: string): Draft<Entity> {
  const e = d.entities[id];
  if (!e) throw new CommandError('item does not exist');
  return e;
}

/** Ids that must go with `ids`: openings hosted on them and joins that reference them. */
export function dependents(d: Design | D, ids: Iterable<string>): Set<string> {
  const set = new Set(ids);
  for (const id in d.entities) {
    const e = d.entities[id]!;
    if (e.kind === 'opening' && e.hostId && set.has(e.hostId)) set.add(id);
    if (e.kind === 'join' && (set.has(e.a) || set.has(e.b))) set.add(id);
  }
  return set;
}

/** Expand a selection to whole groups. */
export function expandGroups(d: Design, ids: Iterable<string>): string[] {
  const set = new Set(ids);
  const groups = new Set<string>();
  for (const id of set) {
    const g = d.entities[id]?.groupId;
    if (g) groups.add(g);
  }
  if (groups.size)
    for (const id in d.entities) {
      const g = d.entities[id]!.groupId;
      if (g && groups.has(g)) set.add(id);
    }
  return [...set];
}

/* ------------------------------------------------------------------ factories */

export interface PlaceArgs {
  levelId: string;
  cx: number;
  cy: number;
  rot?: Rotation;
}

export function makeContainer(spec: SpecId | 'custom', a: PlaceArgs, custom?: ContainerEntity['custom']): ContainerEntity {
  const c: ContainerEntity = { id: newId(), levelId: a.levelId, kind: 'container', spec, cx: a.cx, cy: a.cy, rot: a.rot ?? 0 };
  if (spec === 'custom') c.custom = custom ?? { lengthMm: 6058, widthMm: 2438, heightMm: 2591 };
  return c;
}
export function makeFurniture(type: FurnitureType, a: PlaceArgs): Entity {
  return { id: newId(), levelId: a.levelId, kind: 'furniture', type, cx: a.cx, cy: a.cy, rot: a.rot ?? 0 };
}
/** An electrical device at its usual height. */
export function makeDevice(type: DeviceType, a: PlaceArgs & { circuit?: string }): Entity {
  return { id: newId(), levelId: a.levelId, kind: 'device', type, cx: a.cx, cy: a.cy, rot: a.rot ?? 0, heightMm: DEVICE_DEFS[type].heightMm, ...(a.circuit ? { circuit: a.circuit } : {}) };
}
export function makeOutdoor(type: OutdoorType, a: PlaceArgs): Entity {
  const def = OUTDOOR_DEFS[type];
  return { id: newId(), levelId: a.levelId, kind: 'outdoor', type, cx: a.cx, cy: a.cy, rot: a.rot ?? 0, widthMm: def.widthMm, depthMm: def.depthMm };
}
export function makeWall(type: WallType, levelId: string, x1: number, y1: number, x2: number, y2: number): Entity {
  return { id: newId(), levelId, kind: 'wall', type, x1, y1, x2, y2, thicknessMm: WALL_DEFS[type].thicknessMm };
}
export function makeHostedOpening(type: OpeningType, levelId: string, hostId: string, side: Side, offsetMm: number): Entity {
  const def = OPENING_DEFS[type];
  return { id: newId(), levelId, kind: 'opening', type, hostId, side, offsetMm, widthMm: def.widthMm, heightMm: def.heightMm, sillMm: def.sillMm };
}
export function makeFreeOpening(type: OpeningType, a: PlaceArgs): Entity {
  const def = OPENING_DEFS[type];
  return { id: newId(), levelId: a.levelId, kind: 'opening', type, hostId: null, cx: a.cx, cy: a.cy, rot: a.rot ?? 0, widthMm: def.widthMm, heightMm: def.heightMm, sillMm: def.sillMm };
}

/* ------------------------------------------------------------------ entity commands */

export function addEntities(entities: Entity[], label = entities.length === 1 ? 'Add item' : `Add ${entities.length} items`): Mutation {
  return {
    label,
    select: entities.filter((e) => e.kind !== 'join').map((e) => e.id),
    recipe: (d) => {
      for (const e of entities) {
        if (d.entities[e.id]) throw new CommandError('duplicate id');
        assertLevel(d, e.levelId);
        if ('cx' in e) assertCoord(e.cx, e.cy);
        if (e.kind === 'wall') assertCoord(e.x1, e.y1, e.x2, e.y2);
        d.entities[e.id] = structuredClone(e) as Draft<Entity>;
      }
      for (const e of entities) {
        if (e.kind !== 'opening' || e.hostId === null) continue;
        const host = d.entities[e.hostId];
        if (!host || (host.kind !== 'container' && host.kind !== 'wall') || host.levelId !== e.levelId) throw new CommandError('an opening must be on a container or wall on the same level');
        const o = d.entities[e.id] as Draft<Entity> & { offsetMm: number; side: Side; widthMm: number };
        if (host.kind === 'wall' && (o.side === 'E' || o.side === 'W')) o.side = o.side === 'E' ? 'N' : 'S';
        o.offsetMm = clampOffset(o.offsetMm, hostSideLengthMm(host, o.side), o.widthMm);
      }
    },
  };
}

/** Replace the devices an automatic layout placed (electrical, or heating and cooling); those placed or edited by hand stay. */
export function setAutoDevices(devices: readonly DeviceEntity[], hvac = false): Mutation {
  return {
    label: hvac ? 'Lay out heating and cooling' : 'Lay out electrical',
    recipe: (d) => {
      for (const id in d.entities) {
        const e = d.entities[id]!;
        if (e.kind === 'device' && e.auto && (DEVICE_DEFS[e.type].group === 'hvac') === hvac) delete d.entities[id];
      }
      for (const e of devices) {
        if (d.entities[e.id]) throw new CommandError('duplicate id');
        assertLevel(d, e.levelId);
        assertCoord(e.cx, e.cy);
        d.entities[e.id] = { ...e, auto: true } as Draft<Entity>;
      }
    },
  };
}

/** Lock or unlock items of any kind: a locked one is not moved, turned or deleted, by hand or by a correction. */
export function lockEntities(ids: readonly string[], on: boolean): Mutation {
  return {
    label: `${on ? 'Lock' : 'Unlock'}${ids.length > 1 ? ` ${ids.length} items` : ''}`,
    recipe: (d) => {
      const es = ids.flatMap((id) => (d.entities[id] && d.entities[id]!.kind !== 'join' ? [d.entities[id]!] : []));
      if (!es.length) throw new CommandError('nothing to lock');
      for (const e of es) {
        if (on) e.locked = true;
        else delete e.locked;
        // where the owner wants it: laying out the systems again keeps it
        if (on && e.kind === 'device') delete e.auto;
      }
    },
  };
}

export function deleteEntities(ids: string[]): Mutation {
  return {
    label: ids.length === 1 ? 'Delete item' : `Delete ${ids.length} items`,
    select: [],
    recipe: (d) => {
      const all = dependents(d, ids.filter((id) => d.entities[id] && !d.entities[id]!.locked));
      if (!all.size) throw new CommandError('nothing to delete');
      for (const id of all) delete d.entities[id];
    },
  };
}

/** within this of a container's edge, a wall stands on the edge */
const ON_EDGE_MM = 80;

/**
 * What stands inside the containers among `ids`, to move with them (owner request 2026-12-22):
 * furniture and appliances, free doors and windows, interior stairs and interior walls. Not in it:
 * the ids themselves, locked items (they stay where they are locked) and what stands outside.
 * A wall on the line between two containers goes with both, or with the one whose inner walls meet
 * it; when that does not tell, with the container moved. `locked`: locked items and containers count
 * too (for copying: a lock is against moving).
 */
export function containerContents(d: Design | D, ids: readonly string[], opts: { locked?: boolean } = {}): string[] {
  const given = new Set(ids);
  const moving: { id: string; levelId: string; r: Rect }[] = [];
  const levels = new Set<string>();
  for (const id of given) {
    const e = d.entities[id];
    if (e?.kind !== 'container' || (e.locked && !opts.locked)) continue;
    moving.push({ id, levelId: e.levelId, r: containerRect(e as ContainerEntity) });
    levels.add(e.levelId);
  }
  if (!moving.length) return [];
  const all = Object.values(d.entities).filter((e) => levels.has(e.levelId));
  const holds = (r: Rect, x: number, y: number, m = 0) => x >= r.minX - m && x <= r.maxX + m && y >= r.minY - m && y <= r.maxY + m;
  const out: string[] = [];
  const edgeWalls: Extract<Entity, { kind: 'wall' }>[] = [];
  for (const e of all) {
    if (given.has(e.id) || (e.locked && !opts.locked)) continue;
    const on = moving.filter((m) => m.levelId === e.levelId);
    if (e.kind === 'furniture' || e.kind === 'device' || (e.kind === 'outdoor' && e.type === 'stairsInterior') || (e.kind === 'opening' && e.hostId === null)) {
      if (on.some((m) => holds(m.r, e.cx, e.cy))) out.push(e.id);
    } else if (e.kind === 'wall') {
      const x = (e.x1 + e.x2) / 2;
      const y = (e.y1 + e.y2) / 2;
      const m = on.find((c) => holds(c.r, e.x1, e.y1, ON_EDGE_MM) && holds(c.r, e.x2, e.y2, ON_EDGE_MM));
      if (!m) continue;
      if (holds(m.r, x, y, -ON_EDGE_MM)) out.push(e.id);
      else edgeWalls.push(e as Extract<Entity, { kind: 'wall' }>);
    }
  }
  if (edgeWalls.length) {
    const boxes = all.flatMap((e) => (e.kind === 'container' ? [{ id: e.id, levelId: e.levelId, r: containerRect(e as ContainerEntity) }] : []));
    const walls = all.flatMap((e) => (e.kind === 'wall' ? [e as Extract<Entity, { kind: 'wall' }>] : []));
    const goes = new Set(moving.map((m) => m.id));
    for (const w of edgeWalls) {
      const beside = boxes.filter((c) => c.levelId === w.levelId && holds(c.r, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, ON_EDGE_MM));
      // containers with an inner wall that ends on this one
      const line: Rect = { minX: Math.min(w.x1, w.x2), maxX: Math.max(w.x1, w.x2), minY: Math.min(w.y1, w.y2), maxY: Math.max(w.y1, w.y2) };
      const own = beside.filter((c) =>
        walls.some((v) => v.levelId === w.levelId && holds(c.r, (v.x1 + v.x2) / 2, (v.y1 + v.y2) / 2, -ON_EDGE_MM) && (holds(line, v.x1, v.y1, ON_EDGE_MM) || holds(line, v.x2, v.y2, ON_EDGE_MM))),
      );
      if (own.length === 1 ? goes.has(own[0]!.id) : true) out.push(w.id);
    }
  }
  return out;
}
/** The ids with what stands inside the containers among them. */
export const withContents = (d: Design | D, ids: readonly string[]): string[] => [...ids, ...containerContents(d, ids)];

/** Move entities by (dx, dy). Hosted openings move with their host; walls move both ends. */
export function moveRecipe(ids: readonly string[], dx: number, dy: number) {
  return (d: D) => {
    for (const id of ids) {
      const e = d.entities[id];
      if (!e || e.locked) continue;
      if ('cx' in e) {
        e.cx += dx;
        e.cy += dy;
        assertCoord(e.cx, e.cy);
      } else if (e.kind === 'wall') {
        e.x1 += dx;
        e.y1 += dy;
        e.x2 += dx;
        e.y2 += dy;
        assertCoord(e.x1, e.y1, e.x2, e.y2);
      }
    }
  };
}

/** Move entities, and what stands inside the containers among them, by (dx, dy). */
export function moveEntities(ids: string[], dx: number, dy: number, label = 'Move'): Mutation {
  return { label, recipe: (d) => moveRecipe(withContents(d, ids), dx, dy)(d) };
}

/** Slide a hosted opening along its wall (or onto another wall/host). */
export function placeOpeningRecipe(id: string, hostId: string, side: Side, offsetMm: number) {
  return (d: D) => {
    const o = get(d, id);
    const host = get(d, hostId);
    if (o.kind !== 'opening' || (host.kind !== 'container' && host.kind !== 'wall') || host.levelId !== o.levelId) throw new CommandError('cannot place the opening there');
    if (host.kind === 'wall' && (side === 'E' || side === 'W')) side = side === 'E' ? 'N' : 'S';
    const next = {
      id: o.id,
      levelId: o.levelId,
      kind: 'opening' as const,
      type: o.type,
      hostId,
      side,
      offsetMm: clampOffset(offsetMm, hostSideLengthMm(host, side), o.widthMm),
      widthMm: o.widthMm,
      heightMm: o.heightMm,
      sillMm: o.sillMm,
      ...(o.groupId ? { groupId: o.groupId } : {}),
    };
    d.entities[id] = next;
  };
}

type Patchable = Partial<Record<string, unknown>>;

const NUM_FIELDS: Record<string, [number, number]> = {
  cx: [-V4_LIMITS.maxCoordMm, V4_LIMITS.maxCoordMm],
  cy: [-V4_LIMITS.maxCoordMm, V4_LIMITS.maxCoordMm],
  x1: [-V4_LIMITS.maxCoordMm, V4_LIMITS.maxCoordMm],
  y1: [-V4_LIMITS.maxCoordMm, V4_LIMITS.maxCoordMm],
  x2: [-V4_LIMITS.maxCoordMm, V4_LIMITS.maxCoordMm],
  y2: [-V4_LIMITS.maxCoordMm, V4_LIMITS.maxCoordMm],
  offsetMm: [-V4_LIMITS.maxCoordMm, V4_LIMITS.maxCoordMm],
  widthMm: [50, 100_000],
  depthMm: [50, 100_000],
  heightMm: [50, 10_000],
  sillMm: [0, 10_000],
  thicknessMm: [10, 1_000],
};

/**
 * Set properties of one entity with validation. Changing a container's spec or size re-clamps
 * the openings on it.
 */
export function setProps(id: string, props: Patchable, label = 'Edit properties'): Mutation {
  return {
    label,
    recipe: (d) => {
      const e = get(d, id) as unknown as Record<string, unknown> & Draft<Entity>;
      if (e.kind === 'device') delete e.auto; // edited by hand: laying out again keeps it
      for (const [k, v] of Object.entries(props)) {
        if (k === 'id' || k === 'kind' || k === 'levelId') throw new CommandError(`${k} cannot be edited here`);
        if (k in NUM_FIELDS) {
          const [lo, hi] = NUM_FIELDS[k]!;
          if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new CommandError(`${k} must be between ${lo} and ${hi}`);
          if (!(k in e)) throw new CommandError(`${k} does not apply to this item`);
          e[k] = v;
        } else if (k === 'rot') {
          if (!('rot' in e)) throw new CommandError('this item cannot be rotated');
          e.rot = normaliseRotation(Number(v));
        } else if (k === 'spec') {
          if (e.kind !== 'container') throw new CommandError('spec applies to containers');
          if (v !== 'custom' && !(typeof v === 'string' && v in CONTAINER_SPECS)) throw new CommandError('unknown container spec');
          if (v === 'custom' && !e.custom) {
            const s = e.spec === 'custom' ? null : CONTAINER_SPECS[e.spec].external;
            e.custom = s ? { lengthMm: s.lengthMm, widthMm: s.widthMm, heightMm: s.heightMm } : { lengthMm: 6058, widthMm: 2438, heightMm: 2591 };
          }
          if (v !== 'custom') delete e.custom;
          e.spec = v as SpecId | 'custom';
        } else if (k === 'custom') {
          if (e.kind !== 'container' || e.spec !== 'custom') throw new CommandError('custom dimensions need a custom container');
          const c = v as Record<string, unknown>;
          for (const f of ['lengthMm', 'widthMm', 'heightMm'] as const) {
            const n = c?.[f];
            const [lo, hi] = CUSTOM_LIMITS[f];
            if (typeof n !== 'number' || !Number.isFinite(n) || n < lo || n > hi) throw new CommandError(`${f} must be between ${lo} and ${hi} mm`);
          }
          e.custom = { lengthMm: c.lengthMm as number, widthMm: c.widthMm as number, heightMm: c.heightMm as number };
        } else if (k === 'label') {
          if (e.kind !== 'container') throw new CommandError('label applies to containers');
          const s = String(v ?? '').trim().slice(0, V4_LIMITS.maxNameLength);
          if (s) e.label = s;
          else delete e.label;
        } else if (k === 'type') {
          const table = e.kind === 'opening' ? OPENING_DEFS : e.kind === 'furniture' ? FURNITURE_DEFS : e.kind === 'outdoor' ? OUTDOOR_DEFS : e.kind === 'wall' ? WALL_DEFS : e.kind === 'device' ? DEVICE_DEFS : null;
          if (!table || typeof v !== 'string' || !(v in table)) throw new CommandError('unknown type');
          // landscaping stays landscaping: a deck or roof never turns into a tree (its quantities would vanish)
          if (e.kind === 'outdoor' && (OUTDOOR_DEFS[e.type].kind === 'site') !== (OUTDOOR_DEFS[v as OutdoorType].kind === 'site')) throw new CommandError('a site item changes only to another site item');
          (e as { type: string }).type = v;
          if (e.kind === 'opening') {
            const def = OPENING_DEFS[v as OpeningType];
            e.widthMm = def.widthMm;
            e.heightMm = def.heightMm;
            e.sillMm = def.sillMm;
            if (!doorOperation(v as OpeningType)) delete e.door;
          } else if (e.kind === 'device') e.heightMm = DEVICE_DEFS[v as DeviceType].heightMm;
          else if (e.kind === 'wall') e.thicknessMm = WALL_DEFS[v as WallType].thicknessMm;
          else if (e.kind === 'outdoor') {
            e.widthMm = OUTDOOR_DEFS[v as OutdoorType].widthMm;
            e.depthMm = OUTDOOR_DEFS[v as OutdoorType].depthMm;
          }
        } else if (k === 'circuit') {
          if (e.kind !== 'device') throw new CommandError('circuit applies to electrical devices');
          const s = String(v ?? '').trim().slice(0, 60);
          if (s) e.circuit = s;
          else delete e.circuit;
        } else if (k === 'outRot') {
          if (e.kind !== 'device') throw new CommandError('an outside wall is chosen for fans, hoods and units');
          if (v === null || v === '') delete e.outRot;
          else if ([0, 90, 180, 270].includes(Number(v))) e.outRot = Number(v) as Rotation;
          else throw new CommandError('the outside wall must face 0, 90, 180 or 270');
        } else if (k === 'side') {
          if (e.kind !== 'opening' || e.hostId === null) throw new CommandError('side applies to openings on a wall');
          if (!['N', 'E', 'S', 'W'].includes(String(v))) throw new CommandError('side must be N, E, S or W');
          e.side = v as Side;
          if (d.entities[e.hostId]?.kind === 'wall' && (e.side === 'E' || e.side === 'W')) throw new CommandError('an opening on a wall faces N or S');
        } else if (k === 'risers') {
          if (e.kind !== 'outdoor' || OUTDOOR_DEFS[e.type].kind !== 'stairs') throw new CommandError('risers apply to stairs');
          if (v === null || v === undefined) delete e.risers;
          else if (typeof v !== 'number' || !Number.isInteger(v) || v < RISER_LIMITS[0] || v > RISER_LIMITS[1]) throw new CommandError(`risers must be a whole number from ${RISER_LIMITS[0]} to ${RISER_LIMITS[1]}`);
          else e.risers = v;
        } else if (k === 'guardMm' || k === 'railMm') {
          const of = k === 'guardMm' ? 'deck' : 'stairs';
          if (e.kind !== 'outdoor' || OUTDOOR_DEFS[e.type].kind !== of) throw new CommandError(k === 'guardMm' ? 'a guard applies to decks and balconies' : 'a handrail applies to stairs');
          if (v === null || v === undefined) delete e[k];
          else if (typeof v !== 'number' || !(v >= RAIL_LIMITS[0] && v <= RAIL_LIMITS[1])) throw new CommandError(`the height must be between ${RAIL_LIMITS[0]} and ${RAIL_LIMITS[1]} mm`);
          else e[k] = v;
        } else if (k === 'door') {
          if (e.kind !== 'opening' || !doorOperation(e.type)) throw new CommandError('door options apply to doors');
          e.door = patchDoorOptions(e.door, v);
          if (!e.door) delete e.door;
        } else if (k === 'locked') {
          if (v) e.locked = true;
          else delete e.locked;
        } else if (k === 'status') {
          if (e.kind !== 'join' || (v !== 'preliminary-engineering' && v !== 'engineer-specified')) throw new CommandError('invalid status');
          e.status = v;
        } else if (k === 'removal') {
          if (e.kind !== 'join') throw new CommandError('removal applies to wall removals');
          if (v === null || v === undefined) {
            for (const oid in d.entities) {
              const o = d.entities[oid]!;
              if (oid !== id && o.kind === 'join' && ((o.a === e.a && o.b === e.b) || (o.a === e.b && o.b === e.a)))
                throw new CommandError('this wall has other removals: delete them before removing the whole wall');
            }
            delete e.removal;
          } else e.removal = checkRemoval(v);
        } else throw new CommandError(`unknown property ${k}`);
      }
      reclampOpenings(d, id);
    },
  };
}

/**
 * A partial wall removal (directive 2026-12-18 §2): offset and width along the shared wall, sill
 * and head above the floor, all mm. Whether it lies on the shared wall is checked by the takeoff
 * and the structure screen (a removal off the wall is reported, not silently moved).
 */
export function checkRemoval(v: unknown): JoinRemoval {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new CommandError('removal must be an object');
  const r = v as Record<string, unknown>;
  const n = (k: string) => {
    const x = r[k];
    if (typeof x !== 'number' || !Number.isFinite(x)) throw new CommandError(`removal ${k} must be a number`);
    return x;
  };
  const out = { offsetMm: n('offsetMm'), widthMm: n('widthMm'), sillMm: n('sillMm'), headMm: n('headMm') };
  if (out.offsetMm < 0 || out.offsetMm > 100_000) throw new CommandError('removal offset must be 0 to 100 m');
  if (out.widthMm <= 0 || out.widthMm > 100_000) throw new CommandError('removal width must be more than 0');
  if (out.sillMm < 0 || out.headMm > 10_000) throw new CommandError('removal sill and head must be 0 to 10 m');
  if (out.headMm <= out.sillMm) throw new CommandError('removal head must be above the sill');
  return out;
}

/**
 * Merge a patch of door options (style, finish, colour, hinge side). A field set to null is
 * cleared (back to the type's default). Returns undefined when nothing is left.
 */
export function patchDoorOptions(cur: DoorOptions | undefined, patch: unknown): DoorOptions | undefined {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new CommandError('door options must be an object');
  const out: Record<string, string> = { ...(cur ?? {}) };
  const allowed: Record<string, (x: string) => boolean> = {
    style: (x) => x in DOOR_STYLES,
    finish: (x) => x in DOOR_FINISHES,
    color: (x) => /^#[0-9a-fA-F]{6}$/.test(x),
    hinge: (x) => x === 'start' || x === 'end',
  };
  for (const [f, x] of Object.entries(patch as Record<string, unknown>)) {
    const ok = allowed[f];
    if (!ok) throw new CommandError(`unknown door option ${f}`);
    if (x === null || x === undefined) delete out[f];
    else if (typeof x !== 'string' || !ok(x)) throw new CommandError(`invalid door ${f}`);
    else out[f] = f === 'color' ? x.toLowerCase() : x;
  }
  return Object.keys(out).length ? (out as DoorOptions) : undefined;
}

/** Keep openings on their walls after a host or opening change. */
export function reclampOpenings(d: D, id: string) {
  const e = d.entities[id];
  if (!e) return;
  const fix = (o: Draft<Entity>) => {
    if (o.kind !== 'opening' || o.hostId === null) return;
    const host = d.entities[o.hostId];
    if (host?.kind !== 'container' && host?.kind !== 'wall') return;
    const off = clampOffset(o.offsetMm, hostSideLengthMm(host, o.side), o.widthMm);
    if (off !== o.offsetMm) o.offsetMm = off;
  };
  if (e.kind === 'opening') fix(e);
  if (e.kind === 'container' || e.kind === 'wall') for (const k in d.entities) if ((d.entities[k] as { hostId?: string }).hostId === id) fix(d.entities[k]!);
}

/** Bounds used for group operations (rotate/align). */
function boundsOf(d: Design | D, ids: readonly string[]): Map<string, Rect> {
  const m = new Map<string, Rect>();
  for (const id of ids) {
    const e = d.entities[id];
    if (!e) continue;
    const r = entityRect(d as Design, e as Entity);
    if (r) m.set(id, r);
  }
  return m;
}

/**
 * Rotate 90° clockwise (or counter-clockwise) about the centre of the selection. A single item
 * rotates in place. Hosted openings follow their containers, and so does what stands inside them.
 */
export function rotateEntities(ids: string[], ccw = false): Mutation {
  return {
    label: 'Rotate',
    recipe: (d) => {
      const movable = ids.filter((id) => {
        const e = d.entities[id];
        return e && !e.locked && (('rot' in e && !(e.kind === 'opening' && e.hostId !== null)) || e.kind === 'wall');
      });
      if (!movable.length) throw new CommandError('nothing to rotate');
      const bb = unionRect(boundsOf(d, movable).values())!;
      const px = (bb.minX + bb.maxX) / 2;
      const py = (bb.minY + bb.maxY) / 2;
      const turn: Rotation = ccw ? 270 : 90;
      const rp = (x: number, y: number) => {
        const p = rotateQ(x - px, y - py, turn);
        return { x: px + p.x, y: py + p.y };
      };
      // a partial wall removal is measured from the lower end of the shared wall, which may be its other end afterwards
      const turning = new Set(movable);
      const removals = Object.values(d.entities).flatMap((j) => {
        if (j.kind !== 'join' || !j.removal || !turning.has(j.a) || !turning.has(j.b)) return [];
        const face = sharedFace(containerRect(d.entities[j.a] as ContainerEntity), containerRect(d.entities[j.b] as ContainerEntity));
        return face && face.axis === (ccw ? 'y' : 'x') ? [[j, face.to - face.from - j.removal.offsetMm - j.removal.widthMm] as const] : [];
      });
      for (const id of withContents(d, movable)) {
        const e = d.entities[id]!;
        if (e.kind === 'wall') {
          const a = rp(e.x1, e.y1);
          const b = rp(e.x2, e.y2);
          Object.assign(e, { x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        } else if ('rot' in e) {
          const c = rp(e.cx, e.cy);
          e.cx = c.x;
          e.cy = c.y;
          e.rot = turnedRot(e, turn);
          if (e.kind === 'device' && e.outRot !== undefined) e.outRot = ((e.outRot + turn) % 360) as Rotation;
        }
      }
      for (const [j, offsetMm] of removals) j.removal!.offsetMm = offsetMm;
      const clockwise = { minX: 'minY', minY: 'maxX', maxX: 'maxY', maxY: 'minX' } as const;
      turnLowSides(d, movable, (s) => (ccw ? clockwise[clockwise[clockwise[s]]] : clockwise[s]));
    },
  };
}

/** The side a roof drains to is a side of the plan: it goes round with its container. */
function turnLowSides(d: D, ids: readonly string[], to: (s: RoofLowSide) => RoofLowSide) {
  for (const id of ids) {
    const r = d.roofing?.roofs[id];
    if (r?.low) r.low = to(r.low);
  }
}

/**
 * Mirror about the middle of the selection, left to right or (`topToBottom`) top to bottom, with what stands
 * inside the containers among it. Lengths, rooms and ways through stay the same; doors change hands. An item
 * keeps its own shape: a product with a left and a right side is turned, not made the other way round.
 */
export function mirrorEntities(ids: string[], topToBottom = false): Mutation {
  return {
    label: 'Mirror',
    recipe: (d) => {
      const movable = ids.filter((id) => {
        const e = d.entities[id];
        return e && !e.locked && (('rot' in e && !(e.kind === 'opening' && e.hostId !== null)) || e.kind === 'wall');
      });
      if (!movable.length) throw new CommandError('nothing to mirror');
      const bb = unionRect(boundsOf(d, movable).values())!;
      const [sx, sy] = [bb.minX + bb.maxX, bb.minY + bb.maxY];
      const mx = (x: number) => (topToBottom ? x : sx - x);
      const my = (y: number) => (topToBottom ? sy - y : y);
      // a direction along the plan's x at 0 and one along its y at 0
      const alongX = (r: Rotation) => (((topToBottom ? 360 : 540) - r) % 360) as Rotation;
      const alongY = (r: Rotation) => (((topToBottom ? 540 : 360) - r) % 360) as Rotation;
      const going = new Set(withContents(d, movable));
      const removals = Object.values(d.entities).flatMap((j) => {
        if (j.kind !== 'join' || !j.removal || !going.has(j.a) || !going.has(j.b)) return [];
        const face = sharedFace(containerRect(d.entities[j.a] as ContainerEntity), containerRect(d.entities[j.b] as ContainerEntity));
        return face && face.axis === (topToBottom ? 'x' : 'y') ? [[j, face.to - face.from - j.removal.offsetMm - j.removal.widthMm] as const] : [];
      });
      const otherHand = (o: { type: OpeningType; door?: DoorOptions }) => {
        if (doorOperation(o.type)) o.door = { ...o.door, hinge: o.door?.hinge === 'end' ? 'start' : 'end' };
      };
      for (const e of Object.values(d.entities)) {
        if (e.kind !== 'opening' || e.hostId === null || !going.has(e.hostId)) continue;
        const host = d.entities[e.hostId]!;
        // the other face of a wall; the other long side of a container, whose ends stay its ends
        if (e.side === 'N' || e.side === 'S') e.side = e.side === 'N' ? 'S' : 'N';
        if (host.kind !== 'container') continue;
        // a container's sides are measured clockwise: seen in a mirror, from the other end
        e.offsetMm = hostSideLengthMm(host, e.side) - e.offsetMm;
        otherHand(e);
      }
      for (const id of going) {
        const e = d.entities[id]!;
        if (e.kind === 'wall') Object.assign(e, { x1: mx(e.x1), y1: my(e.y1), x2: mx(e.x2), y2: my(e.y2) });
        else if ('rot' in e) {
          e.cx = mx(e.cx);
          e.cy = my(e.cy);
          e.rot = e.kind === 'container' || (e.kind === 'furniture' && FRONT_TURNED.has(e.type)) ? alongX(e.rot) : alongY(e.rot);
          if (e.kind === 'opening') otherHand(e);
          if (e.kind === 'device' && e.outRot !== undefined) e.outRot = alongY(e.outRot);
        }
      }
      for (const [j, offsetMm] of removals) j.removal!.offsetMm = offsetMm;
      // the long sides of a container change places, as for its openings; its ends stay its ends
      for (const id of going) {
        const f = d.insulation?.faces?.[id];
        if (!f) continue;
        const { N, S } = f;
        delete f.N;
        delete f.S;
        if (N) f.S = N;
        if (S) f.N = S;
      }
      for (const id of going) {
        const r = d.insulation?.raceways?.[id];
        if (r) d.insulation!.raceways![id] = r.map((x) => (x === 'N' ? 'S' : x === 'S' ? 'N' : x));
      }
      const across: Partial<Record<RoofLowSide, RoofLowSide>> = topToBottom ? { minY: 'maxY', maxY: 'minY' } : { minX: 'maxX', maxX: 'minX' };
      turnLowSides(d, movable, (s) => across[s] ?? s);
    },
  };
}

/**
 * Duplicate entities, offset by (dx, dy), with what stands inside the containers among them (owner
 * request 2026-12-22). Openings on duplicated containers and walls and joins between
 * duplicated containers are copied too. A hosted opening duplicated on its own stays on the same
 * wall, next to the original.
 */
export function duplicateEntities(d0: Design, ids: string[], dx: number, dy: number): Mutation {
  const set = new Set(ids.filter((id) => d0.entities[id] && d0.entities[id]!.kind !== 'join'));
  const all = new Set([...set, ...containerContents(d0, [...set], { locked: true })]);
  const src = [...all];
  for (const id in d0.entities) {
    if (all.has(id)) continue;
    const e = d0.entities[id]!;
    if (e.kind === 'opening' && e.hostId && all.has(e.hostId)) src.push(id);
    if (e.kind === 'join' && set.has(e.a) && set.has(e.b)) src.push(id);
  }
  const idMap = new Map(src.map((id) => [id, newId()]));
  const groupMap = new Map<string, string>();
  const copies: Entity[] = src.map((id) => {
    const e = structuredClone(d0.entities[id]!) as Entity;
    e.id = idMap.get(id)!;
    delete e.locked;
    if (e.groupId) {
      if (!groupMap.has(e.groupId)) groupMap.set(e.groupId, newId());
      e.groupId = groupMap.get(e.groupId)!;
    }
    if (e.kind === 'opening' && e.hostId) {
      if (idMap.has(e.hostId)) e.hostId = idMap.get(e.hostId)!;
      else e.offsetMm += e.widthMm + 300; // same wall, next to the original (clamped on add)
    } else if (e.kind === 'join') {
      e.a = idMap.get(e.a)!;
      e.b = idMap.get(e.b)!;
    } else if ('cx' in e) {
      e.cx += dx;
      e.cy += dy;
    } else if (e.kind === 'wall') {
      e.x1 += dx;
      e.x2 += dx;
      e.y1 += dy;
      e.y2 += dy;
    }
    return e;
  });
  const m = addEntities(copies, set.size === 1 ? 'Duplicate item' : `Duplicate ${set.size} items`);
  return { ...m, select: [...set].map((id) => idMap.get(id)!) };
}

/* ------------------------------------------------------------------ arrangement */

export type AlignMode = 'left' | 'right' | 'top' | 'bottom' | 'hcenter' | 'vcenter';

export function alignEntities(d0: Design, ids: string[], mode: AlignMode): Mutation {
  return {
    label: `Align ${mode}`,
    recipe: (d) => {
      const b = boundsOf(d0, ids.filter((id) => moveable(d0, id)));
      if (b.size < 2) throw new CommandError('select at least two items to align');
      const all = unionRect(b.values())!;
      const inside = contentsApart(d0, [...b.keys()]);
      for (const [id, r] of b) {
        let dx = 0;
        let dy = 0;
        if (mode === 'left') dx = all.minX - r.minX;
        if (mode === 'right') dx = all.maxX - r.maxX;
        if (mode === 'top') dy = all.minY - r.minY;
        if (mode === 'bottom') dy = all.maxY - r.maxY;
        if (mode === 'hcenter') dx = (all.minX + all.maxX) / 2 - (r.minX + r.maxX) / 2;
        if (mode === 'vcenter') dy = (all.minY + all.maxY) / 2 - (r.minY + r.maxY) / 2;
        moveRecipe([id, ...inside(id)], dx, dy)(d);
      }
    },
  };
}

/** Distribute items so the gaps between them are equal (horizontally or vertically). */
export function distributeEntities(d0: Design, ids: string[], axis: 'h' | 'v'): Mutation {
  return {
    label: axis === 'h' ? 'Distribute horizontally' : 'Distribute vertically',
    recipe: (d) => {
      const b = [...boundsOf(d0, ids.filter((id) => moveable(d0, id)))];
      if (b.length < 3) throw new CommandError('select at least three items to distribute');
      const lo = (r: Rect) => (axis === 'h' ? r.minX : r.minY);
      const size = (r: Rect) => (axis === 'h' ? r.maxX - r.minX : r.maxY - r.minY);
      b.sort((p, q) => lo(p[1]) - lo(q[1]));
      const start = lo(b[0]![1]);
      const end = Math.max(...b.map(([, r]) => lo(r) + size(r)));
      const gap = (end - start - b.reduce((s, [, r]) => s + size(r), 0)) / (b.length - 1);
      let at = start;
      const inside = contentsApart(d0, b.map(([id]) => id));
      for (const [id, r] of b) {
        const delta = at - lo(r);
        moveRecipe([id, ...inside(id)], axis === 'h' ? delta : 0, axis === 'v' ? delta : 0)(d);
        at += size(r) + gap;
      }
    },
  };
}

/** What each of several containers carries when they move by different amounts: nothing twice, and nothing that is itself arranged. */
function contentsApart(d: Design, ids: readonly string[]): (id: string) => string[] {
  const taken = new Set(ids);
  const by = new Map<string, string[]>();
  for (const id of ids) {
    const own = containerContents(d, [id]).filter((x) => !taken.has(x));
    for (const x of own) taken.add(x);
    by.set(id, own);
  }
  return (id) => by.get(id) ?? [];
}

function moveable(d: Design, id: string): boolean {
  const e = d.entities[id];
  return !!e && !e.locked && e.kind !== 'join' && !(e.kind === 'opening' && e.hostId !== null);
}

export function groupEntities(ids: string[]): Mutation {
  const gid = newId();
  return {
    label: 'Group',
    recipe: (d) => {
      const targets = ids.filter((id) => d.entities[id] && d.entities[id]!.kind !== 'join');
      if (targets.length < 2) throw new CommandError('select at least two items to group');
      for (const id of targets) d.entities[id]!.groupId = gid;
    },
  };
}

export function ungroupEntities(ids: string[]): Mutation {
  return {
    label: 'Ungroup',
    recipe: (d) => {
      let n = 0;
      for (const id of ids) {
        const e = d.entities[id];
        if (e?.groupId) {
          delete e.groupId;
          n++;
        }
      }
      if (!n) throw new CommandError('nothing is grouped');
    },
  };
}

/* ------------------------------------------------------------------ container operations */

/** Combine two adjacent containers into one space (shared wall removal — engineering-dependent). */
export function combineContainers(a: string, b: string): Mutation {
  return {
    label: 'Combine containers',
    recipe: (d) => {
      const A = get(d, a);
      const B = get(d, b);
      if (A.kind !== 'container' || B.kind !== 'container') throw new CommandError('select two containers');
      if (A.levelId !== B.levelId) throw new CommandError('containers must be on the same level');
      const f = sharedFace(containerRect(A), containerRect(B));
      if (!f || f.length < MIN_COMBINE_FACE_MM) throw new CommandError('containers must share a wall to be combined');
      for (const id in d.entities) {
        const j = d.entities[id]!;
        if (j.kind === 'join' && ((j.a === a && j.b === b) || (j.a === b && j.b === a))) throw new CommandError('already combined');
      }
      const id = newId();
      d.entities[id] = { id, levelId: A.levelId, kind: 'join', a, b, status: 'preliminary-engineering' };
    },
  };
}

/**
 * Another partial removal in a shared wall that already has one (directive 2026-12-18 §2:
 * multiple openings, retained intermediate sections). The new removal takes the largest free
 * span of the wall between the existing removals, clear of both containers' corner posts, at
 * most `widthMm` wide, with the sill and head of `like` (the removal it is added beside). Refused
 * when the whole wall is removed or no span is free. Returns through `out.id` the new join's id.
 */
export function addWallRemoval(like: string, widthMm = 914, out: { id?: string } = {}): Mutation {
  return {
    label: 'Add a wall removal',
    recipe: (d) => {
      const j = get(d, like);
      if (j.kind !== 'join') throw new CommandError('select a wall removal');
      if (!j.removal) throw new CommandError('the whole shared wall is removed: make it an opening first');
      const A = get(d, j.a);
      const B = get(d, j.b);
      if (A.kind !== 'container' || B.kind !== 'container') throw new CommandError('the wall removal has lost a container');
      if (!(widthMm > 0)) throw new CommandError('width must be more than 0');
      const span = freeSpanForRemoval(d as Design, A, B);
      if (!span) throw new CommandError('no free part of the shared wall is left for another removal');
      const w = Math.min(widthMm, span.widthMm);
      const id = newId();
      d.entities[id] = {
        id,
        levelId: j.levelId,
        kind: 'join',
        a: j.a,
        b: j.b,
        status: 'preliminary-engineering',
        removal: { offsetMm: span.offsetMm + (span.widthMm - w) / 2, widthMm: w, sillMm: j.removal.sillMm, headMm: j.removal.headMm },
      };
      out.id = id;
    },
  };
}

export function separateContainers(joinIds: string[]): Mutation {
  return {
    label: 'Separate containers',
    recipe: (d) => {
      let n = 0;
      for (const id of joinIds)
        if (d.entities[id]?.kind === 'join') {
          delete d.entities[id];
          n++;
        }
      if (!n) throw new CommandError('nothing to separate');
    },
  };
}

/**
 * Stack: copy containers onto the level above at the same plan position (corner castings
 * aligned), creating the level if needed. Openings are not copied.
 */
export function stackContainers(d0: Design, ids: string[]): Mutation {
  const conts = ids.map((id) => d0.entities[id]).filter((e): e is ContainerEntity => e?.kind === 'container');
  const li = conts.length ? d0.levels.findIndex((l) => l.id === conts[0]!.levelId) : -1;
  const above = d0.levels[li + 1];
  const newLevel = above ? null : { id: newId(), name: `Level ${li + 2}` };
  const levelId = above?.id ?? newLevel!.id;
  const copies = conts.map((c) => ({ ...structuredClone(c), id: newId(), levelId, groupId: undefined, locked: undefined }) as ContainerEntity);
  for (const c of copies) {
    delete c.groupId;
    delete c.locked;
  }
  return {
    label: conts.length === 1 ? 'Stack container' : `Stack ${conts.length} containers`,
    select: copies.map((c) => c.id),
    recipe: (d) => {
      if (!conts.length) throw new CommandError('select containers to stack');
      if (conts.some((c) => c.levelId !== conts[0]!.levelId)) throw new CommandError('containers must be on the same level');
      if (newLevel) d.levels.push(newLevel);
      for (const c of copies) d.entities[c.id] = c;
    },
  };
}

export function moveToLevel(ids: string[], levelId: string): Mutation {
  return {
    label: 'Move to level',
    select: ids,
    recipe: (d) => {
      assertLevel(d, levelId);
      const all = dependents(d, withContents(d, ids));
      for (const id of all) {
        const e = d.entities[id];
        if (!e) continue;
        if (e.kind === 'join' && !(all.has(e.a) && all.has(e.b))) {
          delete d.entities[id];
          continue;
        }
        e.levelId = levelId;
      }
    },
  };
}

/* ------------------------------------------------------------------ levels */

export function addLevel(name?: string, index?: number): Mutation {
  const id = newId();
  return {
    label: 'Add level',
    recipe: (d) => {
      if (d.levels.length >= V4_LIMITS.maxLevels) throw new CommandError('too many levels');
      const at = index ?? d.levels.length;
      d.levels.splice(at, 0, { id, name: (name ?? '').trim().slice(0, V4_LIMITS.maxNameLength) || `Level ${d.levels.length + 1}` });
    },
  };
}
export const lastAddedLevelId = (d: Design) => d.levels[d.levels.length - 1]!.id;

export function renameLevel(levelId: string, name: string): Mutation {
  return {
    label: 'Rename level',
    recipe: (d) => {
      const l = d.levels.find((x) => x.id === levelId);
      if (!l) throw new CommandError('level does not exist');
      const n = name.trim().slice(0, V4_LIMITS.maxNameLength);
      if (!n) throw new CommandError('level name cannot be empty');
      l.name = n;
    },
  };
}

export function deleteLevel(levelId: string): Mutation {
  return {
    label: 'Delete level',
    select: [],
    recipe: (d) => {
      if (d.levels.length <= 1) throw new CommandError('a design needs at least one level');
      const i = d.levels.findIndex((l) => l.id === levelId);
      if (i < 0) throw new CommandError('level does not exist');
      d.levels.splice(i, 1);
      for (const id in d.entities) if (d.entities[id]!.levelId === levelId) delete d.entities[id];
      const gone = (d.walkthrough?.viewpoints ?? []).filter((v) => v.levelId === levelId).map((v) => v.id);
      for (const id of gone) dropViewpoint(d, id);
    },
  };
}

export function moveLevel(levelId: string, delta: -1 | 1): Mutation {
  return {
    label: delta > 0 ? 'Move level up' : 'Move level down',
    recipe: (d) => {
      const i = d.levels.findIndex((l) => l.id === levelId);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= d.levels.length) throw new CommandError('cannot move the level further');
      const [l] = d.levels.splice(i, 1);
      d.levels.splice(j, 0, l!);
    },
  };
}

/* ------------------------------------------------------------------ design-level */

/** `circuits`: the circuits, by device, that carry the name of the room and get its new one */
export function setSpaceTag(key: string, tag: SpaceTag | null, circuits?: (after: Design) => ReadonlyMap<string, string>): Mutation {
  return {
    label: 'Edit space',
    recipe: (d) => {
      if (key.length > 4096) throw new CommandError('invalid space');
      if (tag?.floor && (!isFinishId(tag.floor.id) || !(FINISHES[tag.floor.id].surfaces as readonly string[]).includes('floor'))) throw new CommandError('not a floor finish');
      if (tag?.floor?.color !== undefined && !/^#[0-9a-fA-F]{6}$/.test(tag.floor.color)) throw new CommandError('invalid colour');
      if (!tag || (tag.use === 'unassigned' && !tag.name && !tag.floor && !tag.locked && !tag.air)) delete d.spaces[key];
      else
        d.spaces[key] = {
          use: tag.use,
          ...(tag.sort && ROOM_SORTS[tag.sort].use === tag.use ? { sort: tag.sort } : {}),
          ...(tag.name?.trim() ? { name: tag.name.trim().slice(0, V4_LIMITS.maxNameLength) } : {}),
          ...(tag.floor ? { floor: { id: tag.floor.id, ...(tag.floor.color ? { color: tag.floor.color } : {}) } } : {}),
          ...(tag.locked ? { locked: true } : {}),
          ...(tag.air && isRoomAir(tag.air) ? { air: tag.air } : {}),
        };
      for (const [id, name] of circuits?.(current(d) as Design) ?? []) {
        const e = d.entities[id];
        if (e?.kind === 'device') e.circuit = name;
      }
    },
  };
}

/** Write down what the rooms are taken for, so that moving furniture no longer changes it. What a person said stays. */
export function keepRoomTypes(found: ReadonlyMap<string, Pick<SpaceTag, 'use' | 'sort'>>): Mutation {
  return {
    label: 'Keep room types',
    recipe: (d) => {
      for (const [key, t] of found) {
        const had = d.spaces[key];
        if (t.use === 'unassigned' || (had && had.use !== 'unassigned')) continue;
        setSpaceTag(key, { ...(had ? (current(had) as SpaceTag) : {}), ...t }).recipe(d);
      }
    },
  };
}

/** Keep a room as it is, with the furniture and walls in it (`ids`), or let it change again. */
export function lockRoom(key: string, tag: SpaceTag, ids: readonly string[], on: boolean): Mutation {
  return {
    label: on ? 'Lock room' : 'Unlock room',
    recipe: (d) => {
      setSpaceTag(key, { ...tag, locked: on }).recipe(d);
      for (const id of ids) {
        const e = d.entities[id];
        if (!e || e.kind === 'join') continue;
        if (on) e.locked = true;
        else delete e.locked;
      }
    },
  };
}

/** Electric or gas for one kind of appliance; null: undecided again. */
export function setEnergy(use: EnergyUse, energy: Energy | null): Mutation {
  return {
    label: `${ENERGY_USES[use]}: ${energy ? ENERGIES[energy].toLowerCase() : 'not chosen'}`,
    recipe: (d) => {
      // a kind of water heater that says otherwise is no longer chosen
      if (use === 'water' && d.waterHeater && waterHeaterDef(d.waterHeater)!.energy && waterHeaterDef(d.waterHeater)!.energy !== energy) delete d.waterHeater;
      if (energy) (d.energy ??= {})[use] = energy;
      else if (d.energy) {
        delete d.energy[use];
        if (!Object.keys(d.energy).length) delete d.energy;
      }
    },
  };
}

/** The kind of water heater, which settles electric or gas where the kind does; null: not chosen, and electric or gas stays. */
export function setWaterHeater(kind: WaterHeaterKind | null): Mutation {
  const def = waterHeaterDef(kind ?? undefined);
  return {
    label: `Water heater: ${def ? inText(def.label) : 'kind not chosen'}`,
    recipe: (d) => {
      if (!kind || !def) return void delete d.waterHeater;
      d.waterHeater = kind;
      if (def.energy) (d.energy ??= {}).water = def.energy;
    },
  };
}

/** Entered figures of the network, or of solar, battery and backup; `undefined` takes one away. What is out of range is refused. */
export function setNetwork(change: { [K in keyof NetworkPlan]?: NetworkPlan[K] | undefined }): Mutation {
  return { label: 'Network', recipe: (d) => systemsInto(d, 'network', change, (v) => { const r = parseNetwork(v); return { plan: r.network, bad: r.bad }; }) };
}
export function setPower(change: { [K in keyof PowerPlan]?: PowerPlan[K] | undefined }): Mutation {
  return { label: 'Solar, battery and backup', recipe: (d) => systemsInto(d, 'power', change, (v) => { const r = parsePower(v); return { plan: r.power, bad: r.bad }; }) };
}
function systemsInto<K extends 'network' | 'power'>(d: D, k: K, change: object, parse: (v: unknown) => { plan: Design[K] | undefined; bad: string[] }) {
  const next = Object.fromEntries(Object.entries({ ...d[k], ...change }).filter(([, v]) => v !== undefined));
  const { plan, bad } = parse(next);
  if (bad.length) throw new CommandError('a figure is out of its range');
  if (plan) d[k] = plan as never;
  else delete d[k];
}

/** How far ducts or beams hang down; null: not said. */
export function setOverhead(id: OverheadId, mm: number | null): Mutation {
  return {
    label: mm === null ? 'Height overhead: not entered' : 'Height overhead',
    recipe: (d) => {
      if (mm !== null) {
        if (!overheadOk(id, mm)) throw new CommandError(`from ${OVERHEAD[id].min} to ${OVERHEAD[id].max} mm`);
        (d.overhead ??= {})[id] = mm;
      } else if (d.overhead) {
        delete d.overhead[id];
        if (!Object.keys(d.overhead).length) delete d.overhead;
      }
    },
  };
}

/** A climate, window, leak or price figure for comparing heating; null: not entered. */
export function setEnergyFigure(id: EnergyFigure, value: number | null): Mutation {
  const f = ENERGY_FIGURES[id];
  return {
    label: `${f.label}: ${value === null ? 'not entered' : `${value} ${f.unit}`}`,
    recipe: (d) => {
      if (value !== null) {
        if (!energyFigureOk(id, value)) throw new CommandError(`from ${f.min} to ${f.max}`);
        (d.energyFigures ??= {})[id] = value;
      } else if (d.energyFigures) {
        delete d.energyFigures[id];
        if (!Object.keys(d.energyFigures).length) delete d.energyFigures;
      }
    },
  };
}

/** What the owner asks for of one thing; null: nothing is asked. */
export function setNeed(key: NeedKey, need: Need | null): Mutation {
  return {
    label: need ? `Asked for: ${NEEDS[key].toLowerCase()}` : `No longer asked for: ${NEEDS[key].toLowerCase()}`,
    recipe: (d) => {
      if (need) {
        if (!Number.isInteger(need.want) || need.want < 1 || need.want > MAX_NEED) throw new CommandError(`from 1 to ${MAX_NEED}`);
        (d.intent ??= { needs: {} }).needs[key] = { want: isNumberNeed(key) ? need.want : 1, must: need.must };
      } else if (d.intent) {
        delete d.intent.needs[key];
        if (!Object.keys(d.intent.needs).length && !d.intent.wizard) delete d.intent;
      }
    },
  };
}

/** How easy the home has to be to get about in; null: like any other home. */
export function setAccess(access: AccessGoal | null): Mutation {
  return {
    label: access ? `Getting about: ${ACCESS_LEVELS[access.level].toLowerCase()}` : 'Getting about: not looked at',
    recipe: (d) => {
      if (!access) {
        delete d.access;
        return;
      }
      const r = parseAccess(access);
      if (!r.access || r.bad.length) throw new CommandError('enter lengths from 0 to 5000 mm');
      d.access = r.access;
    },
  };
}

/** How large the people are who live here; null: not said. The drawing does not change. */
export function setBody(body: Body | null): Mutation {
  return {
    label: body ? 'Size of the people' : 'Size of the people: not looked at',
    recipe: (d) => {
      const r = body && Object.keys(body).length ? parseBody(body) : { body: null, bad: [] };
      if (r.bad.length) throw new CommandError('a height is 3 ft 3 in to 8 ft 2 in, shoulders are 1 ft to 2 ft 11 in');
      if (r.body) d.body = r.body;
      else delete d.body;
    },
  };
}

/** Limits for cutting boards; null: the values of the program. The drawing does not change. */
export function setBoardCutting(own: BoardCutting | null): Mutation {
  return {
    label: own ? 'How boards are cut' : 'How boards are cut: values of the program',
    recipe: (d) => {
      const r = own && Object.keys(own).length ? parseBoardCutting(own) : { cutting: null, bad: [] };
      if (r.bad.length) throw new CommandError('enter 2 in to 23 5/8 in for the narrowest piece, 4 in to 4 ft for the shortest offcut, and a whole number up to 9,999 for sheets at hand');
      if (r.cutting) d.boardCutting = r.cutting;
      else delete d.boardCutting;
    },
  };
}

/** What a trade worked out for this design: ticked for the design as it is now, or taken out with null. */
export function setTradeRecord(id: TradeRecordId, r: { documented: boolean; reference?: string } | null): Mutation {
  return {
    label: TRADE_RECORDS[id]?.label ?? id,
    recipe: (d) => {
      if (!TRADE_RECORDS[id]) throw new CommandError('unknown record');
      const was = d.tradeRecords?.[id];
      const reference = r?.reference?.trim().slice(0, TRADE_REFERENCE_LENGTH) || undefined;
      const next = { ...d.tradeRecords };
      if (!r || (!r.documented && !reference)) delete next[id];
      else next[id] = { documented: r.documented, ...(reference ? { reference } : {}), ...(!r.documented ? {} : { fingerprint: was?.documented && was.fingerprint && was.reference !== reference ? was.fingerprint : tradeBasis(d as Design, id) }) };
      if (Object.keys(next).length) d.tradeRecords = next;
      else delete d.tradeRecords;
    },
  };
}

/** Where the steel has to stay whole, with who says so; null takes the limits out. The drawing does not change. */
export function setSteelLimits(next: SteelLimits | null): Mutation {
  return {
    label: 'Limits for the steel',
    recipe: (d) => {
      if (!next) { delete d.steelLimits; return; }
      const { limits, bad } = parseSteelLimits(next);
      if (!limits) throw new CommandError('say who set the limits, and in which document');
      if (bad.length) throw new CommandError('a length cannot be used');
      d.steelLimits = limits;
    },
  };
}

/** Rooms wanted near, joined or apart; an empty list takes them all out. The drawing does not change. */
export function setRoomRelations(list: readonly RoomRelation[]): Mutation {
  return {
    label: 'Rooms beside each other',
    recipe: (d) => {
      const wrong = list.map(relationProblem).find((x) => x);
      if (wrong) throw new CommandError(wrong);
      const { relations, bad } = parseRoomRelations(list);
      if (bad.length) throw new CommandError('these two rooms are in the list already, or the list is full');
      if (relations) d.roomRelations = relations;
      else delete d.roomRelations;
    },
  };
}

/** What one kind of container was offered for; null takes the kind out, and the estimate back to the averages if it was the chosen one. */
export function setSupplyOffer(kind: SupplyKind, offer: SupplyOffer | null): Mutation {
  return {
    label: 'Cost of a kind of container',
    recipe: (d) => {
      const offers = { ...d.containerSupply?.offers };
      if (offer) offers[kind] = offer;
      else delete offers[kind];
      const was = d.containerSupply?.chosen;
      const { supply, bad } = parseContainerSupply({ offers });
      if (bad.length) throw new CommandError('a figure cannot be used: whole cents, not below zero');
      if (!supply) { delete d.containerSupply; return; }
      if (was && supply.offers[was]) supply.chosen = was;
      d.containerSupply = supply;
    },
  };
}
/** The kind the estimate counts with; null: the averages of the program. */
export function chooseSupply(kind: SupplyKind | null): Mutation {
  return {
    label: 'Kind of container in the estimate',
    recipe: (d) => {
      const s = d.containerSupply;
      if (!kind) { if (s) delete s.chosen; return; }
      if (!s?.offers[kind]) throw new CommandError('nothing is entered for this kind');
      s.chosen = kind;
    },
  };
}

/** What may go into the container steel in this project; null: the rule of the program. Changes no layer and no fastener. */
export function setAttachmentPolicy(p: AttachmentPolicy | null): Mutation {
  return {
    label: 'Policy for fixing to the containers',
    recipe: (d) => {
      if (!p) { delete d.attachmentPolicy; return; }
      const { policy, bad } = parseAttachmentPolicy(p);
      if (!policy || bad.length) throw new CommandError('unknown policy');
      d.attachmentPolicy = policy;
    },
  };
}

/** Free floor wanted to use things; null: the values of the program. The drawing does not change. */
export function setUseDistances(own: UseDistances | null): Mutation {
  return {
    label: own ? 'Room to use things' : 'Room to use things: values of the program',
    recipe: (d) => {
      const r = own && Object.keys(own).length ? parseUseDistances(own) : { distances: null, bad: [] };
      if (r.bad.length) throw new CommandError('enter lengths from 6 in to 8 ft 2 in, and for the way through the kitchen from 9 ft 11 in to 49 ft');
      if (r.distances) d.useDistances = r.distances;
      else delete d.useDistances;
    },
  };
}

/** Who lives here and how generous the rooms are to be; null: not said. The drawing does not change. */
export function setSpaceBrief(brief: SpaceBrief | null): Mutation {
  return {
    label: brief ? 'Space wishes' : 'Space wishes cleared',
    recipe: (d) => {
      const r = brief ? parseSpaceBrief(brief) : { brief: null, bad: [] };
      if (r.bad.length) throw new CommandError('these space wishes cannot be read: check the numbers');
      if (r.brief) d.space = r.brief;
      else delete d.space;
    },
  };
}

/** Say what was decided about one finding of the check: added to what was decided before; null takes the whole note away. */
export function setIssue(id: string, about: { rule: string; text: string }, e: { state: IssueState; note?: string; who?: string } | null, at: Date = new Date()): Mutation {
  return {
    label: e ? `${ISSUE_STATES[e.state].label}: ${id}` : `Note on ${id} removed`,
    recipe: (d) => {
      if (!ISSUE_KEY.test(id)) throw new CommandError('that is not a finding');
      const all = { ...(d.issues ?? {}) };
      if (!e) delete all[id];
      else {
        const [note, who] = [e.note?.trim().slice(0, ISSUE_LIMITS.note), e.who?.trim().slice(0, ISSUE_LIMITS.who)];
        const no = issueWants({ state: e.state, ...(note ? { note } : {}), ...(who ? { who } : {}) });
        if (no) throw new CommandError(no);
        if (!all[id] && Object.keys(all).length >= ISSUE_LIMITS.marks) throw new CommandError('there are too many notes on findings');
        all[id] = { rule: about.rule, text: about.text.slice(0, ISSUE_LIMITS.text), log: [...(all[id]?.log ?? []), { state: e.state, at: at.toISOString(), ...(note ? { note } : {}), ...(who ? { who } : {}) }].slice(-ISSUE_LIMITS.log) };
      }
      if (Object.keys(all).length) d.issues = all;
      else delete d.issues;
    },
  };
}

/** Choose how the estimate is made; a value of undefined takes the choice back. */
export function setCosting(change: { [K in keyof Costing]?: Costing[K] | undefined }, label = 'Change how the estimate is made'): Mutation {
  return {
    label,
    recipe: (d) => {
      const next = { ...d.costing, ...change } as Record<string, unknown>;
      for (const [k, v] of Object.entries(next)) if (v === undefined || (v && typeof v === 'object' && !Object.keys(v).length)) delete next[k];
      const r = costingSchema.safeParse(next);
      if (!r.success) throw new CommandError('this cannot be read: enter amounts of zero or more');
      if (Object.keys(r.data).length) d.costing = r.data as Costing;
      else delete d.costing;
    },
  };
}

/** Take over what a proposal to save money changed: parts of the drawing, finishes, the roof, the containers and how the estimate is made. */
export function takeSavings(next: Design, label = 'Save money'): Mutation {
  return {
    label,
    recipe: (d) => {
      const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
      const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
      for (const part of ['entities', 'spaces'] as const) {
        const [to, from] = [d[part] as Record<string, unknown>, next[part] as Record<string, unknown>];
        for (const id of Object.keys(to)) if (!Object.hasOwn(from, id)) delete to[id];
        for (const [id, x] of Object.entries(from)) if (!same(to[id], x)) to[id] = copy(x);
      }
      for (const key of ['roofing', 'insulation', 'containerSupply', 'costing', 'energyFigures'] as const) {
        if (next[key] === undefined) delete d[key];
        else if (!same(d[key], next[key])) (d as Record<string, unknown>)[key] = copy(next[key]);
      }
    },
  };
}

/** Put one kind of advice aside for this project, or hear it again; null: hear all of it again. */
export function setAdviceQuiet(rule: string | null, quiet: boolean): Mutation {
  return {
    label: quiet ? 'Advice put aside' : 'Advice shown again',
    recipe: (d) => {
      if (rule !== null && !/^livable\.[a-z-]{1,40}$/.test(rule)) throw new CommandError('only advice can be put aside');
      const rest = rule === null ? [] : (d.quietAdvice ?? []).filter((r) => r !== rule);
      if (rule !== null && quiet) rest.push(rule);
      if (rest.length) d.quietAdvice = rest;
      else delete d.quietAdvice;
    },
  };
}

/** Say that rooms reached only by going outdoors are meant so, or take that back. */
export function setOutdoorRoutes(meant: boolean): Mutation {
  return {
    label: meant ? 'Rooms reached outdoors are intended' : 'Rooms should connect indoors',
    recipe: (d) => {
      if (meant) d.outdoorRoutes = true;
      else delete d.outdoorRoutes;
    },
  };
}

export function setAllowanceRate(key: string, rateCents: number, at = new Date()): Mutation {
  return {
    label: 'Edit allowance',
    recipe: (d) => {
      const a = d.allowances[key] ?? (key.startsWith('plan.') ? (d.allowances[key] = { label: key, unit: 'ea', rateCents: 0, source: 'user' }) : undefined);
      if (!a) throw new CommandError('unknown allowance');
      if (!Number.isInteger(rateCents) || rateCents < 0 || rateCents > 1e11) throw new CommandError('enter an amount of zero or more');
      a.rateCents = rateCents;
      a.source = 'user';
      a.updatedAt = at.toISOString();
    },
  };
}

/** Forget a rate or sum the owner entered for the build plans: the published average, or nothing, is back. */
export function clearAllowance(key: string): Mutation {
  return {
    label: 'Clear amount',
    recipe: (d) => {
      if (!key.startsWith('plan.')) throw new CommandError('only amounts of the build plans can be cleared');
      delete d.allowances[key];
    },
  };
}
export function resetAllowances(): Mutation {
  return {
    label: 'Reset allowances',
    recipe: (d) => {
      d.allowances = defaultAllowances();
    },
  };
}

export function renameDesign(name: string): Mutation {
  return {
    label: 'Rename design',
    recipe: (d) => {
      const n = name.trim().slice(0, V4_LIMITS.maxNameLength);
      if (!n) throw new CommandError('name cannot be empty');
      d.name = n;
    },
  };
}

export function setUnits(units: 'imperial' | 'metric'): Mutation {
  return { label: 'Change units', recipe: (d) => void (d.units = units) };
}

/* ------------------------------------------------------------------ product selection (C2) */

const PRODUCT_KINDS = new Set<Entity['kind']>(['opening']);

function checkRef(p: ProductRef) {
  for (const dims of [p.roughOpening, p.unitSize])
    if (dims && !(dims.widthMm > 0 && dims.heightMm > 0 && dims.widthMm <= V4_LIMITS.maxSizeMm && dims.heightMm <= V4_LIMITS.maxSizeMm))
      throw new CommandError('product dimensions are out of range');
  if (!p.productId || !p.name || !p.source) throw new CommandError('product record is incomplete');
}

const selectionFor = (d: D | Design, entityId: string) => Object.values(d.selections ?? {}).find((s) => s.entityId === entityId && s.slot === 'main');

/**
 * Choose a catalog product for an item. Never changes the geometry: a size mismatch is reported
 * by the fit check, and the user decides. Refuses if a product is already selected — replacing
 * is a separate, explicit command (S3).
 */
export function selectProduct(entityId: string, product: ProductRef, opts: { offerId?: string; at?: Date; id?: string } = {}): Mutation {
  return {
    label: 'Select product',
    recipe: (d) => {
      const e = get(d, entityId);
      if (!PRODUCT_KINDS.has(e.kind)) throw new CommandError('products can be selected for doors and windows only (for now)');
      checkRef(product);
      if (selectionFor(d, entityId)) throw new CommandError('a product is already selected: use Replace product');
      const sel: ProductSelection = { id: opts.id ?? newId(), entityId, slot: 'main', product: { ...product }, selectedAt: (opts.at ?? new Date()).toISOString(), ...(opts.offerId ? { offerId: opts.offerId } : {}) };
      (d.selections ??= {})[sel.id] = sel;
    },
  };
}

/** Replace the selected product after the user approved an alternative. Records what it replaced. */
export function replaceProduct(selectionId: string, product: ProductRef, opts: { offerId?: string; at?: Date } = {}): Mutation {
  return {
    label: 'Replace product',
    recipe: (d) => {
      const sel = d.selections?.[selectionId];
      if (!sel) throw new CommandError('selection does not exist');
      checkRef(product);
      if (sel.product.productId === product.productId) throw new CommandError('that product is already selected');
      sel.substitutionOf = sel.product.productId;
      sel.product = { ...product };
      sel.selectedAt = (opts.at ?? new Date()).toISOString();
      if (opts.offerId) sel.offerId = opts.offerId;
      else delete sel.offerId;
    },
  };
}

/** Clear sizes and glass of a window or door from its data sheet; null takes them away. */
export function setOpeningClear(entityId: string, c: Omit<OpeningClear, 'unit'> | null): Mutation {
  return {
    label: 'Sizes from the data sheet',
    recipe: (d) => {
      const e = get(d, entityId);
      if (e.kind !== 'opening' || e.type === 'cutout') throw new CommandError('only windows and doors have a data sheet');
      if (!c) return void delete e.clear;
      const wrong = clearProblem(e, c);
      if (wrong) throw new CommandError(wrong);
      const papers = Object.fromEntries(Object.entries(c.papers ?? {}).flatMap(([k, v]) => (v?.trim() ? [[k, v.trim().slice(0, 200)]] : [])));
      e.clear = { ...c, papers, source: c.source.trim().slice(0, 300), unit: { type: e.type, widthMm: e.widthMm, heightMm: e.heightMm } };
      if (!Object.keys(papers).length) delete e.clear.papers;
    },
  };
}

/** The size a piece of furniture or equipment is delivered in; null: the size of the library counts again. */
export function setPackedSize(entityId: string, size: Omit<PackedSize, 'type'> | null): Mutation {
  return {
    label: 'Size as delivered',
    recipe: (d) => {
      const e = get(d, entityId);
      if (e.kind !== 'furniture') throw new CommandError('only furniture and equipment are delivered this way');
      if (!size) return void delete e.packed;
      const { widthMm, depthMm, heightMm } = size;
      if (![widthMm, depthMm, heightMm].every((n) => n >= PACKED_LIMITS[0] && n <= PACKED_LIMITS[1])) throw new CommandError(`each side must be between ${PACKED_LIMITS[0]} and ${PACKED_LIMITS[1]} mm`);
      e.packed = { widthMm, depthMm, heightMm, type: e.type };
    },
  };
}

export function clearProductSelection(selectionId: string): Mutation {
  return {
    label: 'Remove product',
    recipe: (d) => {
      if (!d.selections?.[selectionId]) throw new CommandError('selection does not exist');
      delete d.selections[selectionId];
      if (!Object.keys(d.selections).length) delete d.selections;
    },
  };
}

/* ------------------------------------------------------------------ approved materials */

export type MaterialChoice = Omit<MaterialApproval, 'itemKey' | 'approvedAt' | 'substitutionOf'>;

/**
 * Approve a catalog product for a takeoff item. Replacing an approved product is itself an
 * explicit approval and records the product it replaced; nothing is ever swapped automatically.
 */
/** Several products approved as one step; those already approved are left as they are. */
export function approveMaterials(list: readonly { itemKey: string; choice: MaterialChoice }[], opts: { at?: Date } = {}): Mutation {
  return {
    label: 'Approve products for materials',
    recipe: (d) => {
      const news = list.filter(({ itemKey: k, choice: c }) => d.materials?.[k]?.offerId !== c.offerId || d.materials?.[k]?.productId !== c.productId);
      if (!news.length) throw new CommandError('those products are already approved');
      for (const x of news) approveMaterial(x.itemKey, x.choice, opts).recipe(d);
    },
  };
}

export function approveMaterial(itemKey: string, choice: MaterialChoice, opts: { at?: Date } = {}): Mutation {
  return {
    label: 'Approve product for material',
    recipe: (d) => {
      if (!MATERIAL_ITEM_KEY.test(itemKey)) throw new CommandError('not a takeoff item key');
      if (!choice.productId || !choice.offerId || !choice.productName) throw new CommandError('product record is incomplete');
      const prev = d.materials?.[itemKey];
      if (prev && prev.productId === choice.productId && prev.offerId === choice.offerId) throw new CommandError('that product is already approved');
      const a: MaterialApproval = { ...choice, itemKey, approvedAt: (opts.at ?? new Date()).toISOString() };
      if (prev && prev.productId !== choice.productId) a.substitutionOf = prev.productId;
      else if (prev?.substitutionOf) a.substitutionOf = prev.substitutionOf; // same product, other supplier
      (d.materials ??= {})[itemKey] = a;
    },
  };
}

export function clearMaterial(itemKey: string): Mutation {
  return {
    label: 'Remove approved product',
    recipe: (d) => {
      if (!d.materials?.[itemKey]) throw new CommandError('no product is approved for this item');
      delete d.materials[itemKey];
      if (!Object.keys(d.materials).length) delete d.materials;
    },
  };
}

/**
 * Add or change a contractor's price (one undo step). Without an id a new line is made. The line
 * is checked against the file schema, so what is saved always opens again.
 */
export function setContractorPrice(p: Omit<ContractorPrice, 'id'> & { id?: string }): Mutation {
  return {
    label: p.id ? 'Change contractor price' : 'Add contractor price',
    recipe: (d) => {
      const id = p.id ?? newId();
      if (!p.id && Object.keys(d.contractors ?? {}).length >= CONTRACTOR_LIMITS.maxLines) throw new CommandError(`at most ${CONTRACTOR_LIMITS.maxLines} contractor lines`);
      if (p.id && !d.contractors?.[p.id]) throw new CommandError('no such contractor line');
      const line: ContractorPrice = { ...p, id };
      for (const k of ['contractor', 'scope', 'notes', 'date', 'expires'] as const) if (line[k] !== undefined && !String(line[k]).trim()) delete line[k];
      if (line.amountCents === undefined || line.amountCents === null) delete line.amountCents;
      const r = contractorPriceSchema.safeParse(line);
      if (!r.success) throw new CommandError(`contractor price: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
      if (line.expires && line.date && line.expires < line.date) throw new CommandError('the quote expires before its date');
      (d.contractors ??= {})[id] = r.data as ContractorPrice;
    },
  };
}

export function removeContractorPrice(id: string): Mutation {
  return {
    label: 'Remove contractor price',
    recipe: (d) => {
      if (!d.contractors?.[id]) throw new CommandError('no such contractor line');
      delete d.contractors[id];
      if (!Object.keys(d.contractors).length) delete d.contractors;
    },
  };
}

const RATE_TEXT = ['label', 'source', 'location', 'notes', 'date', 'coveredBy', 'replaces'] as const;
function checkedRate(line: RateLine): RateLine {
  for (const k of RATE_TEXT) if (line[k] !== undefined && !String(line[k]).trim()) delete line[k];
  for (const k of Object.keys(line) as (keyof RateLine)[]) if (line[k] === undefined || line[k] === null) delete line[k];
  if (line.items && !line.items.length) delete line.items;
  const r = rateLineSchema.safeParse(line);
  if (!r.success) throw new CommandError(`rate: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
  const problem = rateLineProblem(r.data as RateLine);
  if (problem) throw new CommandError(problem);
  return r.data as RateLine;
}

/**
 * Add or change a line of the labour and equipment rate library (one undo step). Without an id
 * a new line is made. Checked against the file schema and the rate rules (rates.ts).
 */
export function setRateLine(p: Omit<RateLine, 'id'> & { id?: string }): Mutation {
  return {
    label: p.id ? 'Change rate' : 'Add rate',
    recipe: (d) => {
      const id = p.id ?? newId();
      if (!p.id && Object.keys(d.rates ?? {}).length >= RATE_LIMITS.maxLines) throw new CommandError(`at most ${RATE_LIMITS.maxLines} rate lines`);
      if (p.id && !d.rates?.[p.id]) throw new CommandError('no such rate line');
      const line = checkedRate({ ...p, id } as RateLine);
      if (line.replaces && !d.rates?.[line.replaces]) throw new CommandError('the line it replaces does not exist');
      if (line.coveredBy && !d.contractors?.[line.coveredBy]) throw new CommandError('no such contractor line');
      (d.rates ??= {})[id] = line;
    },
  };
}

export function removeRateLine(id: string): Mutation {
  return {
    label: 'Remove rate',
    recipe: (d) => {
      if (!d.rates?.[id]) throw new CommandError('no such rate line');
      delete d.rates[id];
      for (const r of Object.values(d.rates)) if (r.replaces === id) delete r.replaces;
      if (!Object.keys(d.rates).length) delete d.rates;
    },
  };
}

/**
 * Import rate lines (from the rate-entry CSV): a line with an existing id replaces it, others are
 * added. One undo step; nothing changes if any line is invalid.
 */
export function importRateLines(lines: readonly RateLine[]): Mutation {
  return {
    label: `Import ${lines.length} rate${lines.length === 1 ? '' : 's'}`,
    recipe: (d) => {
      if (!lines.length) throw new CommandError('no rate lines to import');
      const next = { ...(d.rates ?? {}) } as Record<string, RateLine>;
      for (const l of lines) next[l.id] = checkedRate({ ...l, items: l.items ? [...l.items] : undefined } as RateLine);
      if (Object.keys(next).length > RATE_LIMITS.maxLines) throw new CommandError(`at most ${RATE_LIMITS.maxLines} rate lines`);
      for (const l of Object.values(next)) {
        if (l.replaces && !next[l.replaces]) delete l.replaces;
        if (l.coveredBy && !d.contractors?.[l.coveredBy]) delete l.coveredBy;
      }
      d.rates = next;
    },
  };
}

/** Set (or with null, remove) what the product for a takeoff item must meet. */
export function setMaterialRequirement(itemKey: string, req: MaterialRequirement | null): Mutation {
  return {
    label: req ? 'Set product requirements' : 'Remove product requirements',
    recipe: (d) => {
      if (!MATERIAL_ITEM_KEY.test(itemKey)) throw new CommandError('not a takeoff item key');
      if (!req) {
        if (!d.materialRequirements?.[itemKey]) throw new CommandError('no requirements are set for this item');
        delete d.materialRequirements[itemKey];
        if (!Object.keys(d.materialRequirements).length) delete d.materialRequirements;
        return;
      }
      if (!req.ranges.length && !req.equals.length && !req.certifications.length) throw new CommandError('add at least one requirement');
      for (const r of req.ranges) {
        if (r.min === undefined && r.max === undefined) throw new CommandError(`${r.key}: give a minimum, a maximum or both`);
        if (r.min !== undefined && r.max !== undefined && r.min > r.max) throw new CommandError(`${r.key}: the minimum is above the maximum`);
        if ([r.min, r.max].some((x) => x !== undefined && !Number.isFinite(x))) throw new CommandError(`${r.key}: not a number`);
      }
      (d.materialRequirements ??= {})[itemKey] = structuredClone(req);
    },
  };
}

/** Freeze the estimate (replaces an earlier frozen one; undo brings it back). */
export function setFrozenEstimate(est: FrozenEstimateRecord): Mutation {
  return {
    label: 'Freeze estimate',
    recipe: (d) => {
      if (!est.frozenAt || !est.lines) throw new CommandError('estimate is incomplete');
      d.frozenEstimate = structuredClone(est);
    },
  };
}

export function clearFrozenEstimate(): Mutation {
  return {
    label: 'Remove frozen estimate',
    recipe: (d) => {
      if (!d.frozenEstimate) throw new CommandError('no estimate is frozen');
      delete d.frozenEstimate;
    },
  };
}

/* ------------------------------------------------------------------ walkthrough viewpoints and tours (§8) */

function walkthroughOf(d: D) {
  return (d.walkthrough ??= { viewpoints: [], tours: [] });
}
function tidyWalkthrough(d: D) {
  const w = d.walkthrough;
  if (w && !w.viewpoints.length && !w.tours.length) delete d.walkthrough;
}
function cleanName(n: string, what: string) {
  const t = n.trim().slice(0, WALKTHROUGH_LIMITS.maxNameLength);
  if (!t) throw new CommandError(`${what} name cannot be empty`);
  return t;
}
/** Remove a viewpoint, every tour stop that names it, and tours left without stops. */
function dropViewpoint(d: D, id: string) {
  const w = d.walkthrough;
  if (!w) return;
  w.viewpoints = w.viewpoints.filter((v) => v.id !== id);
  for (const t of w.tours) t.stops = t.stops.filter((s) => s.viewpointId !== id);
  w.tours = w.tours.filter((t) => t.stops.length);
  tidyWalkthrough(d);
}

/** Save a viewpoint: a new one is appended, an existing id is replaced in place. */
export function saveViewpoint(v: Viewpoint): Mutation {
  return {
    label: 'Save viewpoint',
    recipe: (d) => {
      if (!ID_PATTERN.test(v.id)) throw new CommandError('invalid viewpoint id');
      assertLevel(d, v.levelId);
      assertCoord(v.x, v.y);
      if (!Number.isFinite(v.yawDeg) || !Number.isFinite(v.pitchDeg)) throw new CommandError('view direction is not a number');
      const m = WALKTHROUGH_LIMITS.maxPitchDeg;
      const vp: Viewpoint = { id: v.id, name: cleanName(v.name, 'viewpoint'), levelId: v.levelId, x: v.x, y: v.y, yawDeg: normaliseYawDeg(v.yawDeg), pitchDeg: Math.max(-m, Math.min(m, v.pitchDeg)) };
      const w = walkthroughOf(d);
      const i = w.viewpoints.findIndex((x) => x.id === v.id);
      if (i >= 0) w.viewpoints[i] = vp;
      else {
        if (w.viewpoints.length >= WALKTHROUGH_LIMITS.maxViewpoints) throw new CommandError(`at most ${WALKTHROUGH_LIMITS.maxViewpoints} viewpoints`);
        w.viewpoints.push(vp);
      }
    },
  };
}

export function renameViewpoint(id: string, name: string): Mutation {
  return {
    label: 'Rename viewpoint',
    recipe: (d) => {
      const v = d.walkthrough?.viewpoints.find((x) => x.id === id);
      if (!v) throw new CommandError('viewpoint does not exist');
      v.name = cleanName(name, 'viewpoint');
    },
  };
}

/** Delete a viewpoint; its stops leave every tour (a tour with no stops left is deleted). */
export function deleteViewpoint(id: string): Mutation {
  return {
    label: 'Delete viewpoint',
    recipe: (d) => {
      if (!d.walkthrough?.viewpoints.some((x) => x.id === id)) throw new CommandError('viewpoint does not exist');
      dropViewpoint(d, id);
    },
  };
}

/** Save a tour (new or replaced by id). Every stop must name a saved viewpoint. */
export function saveTour(t: Tour): Mutation {
  return {
    label: 'Save tour',
    recipe: (d) => {
      if (!ID_PATTERN.test(t.id)) throw new CommandError('invalid tour id');
      const L = WALKTHROUGH_LIMITS;
      if (!t.stops.length) throw new CommandError('a tour needs at least one stop');
      if (t.stops.length > L.maxStops) throw new CommandError(`at most ${L.maxStops} stops`);
      const w = walkthroughOf(d);
      const ids = new Set(w.viewpoints.map((v) => v.id));
      for (const s of t.stops) {
        if (!ids.has(s.viewpointId)) throw new CommandError('a stop names a viewpoint that does not exist');
        if (!Number.isFinite(s.dwellS) || s.dwellS < 0 || s.dwellS > L.maxDwellS) throw new CommandError(`wait times are 0 to ${L.maxDwellS} seconds`);
      }
      const tour: Tour = { id: t.id, name: cleanName(t.name, 'tour'), stops: t.stops.map((s) => ({ viewpointId: s.viewpointId, dwellS: s.dwellS })) };
      const i = w.tours.findIndex((x) => x.id === t.id);
      if (i >= 0) w.tours[i] = tour;
      else {
        if (w.tours.length >= L.maxTours) throw new CommandError(`at most ${L.maxTours} tours`);
        w.tours.push(tour);
      }
    },
  };
}

export function deleteTour(id: string): Mutation {
  return {
    label: 'Delete tour',
    recipe: (d) => {
      const w = d.walkthrough;
      if (!w?.tours.some((x) => x.id === id)) throw new CommandError('tour does not exist');
      w.tours = w.tours.filter((x) => x.id !== id);
      tidyWalkthrough(d);
    },
  };
}

/* ------------------------------------------------------------------ takeoff settings (T1) */

const TAKEOFF_ID = /^[a-z0-9][a-z0-9.-]{0,80}$/;
function takeoffOf(d: Draft<Design>) {
  return (d.takeoff ??= {});
}
function tidyTakeoff(d: Draft<Design>) {
  const t = d.takeoff;
  if (!t) return;
  for (const k of ['overrides', 'slots', 'entities', 'custom'] as const) if (t[k] && !Object.keys(t[k]!).length) delete t[k];
  if (t.entities) for (const [id, m] of Object.entries(t.entities)) if (!Object.keys(m).length) delete t.entities[id];
  if (!Object.keys(t).length) delete d.takeoff;
}

/** Override one assembly parameter for this project; `null` resets it to the default. */
export function setTakeoffParam(assemblyId: string, param: string, value: number | null): Mutation {
  return {
    label: value === null ? 'Reset takeoff setting' : 'Edit takeoff setting',
    recipe: (d) => {
      if (!TAKEOFF_ID.test(assemblyId) || !/^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(param)) throw new CommandError('unknown setting');
      if (value === null) {
        if (d.takeoff?.overrides?.[assemblyId]) {
          delete d.takeoff.overrides[assemblyId]![param];
          if (!Object.keys(d.takeoff.overrides[assemblyId]!).length) delete d.takeoff.overrides[assemblyId];
        }
      } else {
        if (!Number.isFinite(value) || value < 0 || value > 1e9) throw new CommandError('enter a number of zero or more');
        const o = (takeoffOf(d).overrides ??= {});
        (o[assemblyId] ??= {})[param] = value;
      }
      tidyTakeoff(d);
    },
  };
}

/** Reset every override of one assembly (or of all assemblies when no id is given). */
export function resetTakeoffParams(assemblyId?: string): Mutation {
  return {
    label: 'Reset takeoff settings',
    recipe: (d) => {
      if (!d.takeoff?.overrides) return;
      if (assemblyId) delete d.takeoff.overrides[assemblyId];
      else delete d.takeoff.overrides;
      tidyTakeoff(d);
    },
  };
}

/** Choose the assembly for a slot, project-wide or for one item (`entityId`); `null` returns to the default. */
export function setTakeoffAssembly(slot: string, assemblyId: string | null, entityId?: string): Mutation {
  return {
    label: 'Choose construction assembly',
    recipe: (d) => {
      if (!TAKEOFF_ID.test(slot) || (assemblyId !== null && !TAKEOFF_ID.test(assemblyId))) throw new CommandError('unknown assembly');
      if (entityId !== undefined && !d.entities[entityId]) throw new CommandError('item does not exist');
      if (entityId === undefined) {
        if (assemblyId === null) delete d.takeoff?.slots?.[slot];
        else (takeoffOf(d).slots ??= {})[slot] = assemblyId;
      } else if (assemblyId === null) delete d.takeoff?.entities?.[entityId]?.[slot];
      else ((takeoffOf(d).entities ??= {})[entityId] ??= {})[slot] = assemblyId;
      tidyTakeoff(d);
    },
  };
}

/** Add or replace a custom assembly in this design (its version goes up on every change). */
export function putCustomAssembly(a: Assembly): Mutation {
  return {
    label: 'Save custom assembly',
    recipe: (d) => {
      const p = assemblySchema.safeParse(a);
      if (!p.success) throw new CommandError(`custom assembly: ${p.error.issues[0]?.message ?? 'invalid'}`);
      if (!a.id.startsWith('custom.')) throw new CommandError('a custom assembly id starts with “custom.”');
      const c = (takeoffOf(d).custom ??= {});
      const prev = c[a.id];
      c[a.id] = { ...structuredClone(a), version: prev ? Math.max(prev.version + 1, a.version) : a.version, custom: a.custom ?? { createdAt: new Date().toISOString() } };
    },
  };
}

/** Remove a custom assembly; slots and items that used it return to their defaults. */
export function deleteCustomAssembly(id: string): Mutation {
  return {
    label: 'Delete custom assembly',
    recipe: (d) => {
      const t = d.takeoff;
      if (!t?.custom?.[id]) throw new CommandError('custom assembly does not exist');
      delete t.custom[id];
      if (t.overrides) delete t.overrides[id];
      for (const [k, v] of Object.entries(t.slots ?? {})) if (v === id) delete t.slots![k];
      for (const m of Object.values(t.entities ?? {})) for (const [k, v] of Object.entries(m)) if (v === id) delete m[k];
      tidyTakeoff(d);
    },
  };
}

/* ------------------------------------------------------------------ insulation design (milestone 5) */

/** Validate a whole insulation design (file schema and the rules the schema cannot state). */
function checkedInsulation(ins: InsulationDesign): InsulationDesign {
  const r = insulationDesignSchema.safeParse(ins);
  if (!r.success) throw new CommandError(`insulation: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
  const problem = insulationProblem(r.data as InsulationDesign);
  if (problem) throw new CommandError(problem);
  return r.data as InsulationDesign;
}

/** one undo step over a copy of the insulation design; the result is checked before it is kept */
function insulationEdit(label: string, fn: (ins: InsulationDesign, d: D) => void): Mutation {
  return {
    label,
    recipe: (d) => {
      if (!d.insulation) throw new CommandError('no insulation design: start one from preset A or B');
      const ins = JSON.parse(JSON.stringify(d.insulation)) as InsulationDesign;
      fn(ins, d);
      d.insulation = checkedInsulation(ins) as D['insulation'];
    },
  };
}

/** Start the insulation design from preset A or B (replaces any design there is). */
export function startInsulation(main: 'A' | 'B'): Mutation {
  return {
    label: `Insulation: start from preset ${main}`,
    recipe: (d) => {
      const keep = d.insulation ? { climate: d.insulation.climate, unconditioned: d.insulation.unconditioned, corrugationFillIn: d.insulation.corrugationFillIn, boxDepthMm: d.insulation.boxDepthMm, boxCuIn: d.insulation.boxCuIn, cableBendMm: d.insulation.cableBendMm, raceways: d.insulation.raceways } : {};
      const next = presetDesign(main);
      for (const [k, v] of Object.entries(keep)) if (v !== undefined) (next as unknown as Record<string, unknown>)[k] = JSON.parse(JSON.stringify(v));
      d.insulation = checkedInsulation(next) as D['insulation'];
    },
  };
}

/** Nothing fastened to the container steel any more: one undo step; thicknesses and rooms stay, missing supports are named. */
export function freeInsulationOfShell(): Mutation {
  return insulationEdit('Insulation: nothing fastened to the steel', (ins) => {
    const next = freeOfShell(ins);
    if (JSON.stringify(next) === JSON.stringify(ins)) throw new CommandError('nothing in this insulation design is fastened to the steel');
    ins.systems = next.systems;
    if (next.faces) ins.faces = next.faces;
  });
}

/** Allow one layer to be fastened into the steel after all, for a stated place and reason; `null` takes that back. Until all of it is filled in and reviewed the shell check still fails. */
export function setShellException(systemId: string, layerId: string, e: Omit<ShellException, 'systemId' | 'layerId'> | null): Mutation {
  return insulationEdit('Insulation: exception for the steel', (ins) => {
    if (!ins.systems[systemId]?.layers.some((l) => l.id === layerId)) throw new CommandError('no such layer');
    const all = { ...(ins.shellExceptions ?? {}) };
    const key = Object.keys(all).find((k) => all[k]!.systemId === systemId && all[k]!.layerId === layerId) ?? newId();
    if (e) all[key] = { systemId, layerId, ...e };
    else delete all[key];
    if (Object.keys(all).length) ins.shellExceptions = all;
    else delete ins.shellExceptions;
  });
}

/** Another framing behind the board of one side of one container, or none of its own (`null`). */
export function setFaceLining(containerId: string, side: FaceSide, lining: FaceLining | null): Mutation {
  return insulationEdit('Insulation: one wall', (ins, d) => {
    if (d.entities[containerId]?.kind !== 'container') throw new CommandError('no such container');
    const own = { ...(ins.faces?.[containerId] ?? {}) };
    if (lining) own[side] = { ...lining };
    else delete own[side];
    const faces = { ...(ins.faces ?? {}), [containerId]: own };
    if (!Object.keys(own).length) delete faces[containerId];
    if (Object.keys(faces).length) ins.faces = faces;
    else delete ins.faces;
  });
}

/** Another way to hold the inner lining, chosen from the comparison: the whole insulation design as one undo step. */
export function chooseInsulationDesign(label: string, next: InsulationDesign): Mutation {
  return insulationEdit(`Insulation: ${label}`, (ins) => {
    const copy = JSON.parse(JSON.stringify(next)) as InsulationDesign;
    for (const k of Object.keys(ins) as (keyof InsulationDesign)[]) delete ins[k];
    Object.assign(ins, copy);
  });
}

/** Where the backing of one thing on a wall or ceiling is designed; empty takes it back. */
export function setBacking(id: string, text: string): Mutation {
  return {
    label: 'Backing documented',
    recipe: (d) => {
      if (!d.entities[id]) throw new CommandError('no such item');
      const next = { ...(d.backing ?? {}) };
      if (text.trim()) next[id] = text.trim().slice(0, 200);
      else delete next[id];
      if (Object.keys(next).length) d.backing = next;
      else delete d.backing;
    },
  };
}

/** Change what is chosen against noise; a design with nothing in it is left out of the file. */
export function editAcoustics(label: string, fn: (a: AcousticsDesign) => void): Mutation {
  return {
    label: `Sound: ${label}`,
    recipe: (d) => {
      const a = JSON.parse(JSON.stringify(d.acoustics ?? {})) as AcousticsDesign;
      fn(a);
      for (const [k, c] of Object.entries(a.choices ?? {})) if (!c.measures.length && !c.evidence) delete a.choices![k];
      if (a.choices && !Object.keys(a.choices).length) delete a.choices;
      if (!a.choices && !a.panel) {
        delete d.acoustics;
        return;
      }
      const r = acousticsDesignSchema.safeParse(a);
      if (!r.success) throw new CommandError(`sound: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
      d.acoustics = r.data as D['acoustics'];
    },
  };
}

/** Remove the insulation design: containers go back to the interior assembly of the takeoff settings. */
export function clearInsulation(): Mutation {
  return {
    label: 'Remove the insulation design',
    recipe: (d) => {
      if (!d.insulation) throw new CommandError('no insulation design');
      delete d.insulation;
    },
  };
}

/** Add or replace a system (whole: its layers in order, outside → in). */
export function setInsulationSystem(sys: InsulationSystem): Mutation {
  return insulationEdit(`Insulation: ${sys.name}`, (ins) => {
    if (!ins.systems[sys.id] && Object.keys(ins.systems).length >= INSULATION_LIMITS.systems) throw new CommandError(`at most ${INSULATION_LIMITS.systems} systems`);
    ins.systems[sys.id] = JSON.parse(JSON.stringify(sys)) as InsulationSystem;
  });
}

/** A new system from a preset; returns the mutation and the id it will get. */
export function addInsulationSystem(preset: PresetId, name?: string): { mutation: Mutation; id: string } {
  const id = newId();
  return { id, mutation: setInsulationSystem({ id, name: name ?? PRESET_LABELS[preset], preset, layers: presetLayers(preset) }) };
}

/** Remove a system; surfaces that used it are left uninsulated (null). */
export function removeInsulationSystem(id: string): Mutation {
  return insulationEdit('Insulation: remove system', (ins) => {
    if (!ins.systems[id]) throw new CommandError('no such system');
    delete ins.systems[id];
    const clear = (m: Partial<Record<SurfaceClass, string | null>>) => {
      for (const k of Object.keys(m) as SurfaceClass[]) if (m[k] === id) m[k] = null;
    };
    clear(ins.surfaces);
    for (const m of Object.values(ins.containers ?? {})) clear(m);
  });
}

/**
 * The system for a surface class: project-wide, or with `containerId` for one container
 * (`undefined` as the system removes that container's own choice: it follows the project again).
 */
export function setInsulationSurface(surface: SurfaceClass, systemId: string | null | undefined, containerId?: string): Mutation {
  return insulationEdit('Insulation: surface system', (ins, d) => {
    if (systemId && !ins.systems[systemId]) throw new CommandError('no such system');
    if (!containerId) {
      if (systemId === undefined) throw new CommandError('a project surface needs a system or none');
      ins.surfaces[surface] = systemId;
      return;
    }
    if (d.entities[containerId]?.kind !== 'container') throw new CommandError('no such container');
    const own = { ...(ins.containers?.[containerId] ?? {}) };
    if (systemId === undefined) delete own[surface];
    else own[surface] = systemId;
    ins.containers ??= {};
    if (Object.keys(own).length) ins.containers[containerId] = own;
    else delete ins.containers[containerId];
    if (!Object.keys(ins.containers).length) delete ins.containers;
  });
}

/** Mark a container conditioned (insulated) or unconditioned (storage, utility: no interior). */
export function setContainerConditioned(containerId: string, conditioned: boolean): Mutation {
  return insulationEdit(conditioned ? 'Insulation: conditioned' : 'Insulation: unconditioned', (ins, d) => {
    if (d.entities[containerId]?.kind !== 'container') throw new CommandError('no such container');
    const set = new Set(ins.unconditioned ?? []);
    if (conditioned) set.delete(containerId);
    else set.add(containerId);
    if (set.size) ins.unconditioned = [...set];
    else delete ins.unconditioned;
  });
}

/** Climate (for the moisture checks) and the corrugation fill depth; null removes a value. */
export function setInsulationOptions(o: { climate?: InsulationDesign['climate'] | null; corrugationFillIn?: number | null; boxDepthMm?: number | null; boxCuIn?: number | null; cableBendMm?: number | null }): Mutation {
  return insulationEdit('Insulation: options', (ins) => {
    if (o.climate !== undefined) {
      if (o.climate === null) delete ins.climate;
      else ins.climate = o.climate;
    }
    if (o.corrugationFillIn !== undefined) {
      if (o.corrugationFillIn === null) delete ins.corrugationFillIn;
      else ins.corrugationFillIn = o.corrugationFillIn;
    }
    for (const k of ['boxDepthMm', 'boxCuIn', 'cableBendMm'] as const) {
      const v = o[k];
      if (v === null) delete ins[k];
      else if (v !== undefined) ins[k] = v;
    }
  });
}

/** Outlets and switches of these sides sit on the lining, fed by a raceway; none takes them all back into the walls. */
export function setRaceways(sides: readonly { containerId: string; side: FaceSide }[]): Mutation {
  return insulationEdit(sides.length ? 'Raceway on the walls' : 'No raceway', (ins, d) => {
    const next: Record<string, FaceSide[]> = {};
    for (const s of sides) {
      if (d.entities[s.containerId]?.kind !== 'container') throw new CommandError('no such container');
      next[s.containerId] = [...new Set([...(next[s.containerId] ?? []), s.side])];
    }
    if (sides.length) ins.raceways = next;
    else delete ins.raceways;
  });
}

/* ------------------------------------------------------------------ structure: reinforcement, connections, engineering documents (milestone 6) */

/** Validate the whole structure section (file schema and the rules the schema cannot state). */
function checkedStructure(st: StructureDesign): StructureDesign {
  const r = structureDesignSchema.safeParse(st);
  if (!r.success) throw new CommandError(`structure: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
  const problem = structureProblem(r.data as StructureDesign);
  if (problem) throw new CommandError(problem);
  return r.data as StructureDesign;
}

/** one undo step over a copy of the structure section (created when absent, removed when empty) */
function structureEdit(label: string, fn: (st: StructureDesign, d: D) => void): Mutation {
  return {
    label,
    recipe: (d) => {
      const st = d.structure ? (JSON.parse(JSON.stringify(d.structure)) as StructureDesign) : emptyStructure();
      fn(st, d);
      const empty = !Object.keys(st.sections).length && !Object.keys(st.members).length && !Object.keys(st.connections).length && !Object.keys(st.documents).length && !st.safety && st.largeOpeningFt === undefined && st.compareSupports === undefined;
      if (empty) delete d.structure;
      else d.structure = checkedStructure(st) as D['structure'];
    },
  };
}

const elementOk = (d: D, elementId: string | null) => {
  if (elementId === null) return;
  const e = d.entities[elementId];
  if (e?.kind === 'join') return;
  if (e?.kind === 'opening' && e.hostId && d.entities[e.hostId]?.kind === 'container') return;
  throw new CommandError('reinforcement goes on a wall removal or an opening in a container wall');
};

/** Add or replace a steel section (as the engineer or supplier names it). */
export function setSteelSection(s: SteelSection): Mutation {
  return structureEdit(`Structure: section ${s.designation}`, (st) => {
    st.sections[s.id] = JSON.parse(JSON.stringify(s)) as SteelSection;
  });
}
export function addSteelSection(s: Omit<SteelSection, 'id'>): { id: string; mutation: Mutation } {
  const id = newId();
  return { id, mutation: setSteelSection({ ...s, id }) };
}
/** Remove a section: its members keep their place without a section (a missing specification again). */
export function removeSteelSection(id: string): Mutation {
  return structureEdit('Structure: remove section', (st) => {
    if (!st.sections[id]) throw new CommandError('no such section');
    delete st.sections[id];
    for (const m of Object.values(st.members)) if (m.sectionId === id) m.sectionId = null;
  });
}

/** Add a member to an element; its length follows the role's rule, no size is implied. */
export function addMember(elementId: string | null, role: MemberRole, more: Partial<Omit<StructuralMember, 'id' | 'elementId' | 'role'>> = {}): { id: string; mutation: Mutation } {
  const id = newId();
  const m: StructuralMember = { id, elementId, role, sectionId: null, length: ROLE_LENGTH[role], count: 1, location: 'shop', ...more };
  return {
    id,
    mutation: structureEdit(`Structure: add ${MEMBER_ROLE_LABELS[role].toLowerCase()}`, (st, d) => {
      elementOk(d, elementId);
      st.members[id] = m;
    }),
  };
}
export function setMember(m: StructuralMember): Mutation {
  return structureEdit(`Structure: ${MEMBER_ROLE_LABELS[m.role].toLowerCase()}`, (st, d) => {
    if (!st.members[m.id]) throw new CommandError('no such member');
    elementOk(d, m.elementId);
    st.members[m.id] = JSON.parse(JSON.stringify(m)) as StructuralMember;
  });
}
export function removeMember(id: string): Mutation {
  return structureEdit('Structure: remove member', (st) => {
    if (!st.members[id]) throw new CommandError('no such member');
    delete st.members[id];
  });
}

/** Add a connection to an element (its weld quantities come from its detail or an allowance). */
export function addConnection(elementId: string | null, method: ConnectionMethod, category: ConnectionCategory, more: Partial<Omit<Connection, 'id' | 'elementId' | 'method' | 'category'>> = {}): { id: string; mutation: Mutation } {
  const id = newId();
  const c: Connection = { id, elementId, method, category, location: 'site', basis: 'detail', ...more };
  return {
    id,
    mutation: structureEdit(`Structure: add ${CONNECTION_METHOD_LABELS[method]}`, (st, d) => {
      elementOk(d, elementId);
      st.connections[id] = c;
    }),
  };
}
export function setConnection(c: Connection): Mutation {
  return structureEdit(`Structure: ${CONNECTION_METHOD_LABELS[c.method]}`, (st, d) => {
    if (!st.connections[c.id]) throw new CommandError('no such connection');
    elementOk(d, c.elementId);
    st.connections[c.id] = JSON.parse(JSON.stringify(c)) as Connection;
  });
}
export function removeConnection(id: string): Mutation {
  return structureEdit('Structure: remove connection', (st) => {
    if (!st.connections[id]) throw new CommandError('no such connection');
    delete st.connections[id];
  });
}

/** Add or replace an engineering document (its approval is kept only by approveDocument). */
export function setEngineeringDocument(doc: Omit<EngineeringDocument, 'approval'>): Mutation {
  return structureEdit(`Structure: document “${doc.title}”`, (st) => {
    const old = st.documents[doc.id];
    const next = JSON.parse(JSON.stringify(doc)) as EngineeringDocument;
    // an approval is only ever recorded by approveDocument; a change to what the document covers needs a new one
    delete next.approval;
    if (old?.approval && JSON.stringify([...old.elements].sort()) === JSON.stringify([...next.elements].sort())) next.approval = old.approval;
    st.documents[doc.id] = next;
  });
}
export function addEngineeringDocument(doc: Omit<EngineeringDocument, 'id' | 'approval'>): { id: string; mutation: Mutation } {
  const id = newId();
  return { id, mutation: setEngineeringDocument({ ...doc, id }) };
}
/** Remove a document; members and connections that cite it no longer do. */
export function removeEngineeringDocument(id: string): Mutation {
  return structureEdit('Structure: remove document', (st) => {
    if (!st.documents[id]) throw new CommandError('no such document');
    delete st.documents[id];
    for (const m of Object.values(st.members)) if (m.documentId === id) delete m.documentId;
    for (const c of Object.values(st.connections)) if (c.documentId === id) delete c.documentId;
  });
}
/**
 * Record that the licensed engineer's referenced design applies to the document's elements as
 * they are now (their fingerprints); any later change to them invalidates it.
 */
export function approveDocument(id: string, at: Date = new Date(), by?: string): Mutation {
  return structureEdit('Structure: approve engineering document', (st, d) => {
    const doc = st.documents[id];
    if (!doc) throw new CommandError('no such document');
    if (!doc.elements.length) throw new CommandError('the document covers no element');
    if (!doc.reference && !doc.file) throw new CommandError('record the drawing reference or attach the file before approving');
    if (!doc.engineer) throw new CommandError('record the licensed engineer before approving');
    // fingerprints of the design with this structure (what is being approved)
    const view = { ...(d as Design), structure: st } as Design;
    doc.approval = { at: at.toISOString(), ...(by ? { by } : {}), fingerprints: approvalFingerprints(view, doc) };
  });
}
export function revokeApproval(id: string): Mutation {
  return structureEdit('Structure: withdraw approval', (st) => {
    const doc = st.documents[id];
    if (!doc) throw new CommandError('no such document');
    delete doc.approval;
  });
}

/** Tick or clear a hot-work safety item. */
export function setSafetyItem(item: SafetyItem, done: boolean): Mutation {
  return structureEdit(done ? 'Safety: item done' : 'Safety: item open', (st) => {
    const s = { ...(st.safety ?? {}) };
    if (done) s[item] = true;
    else delete s[item];
    if (Object.keys(s).length) st.safety = s;
    else delete st.safety;
  });
}
/** The large-opening threshold and the intermediate supports compared; null restores the default. */
export function setStructureOptions(o: { largeOpeningFt?: number | null; compareSupports?: number | null }): Mutation {
  return structureEdit('Structure: options', (st) => {
    for (const k of ['largeOpeningFt', 'compareSupports'] as const) {
      const v = o[k];
      if (v === undefined) continue;
      if (v === null) delete st[k];
      else st[k] = v;
    }
  });
}

/* ------------------------------------------------------------------ weatherproofing (milestone 7) */

function checkedWeatherproofing(wp: WeatherproofingDesign): WeatherproofingDesign {
  const r = weatherproofingDesignSchema.safeParse(wp);
  if (!r.success) throw new CommandError(`weatherproofing: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
  const problem = weatherproofingProblem(r.data as WeatherproofingDesign);
  if (problem) throw new CommandError(problem);
  return r.data as WeatherproofingDesign;
}

/** one undo step over a copy of the weatherproofing design; the result is checked before it is kept */
function weatherproofingEdit(label: string, fn: (wp: WeatherproofingDesign, d: D) => void): Mutation {
  return {
    label,
    recipe: (d) => {
      if (!d.weatherproofing) throw new CommandError('no weatherproofing design: start one first');
      const wp = JSON.parse(JSON.stringify(d.weatherproofing)) as WeatherproofingDesign;
      fn(wp, d);
      d.weatherproofing = checkedWeatherproofing(wp) as D['weatherproofing'];
    },
  };
}

/** Start the weatherproofing design from the starting choices (a design already there is kept). */
export function startWeatherproofing(): Mutation {
  return {
    label: 'Weatherproofing: start',
    recipe: (d) => {
      if (d.weatherproofing) throw new CommandError('there is a weatherproofing design already');
      d.weatherproofing = checkedWeatherproofing(starterWeatherproofing()) as D['weatherproofing'];
    },
  };
}

/** Remove the weatherproofing design: the takeoff goes back to the assemblies’ own sealing and coating lines. */
export function clearWeatherproofing(): Mutation {
  return {
    label: 'Remove the weatherproofing design',
    recipe: (d) => {
      if (!d.weatherproofing) throw new CommandError('no weatherproofing design');
      delete d.weatherproofing;
    },
  };
}

/** How one kind of joint is sealed (whole specification). */
export function setJointSeal(kind: JointKind, seal: JointSeal): Mutation {
  return weatherproofingEdit('Weatherproofing: joint sealing', (wp) => {
    wp.joints[kind] = JSON.parse(JSON.stringify(seal)) as JointSeal;
  });
}

/** A sealant's cartridge volume from its data sheet; null removes it. */
export function setSealantProduct(sealant: Sealant, product: SealantProduct | null): Mutation {
  return weatherproofingEdit('Weatherproofing: sealant product', (wp) => {
    const m = { ...(wp.sealants ?? {}) };
    if (product && (product.cartridgeFlOz !== undefined || product.source)) m[sealant] = { ...product };
    else delete m[sealant];
    if (Object.keys(m).length) wp.sealants = m;
    else delete wp.sealants;
  });
}

/** Add or replace a penetration group. */
export function setPenetration(p: Penetration): Mutation {
  return weatherproofingEdit('Weatherproofing: penetration', (wp, d) => {
    if (!wp.penetrations[p.id] && Object.keys(wp.penetrations).length >= WEATHERPROOFING_LIMITS.penetrations) throw new CommandError(`at most ${WEATHERPROOFING_LIMITS.penetrations} penetrations`);
    if (p.containerId && d.entities[p.containerId]?.kind !== 'container') throw new CommandError('no such container');
    wp.penetrations[p.id] = JSON.parse(JSON.stringify(p)) as Penetration;
  });
}
/** A new penetration group (boot on, no sealant yet); returns the mutation and its id. */
export function addPenetration(kind: PenetrationKind, more: Partial<Omit<Penetration, 'id' | 'kind'>> = {}): { mutation: Mutation; id: string } {
  const id = newId();
  return { id, mutation: setPenetration({ id, kind, count: 1, boot: true, ...more }) };
}
export function removePenetration(id: string): Mutation {
  return weatherproofingEdit('Weatherproofing: remove penetration', (wp) => {
    if (!wp.penetrations[id]) throw new CommandError('no such penetration');
    delete wp.penetrations[id];
  });
}

/** The protection system of a surface; null removes it (the container assembly's own coating lines return). */
export function setProtection(surface: ProtectedSurface, system: ProtectionSystem | null): Mutation {
  return weatherproofingEdit(system ? 'Corrosion protection: system' : 'Corrosion protection: remove system', (wp) => {
    if (system) wp.protection[surface] = JSON.parse(JSON.stringify(system)) as ProtectionSystem;
    else delete wp.protection[surface];
  });
}
/** Start a surface's system from a template (products and coats only: coverage stays to be entered). */
export function applyProtectionTemplate(surface: ProtectedSurface, template: ProtectionTemplate): Mutation {
  return setProtection(surface, PROTECTION_TEMPLATES[template].system());
}

/** Exposure, weeps, drainage provisions and corrugation profiles; null removes a value. */
export function setWeatherproofingOptions(o: {
  exposure?: Exposure | null;
  preserveWeeps?: boolean;
  roofDrainage?: boolean;
  courtyardDrainage?: boolean;
  /** fields of the courtyard's drainage; undefined removes one */
  yard?: Partial<YardDrainage>;
  /** the courtyard between these containers only; without it, every courtyard that has no entry of its own */
  around?: readonly string[];
  wallProfile?: CorrugationProfile | null;
  roofProfile?: CorrugationProfile | null;
}): Mutation {
  return weatherproofingEdit('Weatherproofing: options', (wp) => {
    if (o.exposure !== undefined) {
      if (o.exposure === null) delete wp.exposure;
      else wp.exposure = o.exposure;
    }
    if (o.preserveWeeps !== undefined) wp.preserveWeeps = o.preserveWeeps;
    if (o.roofDrainage !== undefined || o.courtyardDrainage !== undefined || o.yard) {
      const dr = { ...(wp.drainage ?? {}) };
      if (o.roofDrainage !== undefined) dr.roof = o.roofDrainage;
      if (o.courtyardDrainage !== undefined) dr.courtyards = o.courtyardDrainage;
      if (o.yard) {
        const yard = { ...(o.around ? yardPlanOf(wp, o.around) : (dr.yard ?? {})), ...o.yard };
        for (const k of Object.keys(yard) as (keyof YardDrainage)[]) if (yard[k] === undefined) delete yard[k];
        if (!o.around) dr.yard = yard;
        else {
          const old = yardRecordOf(wp, o.around);
          dr.yards = [...(dr.yards ?? []).filter((r) => r !== old), { around: [...o.around], plan: yard }];
        }
      }
      wp.drainage = dr;
    }
    for (const k of ['wallProfile', 'roofProfile'] as const) {
      const v = o[k];
      if (v === undefined) continue;
      if (v === null) delete wp[k];
      else wp[k] = { ...v };
    }
  });
}

/* ------------------------------------------------------------------ roofing and drainage (milestone 8) */

function checkedRoofing(rf: RoofingDesign): RoofingDesign {
  const r = roofingDesignSchema.safeParse(rf);
  if (!r.success) throw new CommandError(`roofing: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
  const problem = roofingProblem(r.data as RoofingDesign);
  if (problem) throw new CommandError(problem);
  return r.data as RoofingDesign;
}
function roofingEdit(label: string, fn: (rf: RoofingDesign, d: D) => void): Mutation {
  return {
    label,
    recipe: (d) => {
      if (!d.roofing) throw new CommandError('no roofing design: start one first');
      const rf = JSON.parse(JSON.stringify(d.roofing)) as RoofingDesign;
      fn(rf, d);
      d.roofing = checkedRoofing(rf) as D['roofing'];
    },
  };
}
/** Start the roofing design from the starting choices. */
export function startRoofing(system?: RoofSystem): Mutation {
  return {
    label: 'Roofing: start',
    recipe: (d) => {
      if (d.roofing) throw new CommandError('there is a roofing design already');
      d.roofing = checkedRoofing(system === 'factory' ? factoryRoofing() : { ...starterRoofing(), ...(system ? { system } : {}) }) as D['roofing'];
    },
  };
}
/** Another kind of roof, as it was compared: one step to undo. */
export function chooseRoof(next: RoofingDesign): Mutation {
  return { label: 'Roofing: choose the roof', recipe: (d) => void (d.roofing = checkedRoofing(JSON.parse(JSON.stringify(next)) as RoofingDesign) as D['roofing']) };
}
/** Remove the roofing design: the container assembly's drainage gap and roof coating return. */
export function clearRoofing(): Mutation {
  return {
    label: 'Remove the roofing design',
    recipe: (d) => {
      if (!d.roofing) throw new CommandError('no roofing design');
      delete d.roofing;
    },
  };
}
/** Change top-level fields of the roofing design (a sub-object given replaces the old one; null removes it). */
export function setRoofing(patch: { [K in keyof RoofingDesign]?: RoofingDesign[K] | null }): Mutation {
  return roofingEdit('Roofing: change', (rf, d) => {
    const r = rf as unknown as Record<string, unknown>;
    for (const [k, v] of Object.entries(patch)) {
      if (k === 'roofs' || k === 'openings') continue;
      if (v === null || v === undefined) delete r[k];
      else r[k] = JSON.parse(JSON.stringify(v));
    }
    if (patch.uplift) rf.uplift = recorded(d.roofing!.uplift, patch.uplift, () => upliftBasis({ ...(d as Design), roofing: rf }));
  });
}
/** What was seen and measured on one original roof; null takes the entry away. */
export function setRoofSurvey(containerId: string, v: FactoryRoofSurvey | null): Mutation {
  return roofingEdit('Roofing: original roof', (rf, d) => {
    if (d.entities[containerId]?.kind !== 'container') throw new CommandError('no such container');
    const all = { ...rf.surveys };
    if (v) all[containerId] = JSON.parse(JSON.stringify(v)) as FactoryRoofSurvey;
    else delete all[containerId];
    if (Object.keys(all).length) rf.surveys = all;
    else delete rf.surveys;
  });
}
/** One container's roof changes (configuration, low side, pitch, custom area); null clears them. */
export function setRoofOverride(containerId: string, o: RoofOverride | null): Mutation {
  return roofingEdit('Roofing: roof of a container', (rf, d) => {
    if (d.entities[containerId]?.kind !== 'container') throw new CommandError('no such container');
    if (!o || !Object.keys(o).length) delete rf.roofs[containerId];
    else rf.roofs[containerId] = JSON.parse(JSON.stringify(o)) as RoofOverride;
  });
}
/** Add or replace a group of roof openings. */
export function setRoofOpening(o: RoofOpening): Mutation {
  return roofingEdit('Roofing: roof opening', (rf, d) => {
    if (d.entities[o.containerId]?.kind !== 'container') throw new CommandError('no such container');
    if (!rf.openings[o.id] && Object.keys(rf.openings).length >= ROOFING_LIMITS.openings) throw new CommandError(`at most ${ROOFING_LIMITS.openings} roof openings`);
    rf.openings[o.id] = { ...o };
  });
}
export function addRoofOpening(containerId: string, more: Partial<Omit<RoofOpening, 'id' | 'containerId'>> = {}): { mutation: Mutation; id: string } {
  const id = newId();
  return { id, mutation: setRoofOpening({ id, containerId, kind: 'skylight', count: 1, widthIn: 24, lengthIn: 48, ...more }) };
}
export function removeRoofOpening(id: string): Mutation {
  return roofingEdit('Roofing: remove roof opening', (rf) => {
    if (!rf.openings[id]) throw new CommandError('no such roof opening');
    delete rf.openings[id];
  });
}

/* ------------------------------------------------------------------ foundation and floors (milestone 8) */

function checkedFoundation(fd: FoundationDesign): FoundationDesign {
  const r = foundationDesignSchema.safeParse(fd);
  if (!r.success) throw new CommandError(`foundation: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
  const problem = foundationProblem(r.data as FoundationDesign);
  if (problem) throw new CommandError(problem);
  return r.data as FoundationDesign;
}
function foundationEdit(label: string, fn: (fd: FoundationDesign, d: D) => void): Mutation {
  return {
    label,
    recipe: (d) => {
      if (!d.foundation) throw new CommandError('no foundation design: start one first');
      const fd = JSON.parse(JSON.stringify(d.foundation)) as FoundationDesign;
      fn(fd, d);
      d.foundation = checkedFoundation(fd) as D['foundation'];
    },
  };
}
export function startFoundation(): Mutation {
  return {
    label: 'Foundation: start',
    recipe: (d) => {
      if (d.foundation) throw new CommandError('there is a foundation design already');
      d.foundation = checkedFoundation(starterFoundation()) as D['foundation'];
    },
  };
}
/** Choose the kind of foundation, starting the foundation design if there is none: one step. */
export function chooseFoundation(system: FoundationDesign['system']): Mutation {
  return {
    label: 'Foundation: choose the kind',
    recipe: (d) => {
      const fd = JSON.parse(JSON.stringify(d.foundation ?? starterFoundation())) as FoundationDesign;
      d.foundation = checkedFoundation({ ...fd, system }) as D['foundation'];
    },
  };
}
/** Remove the foundation design: the container assembly's four anchor points return. */
export function clearFoundation(): Mutation {
  return {
    label: 'Remove the foundation design',
    recipe: (d) => {
      if (!d.foundation) throw new CommandError('no foundation design');
      delete d.foundation;
    },
  };
}
/** Change top-level fields of the foundation design (a sub-object given replaces the old one; null removes it). */
export function setFoundation(patch: { [K in keyof FoundationDesign]?: FoundationDesign[K] | null }): Mutation {
  return foundationEdit('Foundation: change', (fd, d) => {
    const r = fd as unknown as Record<string, unknown>;
    for (const [k, v] of Object.entries(patch)) {
      if (k === 'containers') continue;
      if (v === null || v === undefined) {
        if (k === 'floor' || k === 'system') throw new CommandError(`foundation: ${k} cannot be removed`);
        delete r[k];
      } else r[k] = JSON.parse(JSON.stringify(v));
    }
    if (patch.engineered) fd.engineered = recorded(d.foundation!.engineered, patch.engineered, () => foundationBasis({ ...(d as Design), foundation: fd }));
  });
}
/** Enter one condition of the building site, or take it out with null. */
export function setCondition(id: ConditionId, c: Condition | null): Mutation {
  return {
    label: `Site: ${CONDITIONS[id]?.label ?? id}`,
    recipe: (d) => {
      if (c === null) {
        if (!d.conditions?.[id]) return;
        delete d.conditions[id];
        if (!Object.keys(d.conditions).length) delete d.conditions;
        return;
      }
      const p = parseCondition(id, c);
      if (!p.ok) throw new CommandError(`${CONDITIONS[id]?.label ?? id}: ${p.error}`);
      (d.conditions ??= {})[id] = p.value;
    },
  };
}
/** The lot as a whole: drawn, read from a survey, or taken out with null. */
export function setProperty(p: Property | null): Mutation {
  return {
    label: p ? 'Lot and site plan' : 'Lot removed',
    recipe: (d) => {
      if (!p) return void delete d.property;
      const r = parseProperty(p);
      if (!r.ok) throw new CommandError(`The lot: ${r.error}`);
      d.property = r.value;
    },
  };
}
/** What is settled for places where services pass the steel, by the id of the crossing; null or an empty entry clears it. */
export function settleCrossings(p: Readonly<Record<string, CrossingEntry | null>>): Mutation {
  return {
    label: 'Passage of a service',
    recipe: (d) => {
      const all = { ...d.crossings };
      for (const [id, e] of Object.entries(p)) {
        const r = crossingSchema.safeParse(JSON.parse(JSON.stringify(e ?? {})));
        if (!r.success || !CROSSING_KEY.test(id)) throw new CommandError(`The passage: ${r.success ? 'no such place' : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
        const entry = r.data as CrossingEntry;
        if (Object.keys(entry).length && e) all[id] = entry;
        else delete all[id];
      }
      if (Object.keys(all).length > MAX_CROSSINGS) throw new CommandError(`no more than ${MAX_CROSSINGS} passages`);
      if (Object.keys(all).length) d.crossings = all;
      else delete d.crossings;
    },
  };
}
export const setCrossing = (id: string, e: CrossingEntry | null): Mutation => settleCrossings({ [id]: e });
/** Who leads the work, when it begins and with how many; a field set to undefined is cleared. */
export function setSchedule(p: Partial<Omit<BuildSchedule, 'tasks'>>): Mutation {
  return { label: 'Time of the work', recipe: (d) => writeSchedule(d, { ...d.schedule, ...p }) };
}
/** How long one task takes, and what it waits for; null clears it. */
export function setTaskTime(id: string, t: TaskTime | null): Mutation {
  return {
    label: 'Time of a task',
    recipe: (d) => {
      const tasks = { ...d.schedule?.tasks };
      if (t && (t.days !== undefined || t.wait !== undefined)) tasks[id] = t;
      else delete tasks[id];
      writeSchedule(d, { ...d.schedule, tasks });
    },
  };
}
function writeSchedule(d: Design, s: BuildSchedule): void {
  const r = scheduleSchema.safeParse(JSON.parse(JSON.stringify(s)));
  if (!r.success) throw new CommandError(`The time: ${r.error.issues.map((i) => i.message).join('; ')}`);
  const next = r.data as BuildSchedule;
  if (next.tasks && !Object.keys(next.tasks).length) delete next.tasks;
  if (Object.keys(next).length) d.schedule = next;
  else delete d.schedule;
}
/** Record a document of a professional for the design as it is now. */
export function saveReview(r: Omit<ReviewRecord, 'id' | 'fingerprint'>): Mutation {
  return {
    label: 'Document recorded',
    recipe: (d) => {
      const all = d.reviews ?? [];
      if (all.length >= MAX_REVIEWS) throw new CommandError(`no more than ${MAX_REVIEWS} documents`);
      let n = all.length + 1;
      while (all.some((x) => x.id === `review-${n}`)) n++;
      const p = reviewSchema.safeParse({ ...r, id: `review-${n}`, fingerprint: reviewBasis(d, r.group) });
      if (!p.success) throw new CommandError(`The document: ${p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
      d.reviews = [...all, p.data as ReviewRecord];
    },
  };
}
/** Somebody has asked, and the document still applies to the design as it is now. */
export function confirmReview(id: string): Mutation {
  return {
    label: 'Document confirmed',
    recipe: (d) => {
      const r = d.reviews?.find((x) => x.id === id);
      if (!r) throw new CommandError('no such document');
      r.fingerprint = reviewBasis(d, r.group);
    },
  };
}
export function removeReview(id: string): Mutation {
  return {
    label: 'Document removed',
    recipe: (d) => {
      const rest = (d.reviews ?? []).filter((x) => x.id !== id);
      if (rest.length) d.reviews = rest;
      else delete d.reviews;
    },
  };
}
/** What a paper of the building department or the designer says, for the design as it is now. */
export function savePermit(p: Omit<PermitRecord, 'fingerprint'>): Mutation {
  return {
    label: 'Permit record',
    recipe: (d) => {
      const r = permitSchema.safeParse({ ...p, fingerprint: permitBasis(d) });
      if (!r.success) throw new CommandError(`The record: ${r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
      d.permits = [...(d.permits ?? []).filter((x) => x.step !== p.step), r.data as PermitRecord].sort((a, b) => PERMIT_STEP_IDS.indexOf(a.step) - PERMIT_STEP_IDS.indexOf(b.step));
    },
  };
}
export function removePermit(step: PermitStep): Mutation {
  return {
    label: 'Permit record removed',
    recipe: (d) => {
      const rest = (d.permits ?? []).filter((x) => x.step !== step);
      if (rest.length) d.permits = rest;
      else delete d.permits;
    },
  };
}
/** One container's intermediate supports or floor treatment; null clears its changes. */
export function setFoundationContainer(containerId: string, o: FoundationDesign['containers'][string] | null): Mutation {
  return foundationEdit('Foundation: container', (fd, d) => {
    if (d.entities[containerId]?.kind !== 'container') throw new CommandError('no such container');
    if (!o || !Object.keys(o).length) delete fd.containers[containerId];
    else fd.containers[containerId] = { ...o };
  });
}
