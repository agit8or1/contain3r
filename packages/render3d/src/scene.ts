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
import { OUTDOOR_DEFS, levelElevationsMm, levelHeightsMm, type Design, type Entity } from '@contain3r/model/v4';
import { containerRect, entityRect, hasSupports, openingHost, openingPlacement, type Rect } from '@contain3r/geometry';
import { WALL_BUCKETS } from './viewmodes.js';
import { changedBuilds } from './builds.js';
import { BUCKETS, COLORS, doorAmountOf, entityParts, isInteriorStair, partsContext, type Bucket, type GablePart, type Part, type PartsContext } from './parts.js';
import { containerVisualParts, openingVisualParts, type Shape, type VisualPart } from './detail.js';
import { ShapeLibrary } from './shapes.js';
import { interiorLightSpots, type LightSpot } from './fixtures.js';
import { IndoorLight } from './indoor.js';
import { disposeModel, furnitureModelParts, isModelShape, modelShape, siteModelParts, type FurnitureModel } from './models.js';
import { DEFAULT_BUCKET_FINISH, createFinishMaterial, doorLeafFinish, finishForBucket, finishInstanceColor, siteDefaultFinish, type MaterialOptions } from './materials.js';
import { hasSiteModel } from './landscape.js';
import { SITE_BUCKETS, siteFarParts } from './site.js';
import type { FinishId, Finishes } from '@contain3r/model/v4';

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
/**
 * One instanced mesh per bucket, shape and finish on each level. Default finishes leave the key
 * as bucket[|shape], so a design without chosen finishes keeps the same meshes.
 */
export const meshKey = (bucket: Bucket, shape: Shape, finish?: FinishId) =>
  (shape === 'box' ? bucket : `${bucket}|${shape}`) + (finish && finish !== DEFAULT_BUCKET_FINISH[bucket] ? `@${finish}` : '');

class BucketMesh {
  mesh: THREE.InstancedMesh;
  /** shown (view categories); kept when the mesh grows */
  visible = true;
  owners: string[] = [];
  base: number[] = [];
  constructor(
    readonly bucket: Bucket,
    readonly shape: Shape,
    readonly finish: FinishId,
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
    m.name = `bucket:${meshKey(this.bucket, this.shape, this.finish)}`;
    m.userData.bucket = this.bucket;
    m.userData.key = meshKey(this.bucket, this.shape, this.finish);
    m.userData.shape = this.shape;
    m.userData.finish = this.finish;
    m.userData.owners = this.owners;
    // detail shapes (corrugation, castings, bars) stay out of the shadow pass: the boxes and posts
    // behind them already cast the container's shadow, and thin sheets would only add acne
    m.castShadow = this.bucket !== 'window' && this.bucket !== 'ceiling' && (this.shape === 'box' || this.shape === 'post' || (this.shape.startsWith('model:') && !this.mat.transparent));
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
  /** Swap the material (finish options changed); the old one is disposed by the scene. */
  setMaterial(m: THREE.Material) {
    this.mat = m;
    this.mesh.material = m;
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

/** how far past its end a wall looks for a container (wallEnds in parts.ts looks 100 mm on), mm */
const WALL_END_MM = 110;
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
  /** doors part way through opening or closing: how far open now (0 … 1) and the tween */
  private doorAnims = new Map<string, { from: number; to: number; t0: number; ms: number; now: number }>();
  private readonly doorAmount = (id: string) => this.doorAnims.get(id)?.now ?? (this.openDoors.has(id) ? 1 : 0);
  /** 'auto': full detail up to DETAIL_CONTAINER_LIMIT containers */
  detailMode: 'auto' | 'full' | 'simple' = 'auto';
  /** 'auto' detail: full up to this many containers (the quality preset sets it) */
  detailLimit = DETAIL_CONTAINER_LIMIT;
  private detail: 'full' | 'simple' = 'full';
  /**
   * Distance level of detail: beyond this many metres from the eye, containers (with their doors
   * and windows), doors and windows in walls, and furniture models are drawn as their plain boxes.
   * null: off. Drawing only: shell boxes, collision, bounds and picking are the same at either level.
   */
  lodDistanceM: number | null = null;
  /** entities drawn coarse now (distance LOD) */
  private far = new Set<string>();
  private flags: SceneFlags = { selection: new Set(), errorIds: new Set(), hover: null };
  readonly box = new THREE.BoxGeometry(1, 1, 1);
  /** shared geometries of the visual shapes (corrugation, posts, castings, bars) */
  readonly shapes = new ShapeLibrary(this.box);
  /** cached materials by finish:bucket (gables: finish:gable:colour) */
  private mats = new Map<string, { m: THREE.Material; bucket: Bucket | 'gable' }>();
  private matOpts: MaterialOptions = { textures: null, procedural: null, useTextures: true, envIntensity: 1, onTextureLoad: () => {} };
  lastSyncMs = 0;

  /** light inside rooms (indoor.ts), given to every material of the design */
  readonly indoor = new IndoorLight();
  private indoorStale = true;
  /** Bring the rooms' light up to date before a frame. `measure` false (a drag): keep the last one. */
  updateIndoor(on: boolean, measure = true) {
    this.indoor.uniforms.inOn.value = on ? 1 : 0;
    this.root.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m) for (const x of Array.isArray(m) ? m : [m]) this.indoor.apply(x);
    });
    if (!on || !this.doc) return;
    if (this.indoorStale && measure) {
      this.indoor.update(this.doc);
      this.indoorStale = false;
    }
    const top = this.openLevel;
    this.indoor.uniforms.inOpen.value = this.hidden.has('ceiling') || this.hidden.has('roof') || top ? 1 : 0;
    this.indoor.setHeights(
      this.doc.levels.map((l) => {
        const n = this.levels.get(l.id);
        if (!n?.group.visible) return [1e6, 1e6] as const;
        const y = n.group.position.y;
        return [y - 0.05, y + (this.heights.get(l.id) ?? 2896) * M - 0.1] as const;
      }),
    );
  }

  constructor() {
    this.root.name = 'design';
  }

  /** The shared material of a finish in a bucket (gables: per colour, they have no instance colours). */
  private material(bucket: Bucket | 'gable', finish: FinishId = DEFAULT_BUCKET_FINISH[bucket], gableColor = 0xffffff): THREE.Material {
    const key = bucket === 'gable' ? `${finish}:gable:${gableColor}` : `${finish}:${bucket}`;
    const hit = this.mats.get(key);
    if (hit) return hit.m;
    const m = createFinishMaterial(finish, bucket, this.matOpts);
    if (bucket === 'gable') {
      m.side = THREE.DoubleSide;
      m.color.multiply(tmpColor.setHex(gableColor));
    } else {
      if (this.doubleSided) m.side = THREE.DoubleSide;
      if (WALL_BUCKETS.has(bucket)) applyOpacity(m, this.wallOpacity);
    }
    this.mats.set(key, { m, bucket });
    return m;
  }

  /**
   * Material options: the texture provider (the browser's loader; none in Node), procedural maps,
   * whether textures are used at all (Design mode, low quality) and the environment strength.
   * Rebuilds the shared materials in place; geometry and instances are untouched.
   */
  setMaterialOptions(o: Partial<MaterialOptions>) {
    this.matOpts = { ...this.matOpts, ...o };
    const old = [...this.mats.values()];
    this.mats.clear();
    for (const n of this.levels.values()) for (const bm of n.buckets.values()) if (!isModelShape(bm.shape)) bm.setMaterial(this.material(bm.bucket, bm.finish));
    for (const [id, ms] of this.own) for (const m of ms) m.material = this.flags.selection.has(id) ? this.selectedGable() : this.material('gable', m.userData.finish as FinishId, m.userData.color as number);
    for (const o2 of old) if (o2.m !== this.selected) o2.m.dispose();
    // models are drawn with textures only (Design mode keeps the plain boxes)
    const models = this.matOpts.useTextures !== false;
    if (models !== this.modelsOn) {
      this.modelsOn = models;
      if (this.models.size) this.rebuildFurniture(new Set(this.models.keys()));
    }
  }

  /* ---------------------------------------------------------- furniture models (§6, §9) */

  private models = new Map<string, FurnitureModel>();
  private modelsOn = true;
  /**
   * Draw a furniture type with a model (null: back to the box). The scene owns the model from
   * here and disposes it when replaced or on dispose. Only that type's items are rebuilt.
   */
  setFurnitureModel(type: string, model: FurnitureModel | null) {
    const old = this.models.get(type);
    if (old === model) return;
    const ids = this.doc ? Object.values(this.doc.entities).filter((e) => (e.kind === 'furniture' || e.kind === 'outdoor') && e.type === type).map((e) => e.id) : [];
    if (old) {
      // take the items out, drop the old part meshes and free the model
      for (const id of ids) this.removeEntity(id);
      for (const n of this.levels.values())
        for (const [key, bm] of n.buckets)
          if (bm.shape.startsWith(`model:${type}:`)) {
            bm.dispose();
            n.buckets.delete(key);
          }
      old.parts.forEach((_, i) => this.shapes.register(modelShape(type, i), null));
      disposeModel(old);
    }
    if (model) {
      this.models.set(type, model);
      model.parts.forEach((p, i) => this.shapes.register(modelShape(type, i), p.geometry));
    } else this.models.delete(type);
    if (this.doc) for (const id of ids) this.rebuildEntity(this.doc, id);
  }
  /** Furniture types drawn with a model now. */
  get modelTypes(): string[] {
    return [...this.models.keys()];
  }
  private rebuildFurniture(types: ReadonlySet<string>) {
    const doc = this.doc;
    if (!doc) return;
    const ids = Object.values(doc.entities)
      .filter((e) => (e.kind === 'furniture' || e.kind === 'outdoor') && types.has(e.type))
      .map((e) => e.id);
    for (const id of ids) this.rebuildEntity(doc, id);
  }
  /** Number of cached materials (tests: no growth under edits). */
  get materialCount() {
    return this.mats.size;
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
  private bucket(levelId: string, b: Bucket, shape: Shape = 'box', finish: FinishId = DEFAULT_BUCKET_FINISH[b]): BucketMesh {
    const n = this.level(levelId);
    const key = meshKey(b, shape, finish);
    let bm = n.buckets.get(key);
    if (!bm) {
      const model = isModelShape(shape) ? this.models.get(shape.split(':')[1]!)?.parts[Number(shape.split(':')[2])] : undefined;
      n.buckets.set(key, (bm = new BucketMesh(b, shape, finish, this.shapes.get(shape), model?.material ?? this.material(b, finish), n.group)));
      bm.visible = bm.mesh.visible = this.shown(b, levelId);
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
    const detail = this.detailMode === 'auto' ? (boxes > this.detailLimit ? 'simple' : 'full') : this.detailMode;
    const detailChanged = detail !== this.detail;
    this.detail = detail;
    this.ctx = partsContext(doc, { openDoors: this.openDoors, doorAmount: this.doorAmount, detail });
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
      // the runs of a ramp follow one another; posts and guards follow the containers, decks, stairs and walks round them
      if ([...ids].some((id) => [prev, doc].some((d) => d.entities[id]?.kind === 'container' || d.entities[id]?.kind === 'outdoor')))
        for (const id in doc.entities) { const e = doc.entities[id]!; if ((e.kind === 'outdoor' && e.type === 'ramp') || hasSupports(e)) ids.add(id); }
      if (detailChanged)
        for (const id in doc.entities) if (doc.entities[id]!.kind === 'container') ids.add(id);
      // another insulation, or a neighbour that came or went: the finished walls stand elsewhere, and what is fixed to them follows
      const lined = new Set(changedBuilds(prev, doc).map((id) => doc.entities[id]!.levelId));
      if (lined.size)
        for (const id in doc.entities) {
          const e = doc.entities[id]!;
          if (e.kind !== 'join' && lined.has(e.levelId)) ids.add(id);
        }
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
    const lit = (e: Entity | undefined) => !!e && (e.kind === 'container' || e.kind === 'wall' || e.kind === 'opening' || e.kind === 'join');
    if (!dirty || !prev || levelsChanged || [...ids].some((id) => lit(doc.entities[id]) || lit(prev.entities[id]))) this.indoorStale = true;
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
    if (this.fixturesOn) {
      const k = (e: Entity | undefined) => e?.kind === 'container' || e?.kind === 'wall' || (!!e && isInteriorStair(e));
      if (!dirty || !prev || levelsChanged || [...ids].some((id) => k(doc.entities[id]) || k(prev.entities[id]))) this.rebuildFixtures();
    }
    this.lastSyncMs = performance.now() - t0;
  }

  /* ------------------------------------------------------------ interior light fixtures (§8) */

  private fixturesOn = false;
  private fixtureLevels = new Map<string, THREE.InstancedMesh[]>();
  private fixtureSpotList: LightSpot[] = [];
  private fixtureGeo: THREE.BufferGeometry[] | null = null;
  private fixtureMats: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] | null = null;
  private fixtureGlow = 0;

  /**
   * Draw ceiling light fixtures (Realistic and Presentation): a flush drum on each light spot of
   * `interiorLightSpots`. Drawing only — never picked, never part of an entity's bounds.
   */
  setLightFixtures(on: boolean) {
    if (on === this.fixturesOn) return;
    this.fixturesOn = on;
    if (on) this.rebuildFixtures();
    else this.clearFixtures();
  }
  /** How bright the fixtures' diffusers glow: 0 (lights off) … 1 (lights on). */
  setFixtureGlow(t: number) {
    this.fixtureGlow = Math.max(0, Math.min(1, t));
    if (this.fixtureMats) this.fixtureMats[1].emissiveIntensity = 0.15 + 2.6 * this.fixtureGlow;
  }
  get fixtureCount() {
    return this.fixturesOn ? this.fixtureSpotList.length : 0;
  }
  private clearFixtures() {
    for (const ms of this.fixtureLevels.values())
      for (const m of ms) {
        m.parent?.remove(m);
        m.dispose();
      }
    this.fixtureLevels.clear();
    this.fixtureSpotList = [];
  }
  private rebuildFixtures() {
    this.clearFixtures();
    if (!this.doc) return;
    if (!this.fixtureGeo) {
      // housing: a shallow drum hanging from the ceiling (top at y = 0); diffuser under it
      this.fixtureGeo = [new THREE.CylinderGeometry(0.17, 0.19, 0.05, 28).translate(0, -0.025, 0), new THREE.CylinderGeometry(0.165, 0.165, 0.008, 28).translate(0, -0.054, 0)];
      const lens = new THREE.MeshStandardMaterial({ color: 0xfff8ee, roughness: 0.6, emissive: 0xffdcae });
      lens.name = 'fixture:lens';
      const housing = new THREE.MeshStandardMaterial({ color: 0xe8e6e2, roughness: 0.45, metalness: 0.2 });
      housing.name = 'fixture:housing';
      this.fixtureMats = [housing, lens];
      this.setFixtureGlow(this.fixtureGlow);
    }
    this.fixtureSpotList = interiorLightSpots(this.doc);
    const byLevel = new Map<string, LightSpot[]>();
    for (const sp of this.fixtureSpotList) {
      const a = byLevel.get(sp.levelId);
      if (a) a.push(sp);
      else byLevel.set(sp.levelId, [sp]);
    }
    for (const [lid, spots] of byLevel) {
      const hide = !this.shown('ceiling', lid);
      const n = this.level(lid);
      const ms = this.fixtureGeo.map((g, k) => {
        const m = new THREE.InstancedMesh(g, this.fixtureMats![k]!, spots.length);
        m.name = k ? 'fixtures:lens' : 'fixtures:housing';
        m.userData.fixtures = true;
        m.userData.key = k ? 'fixture|lens' : 'fixture|housing';
        m.castShadow = false;
        m.receiveShadow = false;
        m.frustumCulled = false;
        m.visible = !hide;
        spots.forEach((sp, i) => m.setMatrixAt(i, tmpMat.makeTranslation(sp.x * M, sp.ceilingMm * M, sp.y * M)));
        m.instanceMatrix.needsUpdate = true;
        n.group.add(m);
        return m;
      });
      this.fixtureLevels.set(lid, ms);
    }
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
      if (e.kind === 'opening' && e.hostId) {
        out.add(e.hostId);
        const n = ctx?.leadsTo?.(id);
        if (n) out.add(n);
      }
      else if (e.kind === 'join') {
        out.add(e.a);
        out.add(e.b);
        // the floor goes on over the line between them: what stands there rises or sinks
        for (const c of [d.entities[e.a], d.entities[e.b]]) if (c?.kind === 'container') touched.push({ levelId: c.levelId, rect: containerRect(c), kind: 'container' });
      } else if (e.kind === 'container') {
        // a door of its own also cuts the wall of the container beside it
        for (const o of ctx?.hosted(id) ?? []) {
          const n = ctx?.leadsTo?.(o.id);
          if (n) out.add(n);
        }
        for (const p of ctx?.partners(id) ?? []) {
          out.add(p.id);
          touched.push({ levelId: p.levelId, rect: containerRect(p), kind: 'container' });
        }
        touched.push({ levelId: e.levelId, rect: containerRect(e), kind: 'container' });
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
        // a wall is drawn up to the lining of a container it ends at, wherever its middle stands
        else if (x.kind === 'wall') {
          const r = entityRect(doc, x);
          if (r && overlaps({ minX: r.minX - WALL_END_MM, minY: r.minY - WALL_END_MM, maxX: r.maxX + WALL_END_MM, maxY: r.maxY + WALL_END_MM }, t.rect)) out.add(xid);
        }
      }
    }
    return out;
  }

  /**
   * Open or close a door, or a container's cargo doors (a view state: the design does not
   * change). The open state (and collision) changes at once; with `animateMs` the leaves swing
   * there over that time, advanced by stepDoors() on each frame.
   */
  setDoorOpen(id: string, open: boolean, animateMs = 0) {
    if (open === this.openDoors.has(id)) return;
    const from = this.doorAmount(id);
    if (open) this.openDoors.add(id);
    else this.openDoors.delete(id);
    const to = open ? 1 : 0;
    // a reversal part way swings back from where the leaf is, in proportion of the time
    if (animateMs > 0 && this.doc) this.doorAnims.set(id, { from, to, t0: performance.now(), ms: animateMs * Math.abs(to - from), now: from });
    else this.doorAnims.delete(id);
    if (this.doc) this.sync(this.doc, [id]);
  }
  /** True while a door swings. */
  get doorsMoving(): boolean {
    return this.doorAnims.size > 0;
  }
  /** Advance swinging doors to time `now` (ms, performance.now()); true while any still moves. */
  stepDoors(now: number): boolean {
    if (!this.doorAnims.size) return false;
    const doc = this.doc;
    const ids: string[] = [];
    for (const [id, a] of this.doorAnims) {
      const k = a.ms > 0 ? Math.min(1, Math.max(0, (now - a.t0) / a.ms)) : 1;
      // ease in and out: a leaf starts and stops gently
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      a.now = a.from + (a.to - a.from) * e;
      if (k >= 1 || !doc?.entities[id]) this.doorAnims.delete(id);
      ids.push(id);
    }
    // only the moving entity redraws (an opening's host and neighbours are unchanged)
    if (doc) for (const id of ids) if (doc.entities[id]) this.rebuildEntity(doc, id);
    return this.doorAnims.size > 0;
  }
  isDoorOpen(id: string) {
    return this.openDoors.has(id);
  }
  /** Ids of the open doors. */
  openDoorIds(): ReadonlySet<string> {
    return this.openDoors;
  }
  /* ------------------------------------------------------------ distance level of detail */

  /** Drawn coarse: a container's openings follow the container. */
  private isFar(doc: Design, e: Entity): boolean {
    if (e.kind === 'opening' && e.hostId && doc.entities[e.hostId]?.kind === 'container') return this.far.has(e.hostId);
    return this.far.has(e.id);
  }
  /** Items distance LOD can change, with their centre in the scene (metres), or null. */
  private lodCenter(doc: Design, e: Entity, out: THREE.Vector3): THREE.Vector3 | null {
    let r: Rect | null = null;
    if (e.kind === 'container') r = containerRect(e);
    else if (e.kind === 'furniture' || (e.kind === 'outdoor' && hasSiteModel(e.type))) r = this.models.has(e.type) && this.modelsOn ? entityRect(doc, e) : null;
    else if (e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].site === 'fence') r = entityRect(doc, e);
    else if (e.kind === 'opening' && e.hostId && doc.entities[e.hostId]?.kind === 'wall') r = entityRect(doc, e);
    if (!r) return null;
    const y = this.levels.get(e.levelId)?.group.position.y ?? 0;
    return out.set(((r.minX + r.maxX) / 2) * M, y + 1.4, ((r.minY + r.maxY) / 2) * M);
  }
  /**
   * Choose near or far for each item from the eye (metres, scene axes) and redraw those that
   * changed, nearest first, at most `budget` per call (the rest on the next call). A band of ±10 %
   * around lodDistanceM keeps items from flickering between levels. `uniformM` (orthographic
   * views): every item is that far. True while changes are left over.
   */
  updateLod(eye: { x: number; y: number; z: number }, budget = 60, uniformM?: number): boolean {
    const doc = this.doc;
    if (!doc) return false;
    const D = this.lodDistanceM;
    const changes: { id: string; d: number }[] = [];
    for (const id of this.far) if (!doc.entities[id]) this.far.delete(id);
    const c = tmpP;
    for (const id in doc.entities) {
      const e = doc.entities[id]!;
      const wasFar = this.far.has(id);
      let isFar = false;
      let d = 0;
      if (D !== null && this.detail === 'full' && this.lodCenter(doc, e, c)) {
        d = uniformM ?? Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z);
        isFar = d > D * (wasFar ? 0.9 : 1.1);
      } else if (!wasFar) continue;
      if (isFar !== wasFar) changes.push({ id, d });
    }
    if (!changes.length) return false;
    changes.sort((a, b) => a.d - b.d);
    const t0 = performance.now();
    for (const { id } of changes.slice(0, budget)) {
      if (this.far.has(id)) this.far.delete(id);
      else this.far.add(id);
      this.rebuildEntity(doc, id);
      // a copy: a rebuild takes the opening out of the set and puts it back
      for (const o of [...(this.hostedBy.get(id) ?? [])]) this.rebuildEntity(doc, o);
    }
    this.lastLodMs = performance.now() - t0;
    return changes.length > budget;
  }
  /** Time of the last distance-LOD redraw (ms). */
  lastLodMs = 0;
  /** Ids drawn coarse by distance now (tests, stats). */
  farIds(): ReadonlySet<string> {
    return this.far;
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
      m.material = sel ? this.selectedGable() : this.material('gable', m.userData.finish as FinishId, m.userData.color as number);
    }
  }
  private selected: THREE.Material | null = null;
  private selectedGable() {
    return (this.selected ??= new THREE.MeshStandardMaterial({ color: COLORS.selected, roughness: 0.9, side: THREE.DoubleSide }));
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
    // how the parts are drawn: container shells get corrugation, posts, castings and doors (near
    // the eye; far ones are drawn as their boxes)
    const vis = this.detail === 'full' && !this.isFar(doc, e) ? 'full' : 'simple';
    // far fences: one box for the run instead of posts, rails and pickets
    if (vis === 'simple' && e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].site === 'fence') raw.splice(0, raw.length, ...siteFarParts(e));
    const model = (e.kind === 'furniture' || (e.kind === 'outdoor' && hasSiteModel(e.type))) && vis === 'full' && this.modelsOn ? this.models.get(e.type) : undefined;
    const parts: (VisualPart | GablePart)[] =
      e.kind === 'container'
        ? containerVisualParts(e, raw as Part[], vis, this.ctx ? doorAmountOf(this.ctx, e.id) : 0)
        : model && e.kind === 'furniture'
          ? furnitureModelParts(e, model, (raw[0] as Part).y0)
          : model && e.kind === 'outdoor'
            ? siteModelParts(e, model)
          : raw.map((p) => (p.bucket === 'gable' ? p : { ...p, shape: 'box' as const }));
    // doors and windows: sashes, sills, casings, flashing, panels, handles, hinges, thresholds
    if (e.kind === 'opening' && e.hostId && vis === 'full') {
      const host = openingHost(doc, e);
      const pl = host ? openingPlacement(e, host) : null;
      if (host && pl) parts.push(...openingVisualParts(e, pl, host, this.heights.get(e.levelId) ?? 2896, this.ctx ?? partsContext(doc)));
    }
    this.entityLevel.set(id, e.levelId);
    const slots: Slot[] = [];
    const finishes = 'finishes' in e ? (e.finishes as Finishes | undefined) : undefined;
    // painted steel is one coat: rails, posts and castings have the colour of the walls
    const coat = e.kind === 'container' ? finishes?.exterior : undefined;
    const steel = coat?.id === 'painted-steel' && coat.color ? finishInstanceColor(coat, 0) : undefined;
    for (const p of parts) {
      if (p.bucket === 'gable') {
        const choice = finishForBucket('gable', finishes, e.kind);
        const m = this.gableMesh(p, choice.id, finishInstanceColor(choice, p.color));
        m.name = id;
        m.userData.entityId = id;
        if (this.flags.selection.has(id)) m.material = this.selectedGable();
        m.visible = this.shown('gable', e.levelId);
        this.level(e.levelId).group.add(m);
        const arr = this.own.get(id) ?? [];
        arr.push(m);
        this.own.set(id, arr);
        continue;
      }
      const choice = (p.bucket === 'door' && doorLeafFinish(e)) || finishForBucket(p.bucket, finishes, e.kind, siteDefaultFinish(e));
      const color = steel !== undefined && p.bucket === 'frame' && p.shape !== 'bar' ? steel : finishInstanceColor(choice, p.color);
      const bm = this.bucket(e.levelId, p.bucket, p.shape, choice.id);
      const index = bm.add(id, partMatrix(p, tmpMat), color, this.shownColor(id, color));
      const key = meshKey(p.bucket, p.shape, choice.id);
      slots.push(p.decor ? { levelId: e.levelId, key, index, decor: true } : { levelId: e.levelId, key, index });
    }
    if (slots.length) this.slots.set(id, slots);
  }

  private gableMesh(p: GablePart, finish: FinishId, color: number): THREE.Mesh {
    const L = p.length * M;
    const S = p.span * M;
    const shape = new THREE.Shape([new THREE.Vector2(-S / 2, 0), new THREE.Vector2(S / 2, 0), new THREE.Vector2(0, p.rise * M)]);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false });
    geo.translate(0, 0, -L / 2);
    const m = new THREE.Mesh(geo, this.material('gable', finish, color));
    m.userData.finish = finish;
    m.userData.color = color;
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
    for (const { m, bucket } of this.mats.values())
      if (bucket !== 'gable') {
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
    this.applyBucketVisibility();
  }
  /**
   * Lift the roof off one level (its roofs, gables and ceilings are not drawn or picked), for a
   * cutaway that shows the rooms of the top visible floor when the floors above are hidden; null
   * puts it back.
   */
  setOpenLevel(levelId: string | null) {
    if (this.openLevel === levelId) return;
    this.openLevel = levelId;
    this.applyBucketVisibility();
  }
  private openLevel: string | null = null;
  /** whether a bucket on a level is drawn: not hidden, and not a roof or ceiling of the open level */
  private shown(b: Bucket | 'gable', levelId: string): boolean {
    return !this.hidden.has(b) && !(levelId === this.openLevel && (b === 'roof' || b === 'gable' || b === 'ceiling' || b === 'overhead'));
  }
  private applyBucketVisibility() {
    for (const [lid, n] of this.levels)
      for (const bm of n.buckets.values()) {
        bm.visible = this.shown(bm.bucket, lid);
        this.applyShade(bm);
      }
    for (const [id, ms] of this.own) for (const m of ms) m.visible = this.shown('gable', this.entityLevel.get(id) ?? '');
    for (const [lid, ms] of this.fixtureLevels) for (const m of ms) m.visible = this.shown('ceiling', lid);
  }
  private keepShade = false;
  private readonly shadeMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  /** Roofs and ceilings that are hidden still keep the sun out (they cast shadows and are not drawn). */
  setKeepRoofShade(on: boolean) {
    if (on === this.keepShade) return;
    this.keepShade = on;
    this.applyBucketVisibility();
  }
  private applyShade(bm: BucketMesh) {
    const shade = this.keepShade && !bm.visible && (bm.bucket === 'roof' || bm.bucket === 'ceiling');
    bm.mesh.visible = bm.visible || shade;
    if (shade !== (bm.mesh.material === this.shadeMat)) bm.mesh.material = shade ? this.shadeMat : isModelShape(bm.shape) ? bm.mesh.material : this.material(bm.bucket, bm.finish);
  }
  /** Meshes that only cast a shadow: left out of passes that draw depth or normals. */
  shadeOnly(): THREE.Object3D[] {
    if (!this.keepShade) return [];
    return [...this.levels.values()].flatMap((n) => [...n.buckets.values()].filter((b) => b.mesh.material === this.shadeMat).map((b) => b.mesh));
  }
  isBucketHidden(b: Bucket | 'gable') {
    return this.hidden.has(b);
  }
  /** Wall see-through: opacity of the container steel, frame, lining and interior walls (0.15…1). */
  setWallOpacity(op: number) {
    this.wallOpacity = Math.min(1, Math.max(0.15, op));
    for (const { m, bucket } of this.mats.values()) if (bucket !== 'gable' && WALL_BUCKETS.has(bucket)) applyOpacity(m, this.wallOpacity);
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
  boundsM(opts: { building?: boolean } = {}): THREE.Box3 {
    const b = new THREE.Box3();
    this.root.updateMatrixWorld(true);
    for (const n of this.levels.values()) {
      if (!n.group.visible) continue;
      for (const bm of n.buckets.values()) {
        if (!bm.count) continue;
        // the building alone: landscaping (trees, fences, paving) left out, for camera framing
        if (opts.building && SITE_BUCKETS.has(bm.bucket)) continue;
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
    return { meshes: meshes + own, instances, entities: new Set([...this.slots.keys(), ...this.own.keys()]).size, levels: this.levels.size, far: this.far.size };
  }

  dispose() {
    this.clearFixtures();
    for (const g of this.fixtureGeo ?? []) g.dispose();
    for (const m of this.fixtureMats ?? []) m.dispose();
    this.fixtureGeo = null;
    this.fixtureMats = null;
    for (const m of this.models.values()) disposeModel(m);
    this.models.clear();
    for (const n of this.levels.values()) for (const b of n.buckets.values()) b.dispose();
    for (const a of this.own.values()) for (const m of a) m.geometry.dispose();
    this.levels.clear();
    this.slots.clear();
    this.own.clear();
    for (const { m } of this.mats.values()) m.dispose();
    this.selected?.dispose();
    this.shadeMat.dispose();
    this.indoor.dispose();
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
    case 'device':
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
