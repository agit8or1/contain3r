/**
 * Entity → 3D parts. Pure (no three.js), so the 2D/3D consistency of every element type can be
 * unit-tested exactly.
 *
 * A part is an oriented box in millimetres: plan centre (cx, cz) where cz is the plan y,
 * bottom height y0 above the level floor, size (sx along the local x axis, sy up, sz across),
 * and a rotation about the vertical axis. `rotY` follows three.js: a local +x axis ends up along
 * the plan direction (cos(-rotY), sin(-rotY)), i.e. rotY = -atan2(dy, dx).
 *
 * Heights that are drawing conventions only (not construction data) are named here:
 * - furniture sits FURNITURE_LIFT_MM above the container's external base to read as "on the floor";
 * - interior walls run from WALL_BASE_MM to WALL_TOP_GAP_MM below the level height.
 */
import { siteParts } from './site.js';
import {
  bifoldPanelCount,
  resolveDoor,
  DOOR_STYLES,
  type ResolvedDoor,
  CONTAINER_SPECS,
  FURNITURE_DEFS,
  OPENING_DEFS,
  OUTDOOR_DEFS,
  furnitureDims,
  stairRisers,
  type ContainerEntity,
  type JoinRemoval,
  type Design,
  type Entity,
  deviceDef,
  type HostedOpening,
  type OpeningEntity,
  type OutdoorEntity,
  type WallEntity,
} from '@contain3r/model/v4';
import { ASSUMED_BUILD, GUARD_HEIGHT_MM, POST_MM, entityRect, containerRect, interiorRect, joinCut, openingHost, openingNeighbour, openingPlacement, outdoorSupports, rampRuns, supportIndex, type FaceBuild, type OpeningPlacement, type Rect, type RampRuns, type SupportIndex, type Supports } from '@contain3r/geometry';
import { buildsOf } from './builds.js';
import { containerShell, faceOfNormal, shellDims, solidSegments, type Face, type FaceHole, type ShellPiece } from './shell.js';

export type Bucket = 'container' | 'frame' | 'lining' | 'floor' | 'ceiling' | 'trim' | 'door' | 'window' | 'wall' | 'furniture' | 'deck' | 'roof' | 'stair' | 'site' | 'paving' | 'fence' | 'device' | 'overhead';
export const BUCKETS: readonly Bucket[] = ['container', 'frame', 'lining', 'floor', 'ceiling', 'trim', 'door', 'window', 'wall', 'furniture', 'deck', 'roof', 'stair', 'site', 'paving', 'fence', 'device', 'overhead'];

export interface Part {
  bucket: Bucket;
  cx: number;
  cz: number;
  y0: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  color: number;
}
/** A part that needs its own geometry (pitched roofs). */
export interface GablePart {
  bucket: 'gable';
  cx: number;
  cz: number;
  y0: number;
  /** length along the ridge, span across it, rise */
  length: number;
  span: number;
  rise: number;
  /** true: the ridge runs along plan x */
  alongX: boolean;
  color: number;
}

export const FURNITURE_LIFT_MM = 60;
export const WALL_BASE_MM = 50;
export const WALL_TOP_GAP_MM = 150;
/** Depth of a free (unhosted) door or window box (drawing convention). */
export const OPENING_DEPTH_MM = 60;
/** Drawing thickness of decks and flat roofs (not a structural depth). */
export const DECK_DRAW_MM = 150;
export const ROOF_DRAW_MM = 200;
/** Door and window frame member (jamb, head, sill) and door leaf thickness (drawing values). */
export const JAMB_MM = 40;
export const LEAF_MM = 45;
export const GLASS_MM = 12;

export const COLORS = {
  container: 0x8fa8c8,
  containerHc: 0x5eadb8,
  containerCustom: 0x9ca3af,
  frame: 0x4b5563,
  casting: 0x374151,
  lining: 0xf1efe9,
  floor: 0xb08d57,
  ceiling: 0xfafaf9,
  roofPanel: 0x7b8794,
  trim: 0xf8fafc,
  door: 0x92400e,
  window: 0x9bd9f0,
  wall: 0xe7e5e4,
  deck: 0xa16207,
  stair: 0x78716c,
  roof: 0x475569,
  selected: 0xf97316,
  error: 0xdc2626,
} as const;

/**
 * What the parts of one entity depend on besides the entity: hosted openings (cut the host),
 * join partners (cut both shared walls), interior stairs (cut floors and ceilings), the floor and
 * ceiling under a point, which doors are open (a view state, never stored in the design) and the
 * level of detail.
 */
export interface PartsContext {
  hosted(hostId: string): readonly HostedOpening[];
  partners(containerId: string): readonly ContainerEntity[];
  /** openings in the walls of touching containers that go through the wall of this one as well */
  through?(containerId: string): readonly HostedOpening[];
  /** the container on the other side of an opening in a wall two containers share */
  leadsTo?(openingId: string): string | null;
  /** the partial removal of the join between two containers (absent: the whole shared wall) */
  removalsBetween?(aId: string, bId: string): readonly (JoinRemoval | undefined)[];
  /** plan rects of the interior stairs on a level */
  stairsOn(levelId: string): readonly Rect[];
  levelBelow(levelId: string): string | null;
  /** how far the finishes of a container stand inside its steel (absent: the assumed lining) */
  buildOf?(containerId: string): FaceBuild;
  /** posts and guards of a deck or roof; absent or empty when the levels are not known */
  supports?(e: OutdoorEntity): Supports;
  /** the share of the climb a run of a ramp makes, and that a landing between two runs stands at */
  climb?(e: OutdoorEntity): { from: number; to: number };
  /** floor top and ceiling (above the level floor) of the container interior at a point, or null */
  floorAt(levelId: string, x: number, y: number): { floor: number; ceiling: number } | null;
  openDoors: ReadonlySet<string>;
  /**
   * How far a door (or a container's cargo doors) is open, 0 shut … 1 open: a view state for the
   * opening animation. Absent: 1 for the ids in `openDoors`, else 0 (collision always uses that).
   */
  doorAmount?(id: string): number;
  detail: 'full' | 'simple';
}

/** How far a door is open in this context (0 … 1). */
export function doorAmountOf(ctx: PartsContext, id: string): number {
  const t = ctx.doorAmount ? ctx.doorAmount(id) : ctx.openDoors.has(id) ? 1 : 0;
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

export const isInteriorStair = (e: Entity): e is OutdoorEntity => e.kind === 'outdoor' && e.type === 'stairsInterior';

/** Indices for parts, built lazily from the design (one pass per index). */
export function partsContext(
  doc: Pick<Design, 'entities'> & Partial<Pick<Design, 'levels' | 'insulation'>>,
  opts: { openDoors?: ReadonlySet<string>; doorAmount?: (id: string) => number; detail?: 'full' | 'simple' } = {},
): PartsContext {
  let hosted: Map<string, HostedOpening[]> | null = null;
  let joins: Map<string, ContainerEntity[]> | null = null;
  let shared: { through: Map<string, HostedOpening[]>; leads: Map<string, string> } | null = null;
  const removals = new Map<string, (JoinRemoval | undefined)[]>();
  let stairs: Map<string, Rect[]> | null = null;
  let boxes: Map<string, ContainerEntity[]> | null = null;
  const order = (doc.levels ?? []).map((l) => l.id);
  let held: SupportIndex | null = null;
  let climbs: RampRuns | null = null;
  let faces: ((id: string) => FaceBuild) | null = null;
  const buildOf = (id: string) => (faces ??= buildsOf(doc))(id);
  const build = () => {
    hosted = new Map();
    joins = new Map();
    removals.clear();
    stairs = new Map();
    boxes = new Map();
    for (const id in doc.entities) {
      const e = doc.entities[id]!;
      if (e.kind === 'opening' && e.hostId) {
        const a = hosted.get(e.hostId);
        if (a) a.push(e);
        else hosted.set(e.hostId, [e]);
      } else if (e.kind === 'join') {
        const a = doc.entities[e.a];
        const b = doc.entities[e.b];
        if (a?.kind !== 'container' || b?.kind !== 'container' || !joinCut(a, b, e)) continue;
        // several removals in one shared wall: one partner, a list of removals (undefined = whole wall)
        for (const [x, y] of [
          [a, b],
          [b, a],
        ] as const) {
          const k = `${x.id}|${y.id}`;
          const r = removals.get(k);
          if (r) r.push(e.removal);
          else {
            removals.set(k, [e.removal]);
            const l = joins.get(x.id);
            if (l) l.push(y);
            else joins.set(x.id, [y]);
          }
        }
      } else if (isInteriorStair(e)) {
        const r = entityRect(doc, e);
        if (!r) continue;
        const l = stairs.get(e.levelId);
        if (l) l.push(r);
        else stairs.set(e.levelId, [r]);
      } else if (e.kind === 'container') {
        const l = boxes.get(e.levelId);
        if (l) l.push(e);
        else boxes.set(e.levelId, [e]);
      }
    }
  };
  const passages = () => {
    if (shared) return shared;
    shared = { through: new Map(), leads: new Map() };
    if (!hosted) build();
    for (const list of boxes!.values())
      for (const c of list)
        for (const o of hosted!.get(c.id) ?? []) {
          const n = openingNeighbour(o, c, list);
          if (!n) continue;
          shared.leads.set(o.id, n.id);
          shared.through.set(n.id, [...(shared.through.get(n.id) ?? []), o]);
        }
    return shared;
  };
  return {
    buildOf,
    through: (id) => passages().through.get(id) ?? [],
    leadsTo: (id) => passages().leads.get(id) ?? null,
    hosted: (id) => (hosted ?? (build(), hosted!)).get(id) ?? [],
    partners: (id) => (joins ?? (build(), joins!)).get(id) ?? [],
    removalsBetween: (a, b) => (joins ?? build(), removals.get(`${a}|${b}`) ?? []),
    stairsOn: (lid) => (stairs ?? (build(), stairs!)).get(lid) ?? [],
    levelBelow: (lid) => {
      const i = order.indexOf(lid);
      return i > 0 ? order[i - 1]! : null;
    },
    supports: (e) => (doc.levels ? outdoorSupports(doc, e, (held ??= supportIndex({ entities: doc.entities, levels: doc.levels }))) : { posts: [], guards: [] }),
    climb: (e) => {
      climbs ??= rampRuns({ entities: doc.entities, levels: doc.levels ?? [] });
      const run = climbs.ramps.flat().find((r) => r.e.id === e.id);
      return run ? { from: run.from, to: run.to } : { from: 0, to: climbs.landings.get(e.id) ?? 1 };
    },
    floorAt: (lid, x, y) => {
      for (const c of (boxes ?? (build(), boxes!)).get(lid) ?? []) {
        const r = interiorRect(c);
        if (x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY) {
          const s = shellDims(c, buildOf(c.id));
          return { floor: s.floorTopMm, ceiling: s.ceilingMm };
        }
      }
      // over the line where containers are joined the floor goes on from one to the other
      for (const c of boxes!.get(lid) ?? []) {
        const r = containerRect(c);
        if (x < r.minX || x > r.maxX || y < r.minY || y > r.maxY || !(joins ?? (build(), joins!)).get(c.id)?.length) continue;
        const s = shellDims(c, buildOf(c.id));
        return { floor: s.floorTopMm, ceiling: s.ceilingMm };
      }
      return null;
    },
    openDoors: opts.openDoors ?? new Set(),
    ...(opts.doorAmount ? { doorAmount: opts.doorAmount } : {}),
    detail: opts.detail ?? 'full',
  };
}

/** Posts, and guards of a top rail, two bars and short posts, as boxes. */
function supportParts(s: Supports | undefined): Part[] {
  if (!s) return [];
  const box = (cx: number, cz: number, y0: number, sx: number, sy: number, sz: number): Part => ({ bucket: 'deck', cx, cz, y0, sx, sy, sz, rotY: 0, color: COLORS.deck });
  const out = s.posts.map((p) => box(p.x, p.y, p.y0, POST_MM, p.y1 - p.y0, POST_MM));
  for (const g of s.guards) {
    const alongX = g.y1 === g.y2;
    const len = Math.abs(alongX ? g.x2 - g.x1 : g.y2 - g.y1);
    const [mx, my] = [(g.x1 + g.x2) / 2, (g.y1 + g.y2) / 2];
    const top = DECK_DRAW_MM + g.heightMm;
    const k = g.heightMm / GUARD_HEIGHT_MM;
    for (const [y0, h, t] of [[top - 50, 50, 80], [top - 400 * k, 40, 30], [top - 750 * k, 40, 30]] as const) out.push(box(mx, my, y0, alongX ? len : t, h, alongX ? t : len));
    const bays = Math.max(1, Math.ceil(len / 1800));
    for (let i = 0; i <= bays; i++) {
      const at = -len / 2 + 35 + ((len - 70) * i) / bays;
      out.push(box(mx + (alongX ? at : 0), my + (alongX ? 0 : at), DECK_DRAW_MM, 70, g.heightMm - 50, 70));
    }
  }
  return out;
}

const PIECE_BUCKET: Record<ShellPiece, Bucket> = {
  steel: 'container',
  frame: 'frame',
  casting: 'frame',
  lining: 'lining',
  floor: 'floor',
  ceiling: 'ceiling',
  roof: 'roof',
};

function boxPart(bucket: Bucket, color: number, minX: number, maxX: number, minY: number, maxY: number, y0: number, y1: number): Part {
  return { bucket, cx: (minX + maxX) / 2, cz: (minY + maxY) / 2, y0, sx: maxX - minX, sy: y1 - y0, sz: maxY - minY, rotY: 0, color };
}

/** Heights of an opening above the level floor, given the floor it stands on. */
function openingHeights(o: OpeningEntity, floor: number, top: number): { y0: number; y1: number } {
  const y0 = floor + o.sillMm;
  return { y0, y1: Math.min(top, y0 + o.heightMm) };
}

/** Wall holes of a container from its hosted openings. */
function containerOpeningHoles(doc: Pick<Design, 'entities'>, c: ContainerEntity, ctx: PartsContext): Partial<Record<Face, FaceHole[]>> {
  const out: Partial<Record<Face, FaceHole[]>> = {};
  const s = shellDims(c, ctx.buildOf?.(c.id));
  for (const o of ctx.hosted(c.id)) {
    const p = openingPlacement(o, c);
    if (!p) continue;
    const face = faceOfNormal(p.normal);
    const along = face === 'minY' || face === 'maxY' ? p.center.x : p.center.y;
    const { y0, y1 } = openingHeights(o, s.floorTopMm, s.interiorTopMm);
    (out[face] ??= []).push({ a: along - o.widthMm / 2, b: along + o.widthMm / 2, y0, y1 });
  }
  // a door in the wall two containers share goes through the wall of both
  for (const o of ctx.through?.(c.id) ?? []) {
    const host = doc.entities[o.hostId];
    const p = host?.kind === 'container' ? openingPlacement(o, host) : null;
    if (!p) continue;
    const face = faceOfNormal({ x: -p.normal.x, y: -p.normal.y });
    const along = face === 'minY' || face === 'maxY' ? p.center.x : p.center.y;
    const { y0, y1 } = openingHeights(o, s.floorTopMm, s.interiorTopMm);
    (out[face] ??= []).push({ a: along - o.widthMm / 2, b: along + o.widthMm / 2, y0, y1 });
  }
  return out;
}

/** Floor and top of an interior wall: on the container floor when it stands inside one. */
function wallSpan(w: WallEntity, levelHeightMm: number, ctx: PartsContext): { base: number; top: number } {
  const f = ctx.floorAt(w.levelId, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2);
  return f ? { base: f.floor, top: f.ceiling } : { base: WALL_BASE_MM, top: Math.max(WALL_BASE_MM + 100, levelHeightMm - WALL_TOP_GAP_MM) };
}

/** A box in an opening's frame: along the wall from its centre, across from its reference line. */
export function framePart(p: OpeningPlacement, bucket: Bucket, color: number, a0: number, a1: number, n0: number, n1: number, y0: number, y1: number): Part {
  const am = (a0 + a1) / 2;
  const nm = (n0 + n1) / 2;
  return {
    bucket,
    cx: p.center.x + p.dir.x * am + p.normal.x * nm,
    cz: p.center.y + p.dir.y * am + p.normal.y * nm,
    y0,
    sx: Math.abs(a1 - a0),
    sy: y1 - y0,
    sz: Math.abs(n1 - n0),
    rotY: -Math.atan2(p.dir.y, p.dir.x),
    color,
  };
}

/** Where an opening's frame and leaves are, in its frame (a along the wall, n across it). */
export interface OpeningLayout {
  /** n0 = inner face … n1 = outer face (container openings: n1 = the external face) */
  n0: number;
  n1: number;
  y0: number;
  y1: number;
  /** jamb member, half width, leaf top, the across-wall middle */
  J: number;
  a: number;
  b: number;
  mid: number;
  leafTop: number;
  /** the face door leaves swing out of, and towards which side (+1 = +normal) */
  face: number;
  swing: 1 | -1;
  /** fully open (the collision state) */
  open: boolean;
  /** how far open, 0 … 1 (animation; `open` ⇔ amount 1) */
  amount: number;
  /** hinged leaves: hinge position along the wall, which way the leaf runs from it, width */
  leaves: { hingeA: number; towards: 1 | -1; width: number }[];
  /** host is a container (exterior wall) */
  exterior: boolean;
  /** the door's options with type defaults (null for windows) */
  door: ResolvedDoor | null;
  /** leaf colour (door options), as a number */
  leafColor: number;
}

/** Layout of a hosted opening (shared by its parts and its drawn hardware, detail.ts). */
export function openingLayout(o: OpeningEntity, p: OpeningPlacement, host: ContainerEntity | WallEntity, levelHeightMm: number, ctx: PartsContext): OpeningLayout {
  let n0: number;
  let n1: number;
  let floor: number;
  let top: number;
  let swing: 1 | -1; // doors swing towards +normal (wall openings: the 'side' face) or into the box
  if (host.kind === 'container') {
    const build = ctx.buildOf?.(host.id) ?? ASSUMED_BUILD;
    const s = shellDims(host, build);
    const face = faceOfNormal(p.normal);
    const depth = (face === 'minY' ? s.interior.minY - s.external.minY : face === 'maxY' ? s.external.maxY - s.interior.maxY : face === 'minX' ? s.interior.minX - s.external.minX : s.external.maxX - s.interior.maxX) + build[face];
    n0 = -depth;
    n1 = 0;
    floor = s.floorTopMm;
    top = s.interiorTopMm;
    swing = -1;
  } else {
    const span = wallSpan(host, levelHeightMm, ctx);
    n0 = -host.thicknessMm / 2;
    n1 = host.thicknessMm / 2;
    floor = span.base;
    top = span.top;
    swing = 1;
  }
  const { y0, y1 } = openingHeights(o, floor, top);
  const w = o.widthMm;
  const a = -w / 2;
  const b = w / 2;
  const J = Math.min(JAMB_MM, w / 6);
  const clear = w - 2 * J;
  const door = resolveDoor(o);
  const leaves: OpeningLayout['leaves'] =
    door?.operation === 'double-swing'
      ? [
          { hingeA: a + J, towards: 1, width: clear / 2 },
          { hingeA: b - J, towards: -1, width: clear / 2 },
        ]
      : door?.operation === 'swing'
        ? [door.hinge === 'end' ? { hingeA: b - J, towards: -1, width: clear } : { hingeA: a + J, towards: 1, width: clear }]
        : [];
  const amount = doorAmountOf(ctx, o.id);
  const leafColor = door ? parseInt(door.color.slice(1), 16) : COLORS.door;
  return { n0, n1, y0, y1, J, a, b, mid: (n0 + n1) / 2, leafTop: y1 - J, face: swing === 1 ? n1 : n0, swing, open: amount >= 1, amount, leaves, exterior: host.kind === 'container', door, leafColor };
}

/** A part turned about the vertical axis through plan point (px, pz) by φ (counter-clockwise in plan x, y). */
export function turnPart<T extends Part>(p: T, px: number, pz: number, phi: number): T {
  if (!phi) return p;
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const dx = p.cx - px;
  const dz = p.cz - pz;
  return { ...p, cx: px + dx * c - dz * s, cz: pz + dx * s + dz * c, rotY: p.rotY - phi };
}

/** Signed plan angle (±π/2 for perpendicular vectors) that turns direction u onto direction v. */
export function planAngle(ux: number, uy: number, vx: number, vy: number): number {
  return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
}

/**
 * Where a piece of a shut hinged leaf is when the leaf is `t` open (0 … 1): the leaf moves from
 * the middle of the wall to its swing face while it turns about the hinge (on that face) by up to
 * 90°, so at t = 1 it stands where the open leaf does. Pieces are given in their shut position.
 */
export function swingLeafPart<T extends Part>(part: T, p: OpeningPlacement, L: Pick<OpeningLayout, 'face' | 'swing' | 'mid'>, leaf: OpeningLayout['leaves'][number], t: number): T {
  if (t <= 0) return part;
  const dn = t * (L.face - (L.swing * LEAF_MM) / 2 - L.mid);
  const moved = { ...part, cx: part.cx + p.normal.x * dn, cz: part.cz + p.normal.y * dn };
  const px = p.center.x + p.dir.x * leaf.hingeA + p.normal.x * L.face;
  const pz = p.center.y + p.dir.y * leaf.hingeA + p.normal.y * L.face;
  const phi = planAngle(p.dir.x * leaf.towards, p.dir.y * leaf.towards, p.normal.x * L.swing, p.normal.y * L.swing) * Math.min(1, t);
  return turnPart(moved, px, pz, phi);
}

/** Start (along the wall) of a sliding door's moving panel: shut at the far jamb, open over the fixed one. */
export function slidingPanelAt(L: Pick<OpeningLayout, 'a' | 'b' | 'J' | 'amount'>, half: number): number {
  const shut = L.b - L.J - half;
  const open = L.a + L.J;
  return L.amount >= 1 ? open : shut + (open - shut) * L.amount;
}

/** Barn door: panel overlap past each jamb, and its stand-off from the wall face (drawing values). */
export const BARN_OVERLAP_MM = 50.8;
export const BARN_STANDOFF_MM = 25;
/** Pocket door: how much of the leaf stays out of the pocket when open (the pull edge). */
export const POCKET_EXPOSED_MM = 60;
/** Bifold panels fold out to this angle when fully open. */
export const BIFOLD_OPEN_RAD = (80 * Math.PI) / 180;

/** Along-wall shift of a pocket or barn leaf at `amount` open (negative: towards the start). */
export function slideShift(L: Pick<OpeningLayout, 'a' | 'b' | 'J' | 'amount' | 'door'>): number {
  const clear = L.b - L.a - 2 * L.J;
  const full = L.door?.operation === 'barn' ? clear + BARN_OVERLAP_MM : clear - POCKET_EXPOSED_MM;
  const t = Math.min(1, Math.max(0, L.amount));
  return (L.door?.hinge === 'end' ? 1 : -1) * full * t;
}

/** A box in the opening's frame: `d` is its length direction in (along, across) and (ca, cn) its centre. */
export function orientedPart(p: OpeningPlacement, bucket: Bucket, color: number, ca: number, cn: number, d: { a: number; n: number }, length: number, thick: number, y0: number, y1: number): Part {
  const dx = p.dir.x * d.a + p.normal.x * d.n;
  const dy = p.dir.y * d.a + p.normal.y * d.n;
  return { bucket, cx: p.center.x + p.dir.x * ca + p.normal.x * cn, cz: p.center.y + p.dir.y * ca + p.normal.y * cn, y0, sx: length, sy: y1 - y0, sz: thick, rotY: -Math.atan2(dy, dx), color };
}

/**
 * Bifold panels: pairs hinged at a jamb (one pair from the hinge side, or a pair from each jamb
 * when there are four), each pair folding out of the swing face as the door opens. Returns each
 * panel's centre (along, across), length direction and width.
 */
export function bifoldPanels(L: Pick<OpeningLayout, 'a' | 'b' | 'J' | 'mid' | 'swing' | 'amount' | 'door'>): { ca: number; cn: number; d: { a: number; n: number }; width: number }[] {
  const clear = L.b - L.a - 2 * L.J;
  const n = bifoldPanelCount(L.b - L.a);
  const pw = clear / n;
  const th = BIFOLD_OPEN_RAD * Math.min(1, Math.max(0, L.amount));
  const pairs: { s: number; t: 1 | -1 }[] = n === 4 ? [{ s: L.a + L.J, t: 1 }, { s: L.b - L.J, t: -1 }] : [L.door?.hinge === 'end' ? { s: L.b - L.J, t: -1 } : { s: L.a + L.J, t: 1 }];
  const out: ReturnType<typeof bifoldPanels> = [];
  for (const { s, t } of pairs) {
    const d1 = { a: t * Math.cos(th), n: L.swing * Math.sin(th) };
    const d2 = { a: t * Math.cos(th), n: -L.swing * Math.sin(th) };
    out.push({ ca: s + (d1.a * pw) / 2, cn: L.mid + (d1.n * pw) / 2, d: d1, width: pw });
    out.push({ ca: s + d1.a * pw + (d2.a * pw) / 2, cn: L.mid + d1.n * pw + (d2.n * pw) / 2, d: d2, width: pw });
  }
  return out;
}

/** Stile and rail width round the glass of a glazed leaf (drawing value). */
export const GLAZED_STILE_MM = 110;

/**
 * Pieces of a leaf in its shut position, spanning l0 … l1 along the wall and lo … hi high: one
 * solid slab, or for glazed styles stiles, rails (and a lower panel) round a pane.
 */
export function leafPieces(p: OpeningPlacement, L: Pick<OpeningLayout, 'mid' | 'door' | 'leafColor'>, l0: number, l1: number, lo: number, hi: number, nc = L.mid, thick = LEAF_MM): Part[] {
  const glass = L.door ? DOOR_STYLES[L.door.style].glass : 'none';
  const n0 = nc - thick / 2;
  const n1 = nc + thick / 2;
  const slab = (a0: number, a1: number, y0: number, y1: number) => framePart(p, 'door', L.leafColor, a0, a1, n0, n1, y0, y1);
  const S = Math.min(GLAZED_STILE_MM, (l1 - l0) / 4);
  if (glass === 'none' || l1 - l0 < 4 * S) return [slab(l0, l1, lo, hi)];
  const g0 = glass === 'half' ? lo + (hi - lo) * 0.5 : lo + S * 2;
  return [
    slab(l0, l0 + S, lo, hi),
    slab(l1 - S, l1, lo, hi),
    slab(l0 + S, l1 - S, hi - S, hi),
    slab(l0 + S, l1 - S, lo, g0),
    framePart(p, 'window', COLORS.window, l0 + S, l1 - S, nc - GLASS_MM / 2, nc + GLASS_MM / 2, g0, hi - S),
  ];
}

/** Frame, leaves and glass of a hosted opening. */
function openingParts(o: OpeningEntity, p: OpeningPlacement, host: ContainerEntity | WallEntity, levelHeightMm: number, ctx: PartsContext): Part[] {
  const def = OPENING_DEFS[o.type];
  const L = openingLayout(o, p, host, levelHeightMm, ctx);
  const { n0, n1, y0, y1, J, a, b, mid, leafTop, face, swing, open, amount } = L;
  const out: Part[] = [
    framePart(p, 'trim', COLORS.trim, a, a + J, n0, n1, y0, y1),
    framePart(p, 'trim', COLORS.trim, b - J, b, n0, n1, y0, y1),
    framePart(p, 'trim', COLORS.trim, a + J, b - J, n0, n1, y1 - J, y1),
  ];
  if (def.kind === 'window') {
    out.push(framePart(p, 'trim', COLORS.trim, a + J, b - J, n0 - 20, n1, y0, y0 + J));
    out.push(framePart(p, 'window', COLORS.window, a + J, b - J, mid - GLASS_MM / 2, mid + GLASS_MM / 2, y0 + J, leafTop));
    return out;
  }
  if (!L.door) return out; // a cut-out: nothing hung in it
  const glazed = L.door ? DOOR_STYLES[L.door.style].glass !== 'none' : false;
  const leaf = (l: OpeningLayout['leaves'][number]): Part[] => {
    const { hingeA: hingeAt, towards, width } = l;
    const s0 = towards === 1 ? hingeAt : hingeAt - width;
    // glazed leaves: every piece turned with the leaf (at t = 1 it stands where the open leaf does)
    if (glazed) return leafPieces(p, L, s0, s0 + width, y0, leafTop).map((q) => swingLeafPart(q, p, L, l, open ? 1 : amount));
    if (!open) {
      // part way open (animation): the shut leaf turned about its hinge
      return [swingLeafPart(framePart(p, 'door', L.leafColor, s0, s0 + width, mid - LEAF_MM / 2, mid + LEAF_MM / 2, y0, leafTop), p, L, l, amount)];
    }
    // open 90°: the leaf stands across the wall at its hinge, out of the swing face
    const l0 = towards === 1 ? hingeAt : hingeAt - LEAF_MM;
    return [framePart(p, 'door', L.leafColor, l0, l0 + LEAF_MM, face, face + swing * width, y0, leafTop)];
  };
  const clear = o.widthMm - 2 * J;
  if (o.type === 'slidingDoor') {
    // two glazed panels overlapping by 50 mm; open: the second slides behind the first
    const half = (clear + 50) / 2;
    const g = (x0: number, off: number) => framePart(p, 'window', COLORS.window, x0, x0 + half, mid + off - GLASS_MM / 2, mid + off + GLASS_MM / 2, y0, leafTop);
    out.push(g(a + J, -30), g(slidingPanelAt(L, half), 30));
    out.push(framePart(p, 'trim', COLORS.trim, a + J, b - J, n0 + 4, n1 - 4, y0, y0 + 15)); // a little inside the rail it lies on
    return out;
  }
  const op = L.door?.operation;
  if (op === 'pocket') {
    // one leaf in the wall's middle, sliding into the pocket on the hinge side
    const dx = slideShift(L);
    out.push(...leafPieces(p, L, a + J + dx, b - J + dx, y0, leafTop));
    return out;
  }
  if (op === 'barn') {
    // a leaf hung on the swing face, past both jambs, sliding along the face on a track
    const dx = slideShift(L);
    const nc = face + swing * (BARN_STANDOFF_MM + LEAF_MM / 2);
    out.push(...leafPieces(p, L, a + J - BARN_OVERLAP_MM + dx, b - J + BARN_OVERLAP_MM + dx, y0 + 10, y1 + BARN_OVERLAP_MM, nc));
    return out;
  }
  if (op === 'bifold') {
    for (const q of bifoldPanels(L)) out.push(orientedPart(p, 'door', L.leafColor, q.ca, q.cn, q.d, q.width - 4, LEAF_MM * 0.7, y0 + 10, leafTop));
    return out;
  }
  for (const l of L.leaves) out.push(...leaf(l));
  return out;
}

/** Parts of one entity. `levelHeightMm` is the floor-to-floor height of the entity's level. */
const holds = (r: Rect, x: number, y: number) => x > r.minX && x < r.maxX && y > r.minY && y < r.maxY;
/** The container a point is in on a level, if any. */
/** the containers of a design with their outlines; a design is never changed in place */
const containersOf = new WeakMap<Design['entities'], (readonly [ContainerEntity, Rect])[]>();
function containerAt(doc: Pick<Design, 'entities'>, levelId: string, x: number, y: number): ContainerEntity | null {
  let all = containersOf.get(doc.entities);
  if (!all) containersOf.set(doc.entities, (all = Object.values(doc.entities).flatMap((e) => (e.kind === 'container' ? [[e, entityRect(doc, e)!] as const] : []))));
  for (const [e, r] of all) if (e.levelId === levelId && holds(r, x, y)) return e;
  return null;
}
/**
 * Where along its length an interior wall is drawn. Walls are placed to the outside line of a
 * container; built, they stop at the lining, so an end at an outside face is drawn up to the
 * lining's middle and never through the steel. Ends at another container are left alone.
 */
function wallEnds(doc: Pick<Design, 'entities'>, w: WallEntity, len: number, ux: number, uy: number, ctx: PartsContext): [number, number] {
  const trim = (x: number, y: number, dx: number, dy: number) => {
    // on the seam of two containers the wall is in neither: either one's lining ends it
    const near = (t: number) => [0, 3, -3].map((s) => containerAt(doc, w.levelId, x + dx * t - dy * s, y + dy * t + dx * s)).find((q) => q) ?? null;
    const c = near(2);
    const seam = !containerAt(doc, w.levelId, x + dx * 2, y + dy * 2);
    if (!c) return 0;
    // up to another container: as it is, but between two posts its end stays behind theirs
    if (near(-100)) return seam && len > 100 ? 4 : 0;
    const i = interiorRect(c);
    const l = shellDims(c, ctx.buildOf?.(c.id)).clear;
    const inner = { minX: (i.minX + l.minX) / 2, minY: (i.minY + l.minY) / 2, maxX: (i.maxX + l.maxX) / 2, maxY: (i.maxY + l.maxY) / 2 };
    // along an outside wall rather than up to it: nothing to trim
    const m = { x: (inner.minX + inner.maxX) / 2, y: (inner.minY + inner.maxY) / 2 };
    for (let t = 0; t <= 200 && t < len / 2; t += 2) if (holds(inner, seam && dx === 0 ? m.x : x + dx * t, seam && dy === 0 ? m.y : y + dy * t)) return t;
    return 0;
  };
  return [trim(w.x1, w.y1, ux, uy), len - trim(w.x2, w.y2, -ux, -uy)];
}
/** devices that belong outside */
const OUTSIDE_DEVICES: ReadonlySet<string> = new Set(['outletOutdoor', 'lightOutdoor', 'heatPump', 'generator']);
/** free-standing or hanging units, seen by their own shape and shade */
const NO_EDGE: ReadonlySet<string> = new Set(['heatPump', 'generator', 'rangeHood', 'pendant']);
/** the edge of a device deeper than this is only a line, this deep */
const THICK = 45;
const EDGE_LINE = 14;
const EDGE_DARK = 0x0f172a;
const EDGE_LIGHT = 0xf8fafc;
/** Relative luminance of a colour, 0 (black) to 1 (white). */
export function luminance(c: number): number {
  const [r, g, b] = [c >> 16, (c >> 8) & 255, c & 255].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/**
 * The edge of a light device is dark and that of a dark one light; one of a middle grey has both, from the inside out.
 * Whatever colour the wall has, something of the device stands out from it.
 */
export const deviceEdges = (body: number): readonly number[] => (luminance(body) > 0.4 ? [EDGE_DARK] : luminance(body) < 0.08 ? [EDGE_LIGHT] : [EDGE_LIGHT, EDGE_DARK]);
/**
 * A narrow edge round a device (owner request 2026-12-29: "outlets/switches/etc dont always show when they are same
 * color of walls"). It is shallower than the device, so that no two faces lie in one plane. On a thick
 * device it is a line where the device meets the wall or the ceiling, not a band round it. `q`: turned a quarter.
 */
function deviceEdge(type: string, b: Part, q: boolean, rot: number): Part[] {
  if (NO_EDGE.has(type)) return [];
  const [fx, fz] = frontOf(rot);
  return deviceEdges(b.color).map((color, k) => {
    // each one farther out is shallower than the one inside it
    const low = 0.4 + 0.2 * k;
    if (b.bucket === 'overhead') {
      const high = Math.min(b.sy * (1 - low) - 1 - k, EDGE_LINE - 4 * k);
      return { ...b, sx: b.sx + 24 * (k + 1), sz: b.sz + 24 * (k + 1), y0: b.y0 + b.sy - 1 - k - high, sy: high, color };
    }
    const wide = (Math.max(b.sx, b.sz, b.sy) > 200 ? 12 : 7) * (k + 1);
    const deep = 0.6 - 0.2 * k;
    const depth = q ? b.sx : b.sz;
    if (depth > THICK) {
      const line = EDGE_LINE - 4 * k;
      const back = depth / 2 - 4 - 2 * k - line / 2;
      return { ...b, cx: b.cx - fx * back, cz: b.cz - fz * back, sx: q ? line : b.sx + 2 * wide, sz: q ? b.sz + 2 * wide : line, y0: b.y0 - wide, sy: b.sy + 2 * wide, color };
    }
    return { ...b, sx: q ? b.sx * deep : b.sx + 2 * wide, sz: q ? b.sz + 2 * wide : b.sz * deep, y0: b.y0 - wide, sy: b.sy + 2 * wide, color };
  });
}
/** What is on the front of a plate: [across from its middle, up from its middle, width, height] as shares of the plate, and the colour. */
const FACES: Readonly<Record<string, readonly (readonly [number, number, number, number, number])[]>> = {
  outlet: [[0, 0.21, 0.5, 0.26, 0x475569], [0, -0.21, 0.5, 0.26, 0x475569]],
  switch: [[0, 0, 0.46, 0.56, 0x94a3b8]],
  dimmer: [[-0.12, 0, 0.3, 0.56, 0x94a3b8], [0.22, 0, 0.1, 0.56, 0x475569]],
  network: [[0, 0, 0.3, 0.18, 0x475569]],
  thermostat: [[0, 0.08, 0.7, 0.45, 0x334155]],
  outlet240: [[0, 0, 0.55, 0.55, 0xcbd5e1]],
  miniSplit: [[0, -0.36, 0.86, 0.1, 0x64748b]],
};
const FACE_OF: Readonly<Record<string, string>> = { outlet: 'outlet', outletGfci: 'outlet', outletFloor: 'outlet', outletAppliance: 'outlet', outletRange: 'outlet240', outletDryer: 'outlet240', switch: 'switch', switch3: 'switch', dimmer: 'dimmer', network: 'network', thermostat: 'thermostat', miniSplit: 'miniSplit' };
function deviceFace(type: string, b: Part, rot: number): Part[] {
  const [fx, fz] = frontOf(rot);
  const across = fx ? b.sz : b.sx;
  const deep = fx ? b.sx : b.sz;
  return (FACES[FACE_OF[type] ?? ''] ?? []).map(([u, v, w, h, color]) => ({
    ...b, color, cx: b.cx + fx * (deep / 2) + (fx ? 0 : u * across), cz: b.cz + fz * (deep / 2) + (fx ? u * across : 0),
    y0: b.y0 + b.sy * (0.5 + v - h / 2), sy: b.sy * h, sx: fx ? 6 : w * across, sz: fx ? w * across : 6,
  }));
}
/** An indoor wall device that would stick out through the steel is drawn on the lining it is fixed to. */
function deviceSpot(doc: Pick<Design, 'entities'>, e: { type: string; levelId: string; cx: number; cy: number; rot: number }, sx: number, sz: number, y: number, ctx: PartsContext): { cx: number; cz: number } {
  const at = { cx: e.cx, cz: e.cy };
  if (OUTSIDE_DEVICES.has(e.type)) return at;
  if (e.type === 'outletFloor') {
    // the outlet of an island: on the side of the island it faces, not inside it
    const [fx, fz] = frontOf(e.rot);
    for (const f of Object.values(doc.entities)) {
      if (f.kind !== 'furniture' || f.levelId !== e.levelId) continue;
      const q = f.rot === 90 || f.rot === 270;
      const size = furnitureDims(f);
      const [hx, hz] = q ? [size.widthMm / 2, size.lengthMm / 2] : [size.lengthMm / 2, size.widthMm / 2];
      if (Math.abs(e.cx - f.cx) > hx || Math.abs(e.cy - f.cy) > hz) continue;
      return fx ? { cx: f.cx + fx * (hx + sx / 2), cz: e.cy } : { cx: e.cx, cz: f.cy + fz * (hz + sz / 2) };
    }
    return at;
  }
  const c = containerAt(doc, e.levelId, e.cx, e.cy);
  if (!c) return at;
  const [i, l] = [interiorRect(c), shellDims(c, ctx.buildOf?.(c.id)).clear];
  const open = (x: number, y: number) => containerAt(doc, e.levelId, x, y) !== null;
  if (e.cx - sx / 2 < i.minX && !open(i.minX - 200, e.cy)) at.cx = l.minX + sx / 2;
  else if (e.cx + sx / 2 > i.maxX && !open(i.maxX + 200, e.cy)) at.cx = l.maxX - sx / 2;
  if (e.cy - sz / 2 < i.minY && !open(e.cx, i.minY - 200)) at.cz = l.minY + sz / 2;
  else if (e.cy + sz / 2 > i.maxY && !open(e.cx, i.maxY + 200)) at.cz = l.maxY - sz / 2;
  // a wall that was kept between two joined containers: its lining is there although there is a room behind it
  const [fx, fz] = frontOf(e.rot);
  const [x, z] = [at.cx + fx * (sx / 2), at.cz + fz * (sz / 2)];
  for (const p of liningOf(doc, c, ctx)) {
    if (x <= p.cx - p.sx / 2 || x >= p.cx + p.sx / 2 || z <= p.cz - p.sz / 2 || z >= p.cz + p.sz / 2 || y <= p.y0 || y >= p.y0 + p.sy) continue;
    // a lining across the device, not one it stands beside
    if ((fx ? p.sx : p.sz) > 200) continue;
    if (fx) at.cx = p.cx + fx * (p.sx / 2 + sx / 2);
    else at.cz = p.cz + fz * (p.sz / 2 + sz / 2);
    break;
  }
  return at;
}
/** Which way a wall device faces, as furniture: 0 faces plan north. */
const frontOf = (rot: number): readonly [number, number] => (rot === 90 ? [1, 0] : rot === 180 ? [0, 1] : rot === 270 ? [-1, 0] : [0, -1]);
const linings = new WeakMap<PartsContext, Map<string, Part[]>>();
function liningOf(doc: Pick<Design, 'entities'>, c: ContainerEntity, ctx: PartsContext): readonly Part[] {
  let of = linings.get(ctx);
  if (!of) linings.set(ctx, (of = new Map()));
  let l = of.get(c.id);
  if (!l) of.set(c.id, (l = entityParts(doc, c, 0, ctx).filter((p): p is Part => p.bucket === 'lining')));
  return l;
}

export function entityParts(doc: Pick<Design, 'entities'> & Partial<Pick<Design, 'levels' | 'insulation'>>, e: Entity, levelHeightMm: number, ctx: PartsContext = partsContext(doc)): (Part | GablePart)[] {
  switch (e.kind) {
    case 'container': {
      const steel = e.spec === 'custom' ? COLORS.containerCustom : CONTAINER_SPECS[e.spec].highCube ? COLORS.containerHc : COLORS.container;
      const below = ctx.levelBelow(e.levelId);
      const boxes = containerShell(e, {
        ...(ctx.buildOf ? { buildOf: (id: string) => ctx.buildOf!(id) } : {}),
        openingHoles: containerOpeningHoles(doc, e, ctx),
        partners: ctx.partners(e.id),
        removalsWith: (p) => ctx.removalsBetween?.(e.id, p) ?? [undefined],
        stairsUp: ctx.stairsOn(e.levelId),
        stairsFromBelow: below ? ctx.stairsOn(below) : [],
        detail: ctx.detail,
      });
      return boxes.map((b) =>
        boxPart(
          PIECE_BUCKET[b.piece],
          b.piece === 'steel' ? steel : b.piece === 'roof' ? COLORS.roofPanel : b.piece === 'casting' ? COLORS.casting : b.piece === 'frame' ? COLORS.frame : COLORS[b.piece],
          b.minX,
          b.maxX,
          b.minY,
          b.maxY,
          b.y0,
          b.y1,
        ),
      );
    }
    case 'opening': {
      const host = openingHost(doc, e);
      const p = openingPlacement(e, host);
      if (!p) return [];
      if (host) return openingParts(e, p, host, levelHeightMm, ctx);
      const door = OPENING_DEFS[e.type].kind === 'door';
      return [{ bucket: door ? 'door' : 'window', cx: p.center.x, cz: p.center.y, y0: e.sillMm, sx: e.widthMm, sy: e.heightMm, sz: OPENING_DEPTH_MM, rotY: -Math.atan2(p.dir.y, p.dir.x), color: door ? COLORS.door : COLORS.window }];
    }
    case 'wall': {
      const len = Math.hypot(e.x2 - e.x1, e.y2 - e.y1);
      const { base, top } = wallSpan(e, levelHeightMm, ctx);
      const holes: FaceHole[] = [];
      for (const o of ctx.hosted(e.id)) {
        const h = openingHeights(o, base, top);
        holes.push({ a: o.offsetMm - o.widthMm / 2, b: o.offsetMm + o.widthMm / 2, ...h });
      }
      const ux = len ? (e.x2 - e.x1) / len : 1;
      const uy = len ? (e.y2 - e.y1) / len : 0;
      const rotY = -Math.atan2(e.y2 - e.y1, e.x2 - e.x1);
      const [from, to] = wallEnds(doc, e, len, ux, uy, ctx);
      return solidSegments(from, to, base, top, holes).map((s) => ({
        bucket: 'wall' as const,
        cx: e.x1 + ux * ((s.a + s.b) / 2),
        cz: e.y1 + uy * ((s.a + s.b) / 2),
        y0: s.y0,
        sx: s.b - s.a,
        sy: s.y1 - s.y0,
        sz: e.thicknessMm,
        rotY,
        color: COLORS.wall,
      }));
    }
    case 'furniture': {
      const d = furnitureDims(e);
      const q = e.rot === 90 || e.rot === 270;
      const f = ctx.floorAt(e.levelId, e.cx, e.cy);
      return [{ bucket: 'furniture', cx: e.cx, cz: e.cy, y0: f ? f.floor : FURNITURE_LIFT_MM, sx: q ? d.widthMm : d.lengthMm, sy: d.heightMm, sz: q ? d.lengthMm : d.widthMm, rotY: 0, color: parseInt(FURNITURE_DEFS[e.type].color.slice(1), 16) }];
    }
    case 'outdoor': {
      const def = OUTDOOR_DEFS[e.type];
      if (def.kind === 'site') return siteParts(e, e.type === 'ramp' ? ctx.climb?.(e) : undefined);
      const r = entityRect(doc, e)!;
      const w = r.maxX - r.minX;
      const dpt = r.maxY - r.minY;
      const held = supportParts(ctx.supports?.(e));
      if (def.kind === 'deck') return [...held, { bucket: 'deck', cx: e.cx, cz: e.cy, y0: 0, sx: w, sy: DECK_DRAW_MM * (ctx.climb?.(e).to ?? 1), sz: dpt, rotY: 0, color: COLORS.deck }];
      if (def.kind === 'stairs') {
        // a straight flight rising along the item's local depth (+y at rot 0) to the next floor;
        // an interior flight starts on the container floor it stands on
        const base = isInteriorStair(e) ? (ctx.floorAt(e.levelId, e.cx, e.cy)?.floor ?? 0) : 0;
        const n = stairRisers(e, levelHeightMm).risers;
        const along = e.rot === 0 || e.rot === 180;
        const runTotal = along ? dpt : w;
        const run = runTotal / n;
        const sign = e.rot === 180 || e.rot === 270 ? -1 : 1;
        const parts: Part[] = [];
        for (let i = 0; i < n; i++) {
          const top = ((i + 1) * levelHeightMm) / n;
          const off = (-runTotal / 2 + run * (i + 0.5)) * sign;
          parts.push({ bucket: 'stair', cx: e.cx + (along ? 0 : off), cz: e.cy + (along ? off : 0), y0: base, sx: along ? w : run, sy: top, sz: along ? run : dpt, rotY: 0, color: COLORS.stair });
        }
        return parts;
      }
      if (e.type === 'roofFlat') return [...held, { bucket: 'roof', cx: e.cx, cz: e.cy, y0: levelHeightMm, sx: w, sy: ROOF_DRAW_MM, sz: dpt, rotY: 0, color: COLORS.roof }];
      const alongX = w >= dpt; // ridge along the longer side
      const span = alongX ? dpt : w;
      return [...held, { bucket: 'gable', cx: e.cx, cz: e.cy, y0: levelHeightMm, length: alongX ? w : dpt, span, rise: span * 0.25, alongX, color: COLORS.roof }];
    }
    case 'device': {
      const def = deviceDef(e.type);
      const f = ctx.floorAt(e.levelId, e.cx, e.cy);
      const [w, h, d] = def.size;
      const floor = f?.floor ?? FURNITURE_LIFT_MM;
      const ceiling = f?.ceiling ?? levelHeightMm - WALL_TOP_GAP_MM;
      const y0 = def.mount === 'ceiling' ? ceiling - h : floor + e.heightMm - h / 2;
      const q = e.rot === 90 || e.rot === 270;
      const color = parseInt(def.color.slice(1), 16);
      const box = (sx: number, sz: number, y: number, sy: number, c = color): Part => ({ bucket: def.mount === 'ceiling' ? 'overhead' : 'device', cx: e.cx, cz: e.cy, y0: y, sx, sy, sz, rotY: 0, color: c });
      // a ceiling fan: rod, motor, four blades and the light under them, not the box they sweep
      if (e.type === 'ceilingFan') return [box(50, 50, y0 + 170, h - 170), box(230, 230, y0 + 70, 100), box(w, 130, y0 + 110, 14), box(130, d, y0 + 110, 14), box(170, 170, y0, 70, 0xf5f5f4)];
      const [sx, sz] = q ? [d, w] : [w, d];
      const body = { ...box(sx, sz, y0, h), ...(def.mount === 'wall' ? deviceSpot(doc, e, sx, sz, y0 + h / 2, ctx) : {}) };
      return [body, ...deviceEdge(e.type, body, q, e.rot), ...deviceFace(e.type, body, e.rot)];
    }
    case 'join':
      return [];
  }
}

/** Axis-aligned plan bounds of a part (mm). */
export function partPlanRect(p: Part | GablePart): { minX: number; minY: number; maxX: number; maxY: number } {
  if (p.bucket === 'gable') {
    const hx = (p.alongX ? p.length : p.span) / 2;
    const hz = (p.alongX ? p.span : p.length) / 2;
    return { minX: p.cx - hx, minY: p.cz - hz, maxX: p.cx + hx, maxY: p.cz + hz };
  }
  const c = Math.abs(Math.cos(p.rotY));
  const s = Math.abs(Math.sin(p.rotY));
  const hx = (p.sx * c + p.sz * s) / 2;
  const hz = (p.sx * s + p.sz * c) / 2;
  return { minX: p.cx - hx, minY: p.cz - hz, maxX: p.cx + hx, maxY: p.cz + hz };
}
