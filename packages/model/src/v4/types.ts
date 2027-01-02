/**
 * Contain3r design document, schema version 4.
 *
 * Conventions
 * - Units: millimetres. Plan axes: +x right (east), +y down (south) — the screen convention
 *   used by the legacy editor, so imported designs look the same.
 * - Rotation: degrees clockwise, restricted to 0/90/180/270 in this version.
 * - Placed rectangles (containers, furniture, outdoor) are stored by their CENTRE (cx, cy).
 *   In the item's local frame, length/width runs along local x and width/depth along local y.
 * - Container sides, as in the legacy format: N = local −y face, E = +x, S = +y, W = −x.
 *   Walking the sides clockwise N→E→S→W, an opening's `offsetMm` is the distance from the
 *   start corner of its side to the opening's centre.
 * - Entities live in one record keyed by id (fast structural sharing for undo patches and
 *   incremental recalculation). Levels are ordered bottom to top.
 * - Derived values (floor elevations, areas, quantities, warnings) are never stored.
 */
import type { OpeningClear } from './opening-clear.js';
import type { PackedSize } from './packed.js';
import type { AllowanceTable } from '../legacy/allowances.js';
import type { FurnitureType, OpeningType, OutdoorType, WallType } from './catalog.js';
import type { DeviceType } from './devices.js';
import type { DoorOptions } from './doors.js';
import type { SpecId } from './specs.js';
import type { FinishChoice, Finishes, SiteSettings } from './finishes.js';
import type { TakeoffSettings } from './takeoff.js';
import type { WalkthroughData } from './walkthrough.js';

export const SCHEMA_ID = 'contain3r/design' as const;
export const SCHEMA_VERSION = 4 as const;

export type Rotation = 0 | 90 | 180 | 270;
export type Side = 'N' | 'E' | 'S' | 'W';

interface EntityBase {
  id: string;
  levelId: string;
  /** Items sharing a groupId are selected and moved together. */
  groupId?: string;
  locked?: boolean;
}

export interface CustomDims {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
}

export interface ContainerEntity extends EntityBase {
  kind: 'container';
  /** Catalog spec, or 'custom' with `custom` dimensions. */
  spec: SpecId | 'custom';
  custom?: CustomDims;
  cx: number;
  cy: number;
  rot: Rotation;
  label?: string;
  /** Surface finishes (exterior, interior walls, floor, ceiling, roof, trim); defaults when absent. */
  finishes?: Finishes;
}

/**
 * An opening on a container side or on an interior wall (`hostId` names either). On a wall,
 * `offsetMm` runs from the wall's first end (x1, y1), and `side` is 'N' (the face to the left of
 * the direction x1→x2 on screen, +y down) or 'S' (the other face): the face the door swings towards.
 */
export interface HostedOpening extends EntityBase {
  kind: 'opening';
  type: OpeningType;
  hostId: string;
  side: Side;
  offsetMm: number;
  widthMm: number;
  heightMm: number;
  sillMm: number;
  /** Door style, finish, colour and hinge side (doors only; unset fields use the type's defaults). */
  door?: DoorOptions;
  /** clear sizes and glass from the maker's data sheet */
  clear?: OpeningClear;
}
/** An opening not attached to a container wall (legacy "free" openings). */
export interface FreeOpening extends EntityBase {
  kind: 'opening';
  type: OpeningType;
  hostId: null;
  cx: number;
  cy: number;
  rot: Rotation;
  widthMm: number;
  heightMm: number;
  sillMm: number;
  door?: DoorOptions;
  /** clear sizes and glass from the maker's data sheet */
  clear?: OpeningClear;
}
export type OpeningEntity = HostedOpening | FreeOpening;

export interface WallEntity extends EntityBase {
  kind: 'wall';
  type: WallType;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessMm: number;
  /** Finish of both wall faces (interiorWalls) and trim. */
  finishes?: Finishes;
}

export interface FurnitureEntity extends EntityBase {
  kind: 'furniture';
  type: FurnitureType;
  cx: number;
  cy: number;
  rot: Rotation;
  /** its own size as delivered (packed.ts); without it the size of the library counts */
  packed?: PackedSize;
}

/** An electrical device (devices.ts). */
export interface DeviceEntity extends EntityBase {
  kind: 'device';
  type: DeviceType;
  cx: number;
  cy: number;
  /** its front, as furniture: 0 faces plan north */
  rot: Rotation;
  /** middle of the device above the floor, mm (wall devices) */
  heightMm: number;
  /** the circuit's name; devices with the same name share a breaker */
  circuit?: string;
  /** the way the outside wall faces through which its duct or drain is to leave, as `rot`; the nearest wall without it */
  outRot?: Rotation;
  /** placed by the automatic layout: laying out again replaces it, unless it was edited since */
  auto?: true;
}

export interface OutdoorEntity extends EntityBase {
  kind: 'outdoor';
  type: OutdoorType;
  cx: number;
  cy: number;
  rot: Rotation;
  widthMm: number;
  depthMm: number;
  /** Stairs only: number of risers in the flight (default: see stairs.ts). */
  risers?: number;
  /** Decks: height of the guard above the floor, as planned; without it a usual height is drawn and nothing is checked. */
  guardMm?: number;
  /** Stairs only: height of the handrail above the front edge of the steps; without it no handrail is planned. */
  railMm?: number;
  /** Decks and stairs: floor; roofs: roof. */
  finishes?: Finishes;
}

/**
 * Two adjacent containers combined into one space by removing (part of) the shared wall.
 * Always engineering-dependent: the status stays 'preliminary-engineering' until an engineer's
 * design replaces it.
 */
/**
 * The part of a shared wall a join removes (construction estimating directive 2026-12-18 §2). All
 * in mm: `offsetMm` along the shared face from its start (its lower x or y end), `widthMm` along
 * it; `sillMm` and `headMm` above the interior floor. Both containers' wall panels are cut the
 * same. A join without it removes the whole shared length, floor to ceiling (files before 0.10).
 */
export interface JoinRemoval {
  offsetMm: number;
  widthMm: number;
  sillMm: number;
  headMm: number;
}

export interface JoinEntity extends EntityBase {
  kind: 'join';
  a: string;
  b: string;
  status: 'preliminary-engineering' | 'engineer-specified';
  /** a partial removal (an opening through both walls); absent: the whole shared wall */
  removal?: JoinRemoval;
}

export type Entity = ContainerEntity | OpeningEntity | WallEntity | FurnitureEntity | OutdoorEntity | JoinEntity | DeviceEntity;
export type EntityKind = Entity['kind'];
export type PlacedEntity = ContainerEntity | FurnitureEntity | OutdoorEntity | FreeOpening | DeviceEntity;

export interface Level {
  id: string;
  name: string;
}

export type SpaceUse =
  | 'unassigned'
  | 'living'
  | 'bedroom'
  | 'kitchen'
  | 'bathroom'
  | 'dining'
  | 'office'
  | 'utility'
  | 'storage'
  | 'circulation'
  | 'great'
  | 'laundry'
  | 'mechanical'
  | 'closet'
  | 'pantry'
  | 'guest'
  | 'mudroom'
  | 'multi';

/** a closer word for a room than its use; every rule goes by the use it belongs to */
export type RoomSort = 'primary' | 'halfBath' | 'family' | 'theater' | 'study' | 'entry' | 'garage';

export interface SpaceTag {
  use: SpaceUse;
  sort?: RoomSort;
  name?: string;
  /**
   * The room's own floor finish, instead of its containers' floor: the takeoff lays this floor
   * on the room's area and takes that area off the containers' floors.
   */
  floor?: FinishChoice;
  /** the owner wants this room as it is: no correction, saving or better use of the floor changes it */
  locked?: boolean;
  /** how a room without a unit of its own is meant to be heated and cooled (room-air.ts) */
  air?: import('./room-air.js').RoomAir;
}

/**
 * A snapshot of the catalog product chosen for a component, carried in the design file so the
 * file opens and validates offline (C2, DATA-MODELS §2b.1). Only sourced values are copied; the
 * catalog stays the authority. Dimensions are what the fit check uses.
 */
export interface ProductRef {
  productId: string;
  category: string;
  manufacturer: string;
  model?: string;
  name: string;
  /** verification level of the catalog record when selected (ADR 0019) */
  level: 'verified-manufacturer' | 'verified-supplier' | 'imported' | 'user' | 'ai-suggested' | 'unverified';
  /** human-readable source of the record, e.g. "ENERGY STAR … pd_id 2407504" */
  source: string;
  roughOpening?: { widthMm: number; heightMm: number; source: string };
  unitSize?: { widthMm: number; heightMm: number; source: string };
  synthetic?: true;
}

/** A product chosen for a design entity. Never changes the geometry. Keyed by stable entity id. */
export interface ProductSelection {
  id: string;
  entityId: string;
  slot: 'main';
  product: ProductRef;
  offerId?: string;
  selectedAt: string;
  /** set only by an explicit, user-approved replacement (S3) */
  substitutionOf?: string;
}

/**
 * A catalog product approved for a takeoff item (material matching). Approval is explicit: the
 * estimate prices an item only from its approved product, and a replacement is a new approval
 * that records what it replaced. A snapshot of names is kept so the file reads without a server.
 */
export interface MaterialApproval {
  itemKey: string;
  productId: string;
  offerId: string;
  productName: string;
  manufacturer?: string;
  model?: string;
  supplierName?: string;
  approvedAt: string;
  /** product id this approval replaced (an approved substitution) */
  substitutionOf?: string;
}

/**
 * What the product for a takeoff item must meet (material matching): numeric ranges and exact
 * values of catalog specification keys, certifications, and the weakest verification level
 * accepted. Missing or weakly sourced data never meets a requirement.
 */
export interface MaterialRequirement {
  ranges: { key: string; min?: number; max?: number; unit?: string }[];
  equals: { key: string; value: string | number | boolean }[];
  certifications: { scheme: string }[];
  minLevel?: 'verified-manufacturer' | 'verified-supplier' | 'imported' | 'user';
  /** the reason, shown with the requirement (e.g. "Type X board at the unit separation") */
  why?: string;
}

/** One approved line of a frozen estimate (prices as they were when frozen, with their evidence). */
export interface FrozenEstimateLine {
  itemKey: string;
  label: string;
  productId: string;
  offerId: string;
  productName: string;
  supplierName?: string;
  quantity: number;
  unit: string;
  packs: number | null;
  sellUnit: string;
  packPriceCents: number | null;
  extendedCents: number | null;
  priceSource?: string;
  observationId?: string;
  observedAt?: string;
}

/** The estimate as frozen by the user, kept to compare later price checks against. */
export interface FrozenEstimateRecord {
  frozenAt: string;
  zip?: string;
  totalCents: number | null;
  lines: Record<string, FrozenEstimateLine>;
}

export interface Design {
  schema: typeof SCHEMA_ID;
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  name: string;
  units: 'imperial' | 'metric';
  createdAt: string;
  updatedAt: string;
  levels: Level[];
  entities: Record<string, Entity>;
  /**
   * User tags for derived spaces, keyed by the space key (sorted member container ids
   * joined with '+'). A tag whose key no longer matches a space is kept but ignored.
   */
  spaces: Record<string, SpaceTag>;
  /** Unsourced placeholder allowances (ADR 0002) — never estimates. */
  allowances: AllowanceTable;
  /** Products chosen for components (C2). A selection whose entity was deleted is kept (orphaned). */
  selections?: Record<string, ProductSelection>;
  /** Products approved for takeoff items, keyed by item key (material matching). */
  materials?: Record<string, MaterialApproval>;
  /** Product requirements per takeoff item (material matching). */
  materialRequirements?: Record<string, MaterialRequirement>;
  /** Trade contractors' prices (quotes or the owner's estimates), keyed by id (contractors.ts). */
  contractors?: Record<string, import('./contractors.js').ContractorPrice>;
  /** Labour, equipment, fee and percentage rates of the project, keyed by id (rates.ts). */
  rates?: Record<string, import('./rates.js').RateLine>;
  /** The owner's budget, whole project and per cost category (estimate.ts). */
  budget?: import('./estimate.js').ProjectBudget;
  /** Saved estimate revisions, oldest first (estimate.ts). */
  estimateHistory?: import('./estimate.js').EstimateRevision[];
  /** Design alternatives kept to compare with this design, keyed by id (estimate.ts). */
  alternatives?: Record<string, import('./estimate.js').DesignAlternative>;
  /** The owner's ticks and notes on the construction checklist, keyed by task (checklist.ts). */
  checklist?: Record<string, import('./checklist.js').ChecklistMark>;
  /** Insulation design: layered systems per surface class (insulation.ts). */
  insulation?: import('./insulation.js').InsulationDesign;
  /** What was chosen against noise, with its test reports (acoustics.ts). */
  acoustics?: import('./acoustics.js').AcousticsDesign;
  /** Where the backing of something heavy on a wall or ceiling is designed, by its id, as a person entered it. */
  backing?: Record<string, string>;
  /** Structural reinforcement, connections and engineering documents (structure.ts). */
  structure?: import('./structure.js').StructureDesign;
  /** Waterproofing, sealing and corrosion protection (weatherproofing.ts). */
  weatherproofing?: import('./weatherproofing.js').WeatherproofingDesign;
  /** Roofing and drainage of the container roofs (roofing.ts). */
  roofing?: import('./roofing.js').RoofingDesign;
  /** Foundations and floor connections (foundation.ts). */
  foundation?: import('./foundation.js').FoundationDesign;
  /** Conditions at the building site, as entered (conditions.ts); never change quantities. */
  conditions?: import('./conditions.js').SiteConditions;
  /** The lot, its limits and what stands there (property.ts); never changes quantities. */
  property?: import('./property.js').Property;
  /** Documents of engineers, trades and makers (reviews.ts); never changes geometry, quantities or costs. */
  reviews?: import('./reviews.js').ReviewRecord[];
  /** Application, permit and issued documents as a person recorded them (permit.ts); changes nothing else. */
  permits?: import('./permit.js').PermitRecord[];
  /** Who leads the work and how long its tasks take (schedule.ts); never changes quantities or costs. */
  schedule?: import('./schedule.js').BuildSchedule;
  /** What is settled for each place where a service passes steel or floor, by the id of the crossing (crossings.ts); never changes quantities or costs. */
  crossings?: Record<string, import('./crossings.js').CrossingEntry>;
  /** Corrections applied to the design, oldest first (corrections.ts); never change quantities. */
  corrections?: import('./corrections.js').CorrectionRecord[];
  /** The frozen estimate of approved products (pricing update controls). */
  frozenEstimate?: FrozenEstimateRecord;
  /** Takeoff settings: parameter overrides, assembly choices, custom assemblies (T1). */
  takeoff?: TakeoffSettings;
  /** Saved walkthrough viewpoints and tours (3D directive §8); never change quantities. */
  walkthrough?: WalkthroughData;
  /** The site around the design: ground surface (realistic-renderer §8); never changes quantities. */
  site?: SiteSettings;
  /** The owner means some rooms to be reached by going outdoors (separate buildings, an outdoor stair); absent: not said. */
  outdoorRoutes?: true;
  /** Electric or gas (energy.ts); what is absent is undecided. */
  energy?: import('./energy.js').EnergyChoices;
  /** The kind of water heater (energy.ts); never against `energy.water`. */
  waterHeater?: import('./energy.js').WaterHeaterKind;
  /** Network and security, and solar, battery and backup, as entered (systems.ts); without them nobody has said. */
  network?: import('./systems.js').NetworkPlan;
  power?: import('./systems.js').PowerPlan;
  /** Climate, window, leak and price figures a person entered to compare heating (energy.ts). */
  energyFigures?: import('./energy.js').EnergyFigures;
  /** How far ducts and beams hang down, as entered (overhead.ts); without it nobody has said. */
  overhead?: import('./overhead.js').Overhead;
  /** Kinds of advice the owner has put aside for this project, by rule (`livable.…`). */
  quietAdvice?: string[];
  /** What was decided about single findings of the design check, by the name of the finding (issues.ts); never takes one away. */
  issues?: Record<string, import('./issues.js').IssueMark>;
  /** How the estimate is made: methods, level of finish, who does the work, overlaps settled (costing.ts). */
  costing?: import('./costing.js').Costing;
  /** How easy the home has to be to get about in (access.ts); without it: not looked at. */
  access?: import('./access.js').AccessGoal;
  /** How large the people are who live here (body.ts); without it: not looked at. */
  body?: import('./body.js').Body;
  /** Free floor the owner wants to use things (use-distances.ts); what is absent has the value of the program. */
  useDistances?: import('./use-distances.js').UseDistances;
  /** Where the steel has to stay whole, from an engineer or maker, with the source (steel-limits.ts); checked, never drawn. */
  steelLimits?: import('./steel-limits.js').SteelLimits;
  /** Rooms the owner wants near, joined or apart (room-relations.ts); checked, never drawn. */
  roomRelations?: import('./room-relations.js').RoomRelation[];
  /** How the owner wants boards cut (board-cutting.ts); what is absent has the value of the program. */
  boardCutting?: import('./board-cutting.js').BoardCutting;
  /** Calculations of the trades, as the owner recorded them (trade-records.ts); never change quantities. */
  tradeRecords?: import('./trade-records.js').TradeRecords;
  /** How things may be fixed to the containers (attachment-policy.ts); absent: no incidental penetrations. Never changes quantities. */
  attachmentPolicy?: import('./attachment-policy.js').AttachmentPolicy;
  /** What containers of each kind were offered for, with the work to make them ready (container-supply.ts); changes the estimate once a kind is chosen. */
  containerSupply?: import('./container-supply.js').ContainerSupply;
  /** What the owner asked for (intent.ts); never changes the drawing. */
  intent?: import('./intent.js').DesignIntent;
  /** Who lives here and how generous the rooms are to be (space-brief.ts); never changes the drawing. */
  space?: import('./space-brief.js').SpaceBrief;
  /** Where the design came from, e.g. imported legacy file version. */
  provenance?: { importedFrom?: string; importedAt?: string; notes?: string[] };
}

export const SPACE_USES: SpaceUse[] = [
  'unassigned',
  'living',
  'bedroom',
  'kitchen',
  'bathroom',
  'dining',
  'office',
  'utility',
  'storage',
  'circulation',
  'great',
  'laundry',
  'mechanical',
  'closet',
  'pantry',
  'guest',
  'mudroom',
  'multi',
];
/** what a room is called by its use alone, on a drawing or in a list */
export const spaceUseWord = (use: SpaceUse): string => ({ guest: 'Guest bedroom', mudroom: 'Mudroom', multi: 'Multi-purpose room' } as Partial<Record<SpaceUse, string>>)[use] ?? use[0]!.toUpperCase() + use.slice(1);
export const ROOM_SORTS: Readonly<Record<RoomSort, { use: SpaceUse; label: string }>> = {
  primary: { use: 'bedroom', label: 'Primary bedroom' },
  halfBath: { use: 'bathroom', label: 'Half bathroom' },
  family: { use: 'living', label: 'Family room' },
  theater: { use: 'living', label: 'Theater' },
  study: { use: 'office', label: 'Study' },
  entry: { use: 'circulation', label: 'Entry' },
  garage: { use: 'storage', label: 'Garage' },
};
export const isRoomSort = (x: unknown): x is RoomSort => typeof x === 'string' && Object.hasOwn(ROOM_SORTS, x);
/** what a room is called by what a person said it is */
export const roomWord = (tag: Pick<SpaceTag, 'use' | 'sort'>): string => (tag.sort ? ROOM_SORTS[tag.sort].label : spaceUseWord(tag.use));
/** a person said people sleep in it, behind a door */
export const isBedroomUse = (use: SpaceUse): boolean => use === 'bedroom' || use === 'guest';
