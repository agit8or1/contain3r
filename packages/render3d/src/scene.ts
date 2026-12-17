/**
 * Instanced 3D scene of a design (no renderer, no DOM: runs in Node for tests).
 *
 * - One THREE.Group per level, raised to the level's derived elevation. Inside it, one
 *   InstancedMesh per element bucket (containers, doors, windows, walls, furniture, decks, flat
 *   roofs, stair steps), so draw calls grow with levels × buckets, not with the number of items.
 *   Pitched roofs (rare) get their own mesh.
 * - A slot table maps each entity to its instances, so picking returns entity ids and updates
 *   touch only the instances of changed entities. Removal swaps the last instance into the hole.
 * - Geometry and materials are shared and disposed once; growing a bucket disposes the old mesh.
 *   The number of GPU geometries is therefore constant under edits.
 * Units: metres in the scene; plan x → scene x, plan y → scene z, up = scene y.
 */
import * as THREE from 'three';
import { levelElevationsMm, levelHeightsMm, type Design, type Entity } from '@contain3r/model/v4';
import { containerRect, entityRect, interiorRect, openingHost, openingPlacement, type Rect } from '@contain3r/geometry';
import { WALL_BUCKETS } from './viewmodes.js';
import { BUCKETS, COLORS, entityParts, isInteriorStair, partsContext, type Bucket, type GablePart, type Part, type PartsContext } from './parts.js';
import { containerVisualParts, openingVisualParts, type Shape, type VisualPart } from './detail.js';
import { ShapeLibrary } from './shapes.js';

/** Above this many containers the shells leave out rails and castings (level of detail). */
export const DETAIL_CONTAINER_LIMIT = 200;

export const M = 0.001;
const INITIAL_CAPACITY = 16;

interface Slot {
  levelId: string;
  /** bucket and shape (meshKey) */
  key: string;
  index: number;
  /** drawn only, not part of the entity's bounds */
  decor?: true;
}
/** One instanced mesh per bucket and shape on each level. */
export const meshKey = (bucket: Bucket, shape: Shape) => (shape === 'box' ? bucket : `${bucket}|${shape}`);

class BucketMesh {
  mesh: THREE.InstancedMesh;
  /** shown (view categories); kept when the mesh grows */
  visible = true;
  owners: string[] = [];
  base: number[] = [];
  constructor(
    readonly bucket: Bucket,
    readonly shape: Shape,
    private geo: THREE.BufferGeometry,
    private mat: THREE.Material,
    private parent: THREE.Group,
    capacity = INITIAL_CAPACITY,
  ) {
    this.mesh = this.make(capacity);
  }
  private make(capacity: number) {
    const m = new THREE.InstancedMesh(this.geo, this.mat, capacity);
    m.count = 0;
    m.visible = this.visible;
    m.name = `bucket:${meshKey(this.bucket, this.shape)}`;
    m.userData.bucket = this.bucket;
    m.userData.key = meshKey(this.bucket, this.shape);
    m.userData.shape = this.shape;
    // detail shapes (corrugation, castings, bars) stay out of the shadow pass: the boxes and posts
    // behind them already cast the container's shadow, and thin sheets would only add acne
    m.castShadow = this.bucket !== 'window' && this.bucket !== 'ceiling' && (this.shape === 'box' || this.shape === 'post');
    m.receiveShadow = this.bucket !== 'window';
    m.frustumCulled = false; // a few meshes per level: culling them buys nothing
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color(0xffffff)); // allocate instanceColor
    this.parent.add(m);
    return m;
  }
  get count() {
    return this.mesh.count;
  }
  private grow() {
    const old = this.mesh;
    const next = this.make(old.instanceMatrix.count * 2);
    next.count = old.count;
    (next.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
    (next.instanceColor!.array as Float32Array).set(old.instanceColor!.array as Float32Array);
    next.instanceMatrix.needsUpdate = true;
    next.instanceColor!.needsUpdate = true;
    this.parent.remove(old);
    old.dispose();
    this.mesh = next;
  }
  add(owner: string, matrix: THREE.Matrix4, base: number, shown: number): number {
    if (this.mesh.count >= this.mesh.instanceMatrix.count) this.grow();
    const i = this.mesh.count++;
    this.owners[i] = owner;
    this.base[i] = base;
    this.mesh.setMatrixAt(i, matrix);
    this.mesh.setColorAt(i, tmpColor.setHex(shown));
    this.dirty();
    return i;
  }
  /** Remove instance i; returns the owner whose last instance moved into i (if any). */
  remove(i: number): { owner: string; from: number } | null {
    const last = this.mesh.count - 1;
    let moved: { owner: string; from: number } | null = null;
    if (i !== last) {
      this.mesh.getMatrixAt(last, tmpMat);
      this.mesh.setMatrixAt(i, tmpMat);
      this.mesh.getColorAt(last, tmpColor);
      this.mesh.setColorAt(i, tmpColor);
      this.owners[i] = this.owners[last]!;
      this.base[i] = this.base[last]!;
      moved = { owner: this.owners[i]!, from: last };
    }
    this.owners.length = last;
    this.base.length = last;
    this.mesh.count = last;
    this.dirty();
    return moved;
  }
  color(i: number, hex: number) {
    this.mesh.setColorAt(i, tmpColor.setHex(hex));
    this.mesh.instanceColor!.needsUpdate = true;
  }
  private dirty() {
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.boundingSphere = null;
    this.mesh.boundingBox = null;
  }
  dispose() {
    this.parent.remove(this.mesh);
    this.mesh.dispose();
  }
}

const tmpMat = new THREE.Matrix4();
const tmpColor = new THREE.Color();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

interface LevelNode {
  group: THREE.Group;
  /** by meshKey */
  buckets: Map<string, BucketMesh>;
}

export interface SceneFlags {
  selection: ReadonlySet<string>;
  errorIds: ReadonlySet<string>;
  hover: string | null;
}

export interface PickHit {
  id: string;
  /** world point (metres) */
  point: THREE.Vector3;
  levelId: string;
}

export class DesignScene {
  /** Add this to a THREE.Scene. */
  readonly root = new THREE.Group();
  private levels = new Map<string, LevelNode>();
  private slots = new Map<string, Slot[]>();
  private own = new Map<string, THREE.Mesh[]>();
  private entityLevel = new Map<string, string>();
  private hostedBy = new Map<string, Set<string>>();
  private hostOf = new Map<string, string>();
  private heights = new Map<string, number>();
  private elevations = new Map<string, number>();
  private doc: Design | null = null;
  private ctx: PartsContext | null = null;
  private openDoors = new Set<string>();
  /** 'auto': full detail up to DETAIL_CONTAINER_LIMIT containers */
  detailMode: 'auto' | 'full' | 'simple' = 'auto';
  private detail: 'full' | 'simple' = 'full';
  private flags: SceneFlags = { selection: new Set(), errorIds: new Set(), hover: null };
  readonly box = new THREE.BoxGeometry(1, 1, 1);
  /** shared geometries of the visual shapes (corrugation, posts, castings, bars) */
  readonly shapes = new ShapeLibrary(this.box);
  private mats = new Map<string, THREE.Material>();
  lastSyncMs = 0;

  constructor() {
    this.root.name = 'design';
  }

  private material(bucket: Bucket | 'gable'): THREE.Material {
    let m = this.mats.get(bucket);
    if (m) return m;
    switch (bucket) {
      case 'container':
        m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.25 });
        break;
      case 'window':
        m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false });
        break;
      case 'frame':
        m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.35 });
        break;
      case 'floor':
        m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
        break;
      case 'gable':
        m = new THREE.MeshStandardMaterial({ color: COLORS.roof, roughness: 0.9, side: THREE.DoubleSide });
        break;
      default:
        m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: bucket === 'door' ? 0.7 : 0.85 });
    }
    if (this.doubleSided && bucket !== 'gable') m.side = THREE.DoubleSide;
    if (bucket !== 'gable' && WALL_BUCKETS.has(bucket)) applyOpacity(m, this.wallOpacity);
    m.name = `mat:${bucket}`;
    this.mats.set(bucket, m);
    return m;
  }

  private level(levelId: string): LevelNode {
    let n = this.levels.get(levelId);
    if (!n) {
      const group = new THREE.Group();
      group.name = `level:${levelId}`;
      group.userData.levelId = levelId;
      this.root.add(group);
      n = { group, buckets: new Map() };
      this.levels.set(levelId, n);
    }
    return n;
  }
  private bucket(levelId: string, b: Bucket, shape: Shape = 'box'): BucketMesh {
    const n = this.level(levelId);
    const key = meshKey(b, shape);
    let bm = n.buckets.get(key);
    if (!bm) {
      n.buckets.set(key, (bm = new BucketMesh(b, shape, this.shapes.get(shape), this.material(b), n.group)));
      bm.visible = bm.mesh.visible = !this.hidden.has(b);
    }
    return bm;
  }

  /**
   * Bring the scene in line with the design. `dirty` = changed entity ids (everything when
   * omitted). Cheap enough to call on every drag preview.
   */
  sync(doc: Design, dirty?: Iterable<string>, flags: Partial<SceneFlags> = {}): void {
    const t0 = performance.now();
    const prev = this.doc;
    const prevCtx = this.ctx;
    this.doc = doc;
    let boxes = 0;
    for (const id in doc.entities) if (doc.entities[id]!.kind === 'container') boxes++;
    const detail = this.detailMode === 'auto' ? (boxes > DETAIL_CONTAINER_LIMIT ? 'simple' : 'full') : this.detailMode;
    const detailChanged = detail !== this.detail;
    this.detail = detail;
    this.ctx = partsContext(doc, { openDoors: this.openDoors, detail });
    const levelsChanged = !prev || prev.levels.length !== doc.levels.length || prev.levels.some((l, i) => l.id !== doc.levels[i]!.id);
    const oldFlags = this.flags;
    this.flags = { ...this.flags, ...flags };
    const ids = new Set<string>();
    // levels: elevations and heights (heights change wall, stair and roof parts)
    const elev = levelElevationsMm(doc);
    const hs = levelHeightsMm(doc);
    const heightChanged = new Set<string>();
    doc.levels.forEach((l, i) => {
      this.level(l.id).group.position.y = (elev[i]! + (this.explodeGapMm * i)) * M;
      this.elevations.set(l.id, elev[i]!);
      if (this.heights.get(l.id) !== hs[i]) heightChanged.add(l.id);
      this.heights.set(l.id, hs[i]!);
    });
    for (const [lid, n] of this.levels)
      if (!doc.levels.some((l) => l.id === lid)) {
        for (const b of n.buckets.values()) b.dispose();
        this.root.remove(n.group);
        this.levels.delete(lid);
        this.heights.delete(lid);
        this.elevations.delete(lid);
      }
    if (!dirty || !prev || levelsChanged) {
      for (const id of this.slots.keys()) ids.add(id);
      for (const id of this.own.keys()) ids.add(id);
      for (const id in doc.entities) ids.add(id);
    } else {
      for (const id of dirty) ids.add(id);
      for (const id of [...ids]) for (const x of this.dependents(prev, doc, id, prevCtx)) ids.add(x);
      if (detailChanged)
        for (const id in doc.entities) if (doc.entities[id]!.kind === 'container') ids.add(id);
      if (heightChanged.size)
        for (const id in doc.entities) {
          const e = doc.entities[id]!;
          if ((e.kind === 'wall' || e.kind === 'outdoor' || e.kind === 'opening') && heightChanged.has(e.levelId)) ids.add(id);
        }
    }
    // openings follow their hosts
    for (const id of [...ids]) {
      const hs2 = this.hostedBy.get(id);
      if (hs2) for (const o of hs2) ids.add(o);
    }
    for (const id of ids) this.rebuildEntity(doc, id);
    // recolour items whose flags changed
    if (oldFlags !== this.flags) {
      const re = new Set<string>();
      if (oldFlags.selection !== this.flags.selection) for (const id of [...oldFlags.selection, ...this.flags.selection]) re.add(id);
      if (oldFlags.errorIds !== this.flags.errorIds) for (const id of [...oldFlags.errorIds, ...this.flags.errorIds]) re.add(id);
      if (oldFlags.hover !== this.flags.hover) {
        if (oldFlags.hover) re.add(oldFlags.hover);
        if (this.flags.hover) re.add(this.flags.hover);
      }
      for (const id of re) if (!ids.has(id)) this.recolor(id);
    }
    this.lastSyncMs = performance.now() - t0;
  }

  /**
   * Entities whose parts depend on entity `id` (before or after the change): the host of an
   * opening, both containers of a join, join partners of a container, floors and ceilings cut by
   * an interior stair, and items standing on a container floor.
   */
  private dependents(prev: Design, doc: Design, id: string, prevCtx: PartsContext | null): Set<string> {
    const out = new Set<string>();
    const touched: { levelId: string; rect: Rect; kind: 'container' | 'stair' }[] = [];
    for (const [d, ctx] of [
      [prev, prevCtx],
      [doc, this.ctx],
    ] as const) {
      const e = d.entities[id];
      if (!e) continue;
      if (e.kind === 'opening' && e.hostId) out.add(e.hostId);
      else if (e.kind === 'join') {
        out.add(e.a);
        out.add(e.b);
      } else if (e.kind === 'container') {
        for (const p of ctx?.partners(id) ?? []) out.add(p.id);
        touched.push({ levelId: e.levelId, rect: interiorRect(e), kind: 'container' });
      } else if (isInteriorStair(e)) {
        const r = entityRect(d, e);
        if (r) touched.push({ levelId: e.levelId, rect: r, kind: 'stair' });
      }
    }
    if (!touched.length) return out;
    const overlaps = (a: Rect, b: Rect) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
    const order = doc.levels.map((l) => l.id);
    for (const t of touched) {
      const above = order[order.indexOf(t.levelId) + 1];
      for (const xid in doc.entities) {
        if (xid === id) continue;
        const x = doc.entities[xid]!;
        if (t.kind === 'stair') {
          if (x.kind === 'container' && (x.levelId === t.levelId || x.levelId === above) && overlaps(containerRect(x), t.rect)) out.add(xid);
          continue;
        }
        // items standing on (or hosted in) the container's floor, and stairs cutting it
        if (x.levelId !== t.levelId && !(isInteriorStair(x) && order[order.indexOf(x.levelId) + 1] === t.levelId)) continue;
        const pt = standPoint(x);
        if (pt && pt.x >= t.rect.minX && pt.x <= t.rect.maxX && pt.y >= t.rect.minY && pt.y <= t.rect.maxY) out.add(xid);
      }
    }
    return out;
  }

  /** Open or close a door (a view state: the design does not change). */
  setDoorOpen(id: string, open: boolean) {
    if (open === this.openDoors.has(id)) return;
    if (open) this.openDoors.add(id);
    else this.openDoors.delete(id);
    if (this.doc) this.sync(this.doc, [id]);
  }
  isDoorOpen(id: string) {
    return this.openDoors.has(id);
  }
  /** Ids of the open doors. */
  openDoorIds(): ReadonlySet<string> {
    return this.openDoors;
  }
  /** Shell level of detail in use. */
  detailLevel() {
    return this.detail;
  }

  /** Update selection / hover / error highlighting only. */
  setFlags(flags: Partial<SceneFlags>) {
    if (this.doc) this.sync(this.doc, [], flags);
    else this.flags = { ...this.flags, ...flags };
  }

  private shownColor(id: string, base: number): number {
    if (this.flags.selection.has(id)) return COLORS.selected;
    if (this.flags.errorIds.has(id)) return COLORS.error;
    if (this.flags.hover === id) return tmpColor.setHex(base).lerp(WHITE, 0.35).getHex();
    return base;
  }

  private recolor(id: string) {
    for (const s of this.slots.get(id) ?? []) {
      const bm = this.levels.get(s.levelId)?.buckets.get(s.key);
      if (bm) bm.color(s.index, this.shownColor(id, bm.base[s.index]!));
    }
    for (const m of this.own.get(id) ?? []) {
      const sel = this.flags.selection.has(id);
      m.material = sel ? this.selectedGable() : this.material('gable');
    }
  }
  private selectedGable() {
    let m = this.mats.get('gable:sel');
    if (!m) this.mats.set('gable:sel', (m = new THREE.MeshStandardMaterial({ color: COLORS.selected, roughness: 0.9, side: THREE.DoubleSide })));
    return m;
  }

  private removeEntity(id: string) {
    const slots = this.slots.get(id);
    if (slots) {
      // remove highest indices first so swaps never move one of this entity's own slots
      const sorted = [...slots].sort((a, b) => b.index - a.index);
      for (const s of sorted) {
        const bm = this.levels.get(s.levelId)?.buckets.get(s.key);
        if (!bm) continue;
        const moved = bm.remove(s.index);
        if (moved && moved.owner !== id) {
          const os = this.slots.get(moved.owner);
          const t = os?.find((x) => x.levelId === s.levelId && x.key === s.key && x.index === moved.from);
          if (t) t.index = s.index;
        }
      }
      this.slots.delete(id);
    }
    const own = this.own.get(id);
    if (own) {
      for (const m of own) {
        m.parent?.remove(m);
        m.geometry.dispose();
      }
      this.own.delete(id);
    }
    const h = this.hostOf.get(id);
    if (h !== undefined) {
      this.hostedBy.get(h)?.delete(id);
      this.hostOf.delete(id);
    }
    this.entityLevel.delete(id);
  }

  private rebuildEntity(doc: Design, id: string) {
    this.removeEntity(id);
    const e = doc.entities[id];
    if (!e) return;
    if (e.kind === 'opening' && e.hostId) {
      let s = this.hostedBy.get(e.hostId);
      if (!s) this.hostedBy.set(e.hostId, (s = new Set()));
      s.add(id);
      this.hostOf.set(id, e.hostId);
    }
    const raw = entityParts(doc, e, this.heights.get(e.levelId) ?? 2896, this.ctx ?? partsContext(doc));
    if (!raw.length) return;
    // how the parts are drawn: container shells get corrugation, posts, castings and doors
    const parts: (VisualPart | GablePart)[] =
      e.kind === 'container' ? containerVisualParts(e, raw as Part[], this.detail) : raw.map((p) => (p.bucket === 'gable' ? p : { ...p, shape: 'box' as const }));
    // doors and windows: sashes, sills, casings, flashing, panels, handles, hinges, thresholds
    if (e.kind === 'opening' && e.hostId && this.detail === 'full') {
      const host = openingHost(doc, e);
      const pl = host ? openingPlacement(e, host) : null;
      if (host && pl) parts.push(...openingVisualParts(e, pl, host, this.heights.get(e.levelId) ?? 2896, this.ctx ?? partsContext(doc)));
    }
    this.entityLevel.set(id, e.levelId);
    const slots: Slot[] = [];
    for (const p of parts) {
      if (p.bucket === 'gable') {
        const m = this.gableMesh(p);
        m.name = id;
        m.userData.entityId = id;
        if (this.flags.selection.has(id)) m.material = this.selectedGable();
        this.level(e.levelId).group.add(m);
        const arr = this.own.get(id) ?? [];
        arr.push(m);
        this.own.set(id, arr);
        continue;
      }
      const bm = this.bucket(e.levelId, p.bucket, p.shape);
      const index = bm.add(id, partMatrix(p, tmpMat), p.color, this.shownColor(id, p.color));
      slots.push(p.decor ? { levelId: e.levelId, key: meshKey(p.bucket, p.shape), index, decor: true } : { levelId: e.levelId, key: meshKey(p.bucket, p.shape), index });
    }
    if (slots.length) this.slots.set(id, slots);
  }

  private gableMesh(p: GablePart): THREE.Mesh {
    const L = p.length * M;
    const S = p.span * M;
    const shape = new THREE.Shape([new THREE.Vector2(-S / 2, 0), new THREE.Vector2(S / 2, 0), new THREE.Vector2(0, p.rise * M)]);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false });
    geo.translate(0, 0, -L / 2);
    const m = new THREE.Mesh(geo, this.material('gable'));
    m.visible = !this.hidden.has('gable');
    if (p.alongX) m.rotation.y = Math.PI / 2;
    m.position.set(p.cx * M, p.y0 * M, p.cz * M);
    m.castShadow = true;
    return m;
  }

  /**
   * Render (and pick) back faces too. Used with a section cut, so cut boxes show their insides
   * and a click on a cut box's floor still selects it.
   */
  setDoubleSided(on: boolean) {
    for (const [k, m] of this.mats) if (k !== 'gable' && k !== 'gable:sel') {
      m.side = on ? THREE.DoubleSide : THREE.FrontSide;
      m.needsUpdate = true;
    }
    this.doubleSided = on;
  }
  private doubleSided = false;

  /* ------------------------------------------------------------ viewing modes (§7) */

  private hidden = new Set<Bucket | 'gable'>();
  private wallOpacity = 1;
  private explodeGapMm = 0;

  /** Hide element buckets (view categories); hidden buckets are not picked either. */
  setHiddenBuckets(hidden: ReadonlySet<Bucket | 'gable'>) {
    this.hidden = new Set(hidden);
    for (const n of this.levels.values()) for (const bm of n.buckets.values()) bm.visible = bm.mesh.visible = !this.hidden.has(bm.bucket);
    for (const ms of this.own.values()) for (const m of ms) m.visible = !this.hidden.has('gable');
  }
  isBucketHidden(b: Bucket | 'gable') {
    return this.hidden.has(b);
  }
  /** Wall see-through: opacity of the container steel, frame, lining and interior walls (0.15…1). */
  setWallOpacity(op: number) {
    this.wallOpacity = Math.min(1, Math.max(0.15, op));
    for (const [k, m] of this.mats) if (WALL_BUCKETS.has(k as Bucket)) applyOpacity(m, this.wallOpacity);
  }
  /** Exploded levels: level i is drawn i × gap higher (0 = assembled). Picking and bounds follow. */
  setExplode(gapMm: number) {
    this.explodeGapMm = Math.max(0, gapMm);
    this.doc?.levels.forEach((l, i) => {
      const n = this.levels.get(l.id);
      if (n) n.group.position.y = ((this.elevations.get(l.id) ?? 0) + this.explodeGapMm * i) * M;
    });
  }
  /** How far a level is drawn above its real elevation (mm; non-zero only when exploded). */
  levelDisplayOffsetMm(levelId: string): number {
    const i = this.doc?.levels.findIndex((l) => l.id === levelId) ?? -1;
    return i > 0 ? i * this.explodeGapMm : 0;
  }

  /* ------------------------------------------------------------ queries */

  /** Show or hide levels (level isolation). */
  setLevelVisible(fn: (levelId: string, index: number) => boolean) {
    const order = this.doc?.levels.map((l) => l.id) ?? [];
    for (const [lid, n] of this.levels) n.group.visible = fn(lid, order.indexOf(lid));
  }
  isLevelVisible(levelId: string) {
    return this.levels.get(levelId)?.group.visible ?? false;
  }

  /**
   * Nearest entity under a ray, on visible levels, skipping points removed by clipping planes,
   * hidden buckets, and buckets `canPick` refuses (walls made see-through).
   */
  pick(ray: THREE.Raycaster, clip: readonly THREE.Plane[] = [], canPick?: (b: Bucket | 'gable') => boolean): PickHit | null {
    this.root.updateMatrixWorld(true);
    const targets: THREE.Object3D[] = [];
    for (const n of this.levels.values()) if (n.group.visible) targets.push(n.group);
    const hits = ray.intersectObjects(targets, true);
    for (const h of hits) {
      if (clip.some((pl) => pl.distanceToPoint(h.point) < 0)) continue;
      const o = h.object;
      if (!o.visible) continue;
      const bk = (o.userData.bucket as Bucket | undefined) ?? 'gable';
      if (canPick && !canPick(bk)) continue;
      let id: string | undefined;
      if ((o as THREE.InstancedMesh).isInstancedMesh && h.instanceId !== undefined) {
        const lid = o.parent?.userData.levelId as string;
        id = this.levels.get(lid)?.buckets.get(o.userData.key as string)?.owners[h.instanceId];
      } else id = o.userData.entityId as string | undefined;
      if (!id) continue;
      return { id, point: h.point.clone(), levelId: this.entityLevel.get(id)! };
    }
    return null;
  }

  /** World-space bounds of an entity in millimetres (from the GPU instance data), or null. */
  entityBoxMm(id: string): THREE.Box3 | null {
    const box = new THREE.Box3();
    let any = false;
    const unit = new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5));
    this.root.updateMatrixWorld(true);
    for (const s of this.slots.get(id) ?? []) {
      if (s.decor) continue;
      const n = this.levels.get(s.levelId)!;
      const bm = n.buckets.get(s.key)!;
      bm.mesh.getMatrixAt(s.index, tmpMat);
      tmpMat.premultiply(n.group.matrixWorld);
      box.union(unit.clone().applyMatrix4(tmpMat));
      any = true;
    }
    for (const m of this.own.get(id) ?? []) {
      m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld));
      any = true;
    }
    if (!any) return null;
    box.min.multiplyScalar(1 / M);
    box.max.multiplyScalar(1 / M);
    return box;
  }

  /** Instance matrices of an entity, rounded and sorted (tests compare incremental and full builds). */
  entityInstances(id: string): string[] {
    const out: string[] = [];
    for (const sl of this.slots.get(id) ?? []) {
      const bm = this.levels.get(sl.levelId)!.buckets.get(sl.key)!;
      bm.mesh.getMatrixAt(sl.index, tmpMat);
      out.push(`${sl.key}:${tmpMat.elements.map((v) => v.toFixed(4)).join(',')}`);
    }
    return out.sort();
  }

  /** World bounds (metres) of what is visible, for camera, shadow and section-box limits. */
  boundsM(): THREE.Box3 {
    const b = new THREE.Box3();
    this.root.updateMatrixWorld(true);
    for (const n of this.levels.values()) {
      if (!n.group.visible) continue;
      for (const bm of n.buckets.values()) {
        if (!bm.count) continue;
        bm.mesh.computeBoundingBox();
        if (bm.mesh.boundingBox) b.union(bm.mesh.boundingBox.clone().applyMatrix4(n.group.matrixWorld));
      }
      for (const c of n.group.children) if (!(c as THREE.InstancedMesh).isInstancedMesh) b.union(new THREE.Box3().setFromObject(c));
    }
    return b;
  }

  levelElevationMm(levelId: string) {
    return this.elevations.get(levelId) ?? 0;
  }
  levelHeightMm(levelId: string) {
    return this.heights.get(levelId) ?? 2896;
  }

  stats() {
    let meshes = 0;
    let instances = 0;
    for (const n of this.levels.values())
      for (const bm of n.buckets.values())
        if (bm.count) {
          meshes++;
          instances += bm.count;
        }
    let own = 0;
    for (const a of this.own.values()) own += a.length;
    return { meshes: meshes + own, instances, entities: this.slots.size + this.own.size, levels: this.levels.size };
  }

  dispose() {
    for (const n of this.levels.values()) for (const b of n.buckets.values()) b.dispose();
    for (const a of this.own.values()) for (const m of a) m.geometry.dispose();
    this.levels.clear();
    this.slots.clear();
    this.own.clear();
    for (const m of this.mats.values()) m.dispose();
    this.shapes.dispose();
    this.box.dispose();
  }
}

const WHITE = new THREE.Color(0xffffff);

/** The plan point an item stands on (for the floor under it). */
function standPoint(e: Entity): { x: number; y: number } | null {
  switch (e.kind) {
    case 'wall':
      return { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 };
    case 'furniture':
    case 'outdoor':
      return { x: e.cx, y: e.cy };
    default:
      return null;
  }
}

export function partMatrix(p: Part, out = new THREE.Matrix4()): THREE.Matrix4 {
  tmpP.set(p.cx * M, (p.y0 + p.sy / 2) * M, p.cz * M);
  tmpQ.setFromAxisAngle(UP, p.rotY);
  tmpS.set(Math.max(p.sx, 1) * M, Math.max(p.sy, 1) * M, Math.max(p.sz, 1) * M);
  return out.compose(tmpP, tmpQ, tmpS);
}

export { BUCKETS };

function applyOpacity(m: THREE.Material, op: number) {
  const see = op < 1;
  if (m.transparent === see && m.opacity === op) return;
  m.transparent = see;
  m.opacity = op;
  m.depthWrite = !see;
  m.needsUpdate = true;
}
