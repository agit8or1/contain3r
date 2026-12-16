/**
 * 3D viewport: renderer, camera, orbit and walk navigation, lights, ground, section box, level
 * isolation, structural overlay, placement ghost, snap guides and the move/rotate gizmo.
 * Scene content comes from @contain3r/render3d (instanced, incremental). Editing gestures live in
 * interaction3d.ts. Renders on demand, not in a loop (except while walking).
 * Units: metres in the scene; plan x → scene x, plan y → scene z, up = scene y.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Design, Entity } from '@contain3r/model/v4';
import type { SnapGuide, SupportResult } from '@contain3r/geometry';
import {
  DEFAULT_WALK,
  DEFAULT_WALK_SETTINGS,
  DesignScene,
  applyLook,
  M,
  buildCollisionWorld,
  buildStructureOverlay,
  doorInReach,
  entityParts,
  findStart,
  partMatrix,
  standAt,
  updateCollisionWorld,
  walkParamsFor,
  walkStep as physicsStep,
  type CollisionWorld,
  type Part,
  type SceneFlags,
  type StructureOverlay,
  type StructureSummary,
  type WalkParams,
  type WalkSettings,
  type WalkState,
} from '@contain3r/render3d';

export type NavMode = 'orbit' | 'walk' | 'fly';

export type LevelMode = 'all' | 'upToActive' | 'activeOnly';
export type GizmoHandle = 'x' | 'z' | 'rotate';

export interface SectionState {
  enabled: boolean;
  /** cut height above ground, metres */
  topM: number;
  /** keep x ≤ this (metres) when set */
  maxXM: number | null;
  /** keep z ≤ this (metres) when set */
  maxZM: number | null;
}

/** Fly speed, metres per second at the default walking speed (Shift: ×3). */
export const WALK_SPEED = 2.5;
/** Vertical field of view while orbiting (walk and fly use the walk setting). */
export const ORBIT_FOV_DEG = 45;

export class Viewport3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(ORBIT_FOV_DEG, 1, 0.1, 5000);
  readonly controls: OrbitControls;
  readonly design = new DesignScene();
  private ground: THREE.Mesh;
  private grid: THREE.GridHelper | null = null;
  private sun: THREE.DirectionalLight;
  private raf = 0;
  private fitted = false;
  private boundsKey = '';
  private bounds = new THREE.Box3(new THREE.Vector3(-6, 0, -6), new THREE.Vector3(6, 3, 6));
  private structure: StructureOverlay | null = null;
  private ghost = new THREE.Group();
  private ghostMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, depthWrite: false });
  private guides: THREE.LineSegments | null = null;
  private gizmo = new THREE.Group();
  private gizmoBase = new THREE.Vector3();
  private gizmoMats: THREE.Material[] = [];
  private gizmoGeos: THREE.BufferGeometry[] = [];
  section: SectionState = { enabled: false, topM: 100, maxXM: null, maxZM: null };
  sectionPlanes: THREE.Plane[] = [];
  levelMode: LevelMode = 'all';
  private activeLevel: string | null = null;
  private levelOrder: string[] = [];
  /** orbit: edit; walk: grounded first person with collisions; fly: free movement */
  nav: NavMode = 'orbit';
  get walking() {
    return this.nav !== 'orbit';
  }
  walkParams: WalkParams = { ...DEFAULT_WALK };
  walkSettings: WalkSettings = { ...DEFAULT_WALK_SETTINGS };
  reducedMotion = false;
  /** on-screen joystick input (−1…1), added to the keys */
  stick = { forward: 0, strafe: 0 };
  /** the mouse is captured (pointer lock): moving it looks around, a click acts at the centre */
  pointerLocked = false;
  onPointerLockChange: (locked: boolean) => void = () => {};
  walker: WalkState | null = null;
  world: CollisionWorld | null = null;
  private doc: Design | null = null;
  private walkKeys = new Set<string>();
  private walkLast = 0;
  private yaw = 0;
  private pitch = 0;
  private disposers: (() => void)[] = [];
  lastBuildMs = 0;
  onRender: () => void = () => {};

  constructor(
    readonly canvas: HTMLCanvasElement,
    dark: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.setTheme(dark);
    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.1));
    this.sun = new THREE.DirectionalLight(0xffffff, 1.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.scene.add(this.sun, this.sun.target);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x5f7f4a, roughness: 1 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.02;
    this.ground.receiveShadow = true;
    this.ground.name = 'ground';
    this.ghost.name = 'ghost';
    this.scene.add(this.ground, this.design.root, this.ghost, this.gizmo);
    this.buildGizmo();
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.screenSpacePanning = false;
    this.controls.addEventListener('change', () => this.requestRender());
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (!this.walking) return;
      const k = e.key.toLowerCase();
      if (this.nav === 'walk' && k === 'e' && down) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) this.toggleDoorAhead();
        return;
      }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'q', 'e'].includes(k)) {
        if (down) this.walkKeys.add(k);
        else this.walkKeys.delete(k);
        if (k !== 'shift') {
          e.preventDefault();
          e.stopImmediatePropagation(); // walking keys must not reach the editor shortcuts
        }
        this.requestRender();
      }
    };
    const kd = (e: KeyboardEvent) => onKey(e, true);
    const ku = (e: KeyboardEvent) => onKey(e, false);
    window.addEventListener('keydown', kd, true);
    window.addEventListener('keyup', ku, true);
    this.disposers.push(() => window.removeEventListener('keydown', kd, true), () => window.removeEventListener('keyup', ku, true));
    const lockChange = () => {
      const locked = document.pointerLockElement === canvas;
      if (locked === this.pointerLocked) return;
      this.pointerLocked = locked;
      this.onPointerLockChange(locked);
    };
    const lockMove = (e: MouseEvent) => {
      if (this.pointerLocked && this.walking) this.look(e.movementX, e.movementY);
    };
    document.addEventListener('pointerlockchange', lockChange);
    document.addEventListener('mousemove', lockMove);
    this.disposers.push(
      () => document.removeEventListener('pointerlockchange', lockChange),
      () => document.removeEventListener('mousemove', lockMove),
      () => this.unlockPointer(),
    );
  }

  /** Capture the mouse for looking around (walk and fly). Needs a user gesture; false when unsupported. */
  lockPointer(): boolean {
    if (!this.walking || typeof this.canvas.requestPointerLock !== 'function') return false;
    try {
      const r = this.canvas.requestPointerLock() as unknown;
      if (r instanceof Promise) r.catch(() => {});
    } catch {
      return false;
    }
    return true;
  }
  unlockPointer() {
    if (typeof document !== 'undefined' && document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }

  /** Walk settings (eye height, speed, field of view, look, reduced motion). */
  setWalkSettings(ws: WalkSettings, reducedMotion: boolean) {
    this.walkSettings = { ...ws };
    this.reducedMotion = reducedMotion;
    this.walkParams = walkParamsFor(ws, reducedMotion);
    if (this.walking) this.applyFov();
    this.placeEye();
    this.requestRender();
  }
  private applyFov() {
    const fov = this.walking ? this.walkSettings.fovDeg : ORBIT_FOV_DEG;
    if (this.camera.fov === fov) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }
  /** On-screen joystick input; zero stops. */
  setStick(forward: number, strafe: number) {
    this.stick = { forward, strafe };
    this.requestRender();
  }

  setTheme(dark: boolean) {
    this.scene.background = new THREE.Color(dark ? 0x0b1220 : 0xe2e8f0);
    this.requestRender();
  }

  resize(w: number, h: number, dpr: number) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  requestRender() {
    if (this.raf) return;
    this.raf = requestAnimationFrame((t) => {
      this.raf = 0;
      if (this.nav === 'fly') this.flyStep(t);
      else if (this.nav === 'walk') this.physicsFrame(t);
      this.renderNow();
      if ((this.nav === 'fly' && (this.walkKeys.size || this.stickActive())) || (this.nav === 'walk' && this.walkerMoving())) this.requestRender();
    });
  }
  renderNow() {
    this.scaleGizmo();
    this.renderer.render(this.scene, this.camera);
    this.onRender();
  }

  /* ------------------------------------------------------------ content */

  /**
   * Bring the scene in line with the design. `dirty` = changed ids (all if omitted).
   * `committed` = false for drag previews: bounds, ground and shadows are left alone.
   */
  sync(doc: Design, dirty?: Iterable<string>, flags: Partial<SceneFlags> = {}, committed = true) {
    const t0 = performance.now();
    this.doc = doc;
    this.design.sync(doc, dirty, flags);
    if (this.world && committed) this.world = buildCollisionWorld(doc, { openDoors: this.design.openDoorIds(), detail: this.design.detailLevel() });
    this.levelOrder = doc.levels.map((l) => l.id);
    if (!this.activeLevel || !this.levelOrder.includes(this.activeLevel)) this.activeLevel = this.levelOrder[0] ?? null;
    this.applyLevelMode();
    if (committed) this.updateBounds();
    this.lastBuildMs = performance.now() - t0;
    this.requestRender();
  }

  setFlags(flags: Partial<SceneFlags>) {
    this.design.setFlags(flags);
    this.requestRender();
  }

  setLevels(mode: LevelMode, activeLevelId: string) {
    this.levelMode = mode;
    this.activeLevel = activeLevelId;
    this.applyLevelMode();
    this.updateBounds();
    this.requestRender();
  }
  private applyLevelMode() {
    const ai = this.activeLevel ? this.levelOrder.indexOf(this.activeLevel) : 0;
    this.design.setLevelVisible((lid, i) => this.levelMode === 'all' || (this.levelMode === 'upToActive' ? i <= ai : lid === this.activeLevel));
    if (this.structure) this.structure.group.visible = true;
  }

  /** Structural overlay (preliminary screen). Pass null to hide. */
  setStructure(data: { doc: Design; support: readonly SupportResult[]; elevationsMm: readonly number[] } | null): StructureSummary | null {
    if (this.structure) {
      this.scene.remove(this.structure.group);
      this.structure.dispose();
      this.structure = null;
    }
    if (data) {
      this.structure = buildStructureOverlay(data.doc, data.support, data.elevationsMm);
      this.scene.add(this.structure.group);
    }
    this.requestRender();
    return this.structure?.summary ?? null;
  }

  /** Section box: a horizontal cut and optional vertical cuts. Back faces show inside cut boxes. */
  setSection(s: SectionState) {
    this.section = s;
    const planes: THREE.Plane[] = [];
    if (s.enabled) {
      planes.push(new THREE.Plane(new THREE.Vector3(0, -1, 0), s.topM));
      if (s.maxXM !== null) planes.push(new THREE.Plane(new THREE.Vector3(-1, 0, 0), s.maxXM));
      if (s.maxZM !== null) planes.push(new THREE.Plane(new THREE.Vector3(0, 0, -1), s.maxZM));
    }
    this.sectionPlanes = planes;
    this.renderer.clippingPlanes = planes;
    this.design.setDoubleSided(s.enabled);
    this.requestRender();
  }

  /** Design bounds in metres (visible levels). */
  get designBounds(): THREE.Box3 {
    return this.bounds.clone();
  }

  private updateBounds() {
    const b = this.design.boundsM();
    const empty = b.isEmpty();
    if (empty) b.set(new THREE.Vector3(-6, 0, -6), new THREE.Vector3(6, 3, 6));
    const key = [b.min.x, b.min.z, b.max.x, b.max.y, b.max.z].map((v) => v.toFixed(1)).join(',');
    this.bounds = b;
    if (key === this.boundsKey && this.fitted) return;
    this.boundsKey = key;
    const size = Math.max(b.max.x - b.min.x, b.max.z - b.min.z, 12);
    const cx = (b.min.x + b.max.x) / 2;
    const cz = (b.min.z + b.max.z) / 2;
    this.ground.scale.set(size * 4, size * 4, 1);
    this.ground.position.set(cx, -0.02, cz);
    if (this.grid) {
      this.scene.remove(this.grid);
      this.grid.geometry.dispose();
      (this.grid.material as THREE.Material).dispose();
    }
    const step = 3.048; // 10 ft
    const n = Math.min(400, Math.ceil((size * 2) / step));
    this.grid = new THREE.GridHelper(n * step, n, 0x334155, 0x334155);
    (this.grid.material as THREE.Material).transparent = true;
    (this.grid.material as THREE.Material).opacity = 0.25;
    this.grid.position.set(cx, -0.01, cz);
    this.scene.add(this.grid);
    const s = this.sun.shadow.camera;
    const reach = Math.max(size, b.max.y) * 0.75 + 5;
    s.left = s.bottom = -reach;
    s.right = s.top = reach;
    s.near = 0.5;
    s.far = reach * 6;
    s.updateProjectionMatrix();
    this.sun.position.set(cx + reach, reach * 2, cz + reach * 0.6);
    this.sun.target.position.set(cx, 0, cz);
    this.camera.far = Math.max(2000, size * 20);
    this.camera.updateProjectionMatrix();
    if (!this.fitted) {
      this.fit();
      this.fitted = !empty; // keep auto-framing until there is something to frame
    }
  }

  /** Frame the whole design (or a box in metres). */
  fit(box?: THREE.Box3) {
    if (this.walking) this.setWalk(false);
    const b = box ?? this.bounds;
    const size = Math.max(b.max.x - b.min.x, b.max.z - b.min.z, b.max.y - b.min.y, box ? 4 : 12);
    const c = b.getCenter(new THREE.Vector3());
    const dist = size * (box ? 1.6 : 1.3);
    this.camera.position.set(c.x + dist * 0.6, c.y + dist * 0.7, c.z + dist);
    this.controls.target.set(c.x, box ? c.y : 0, c.z);
    this.controls.maxDistance = Math.max(50, size * 10);
    this.controls.update();
    this.fitted = true;
    this.requestRender();
  }

  /* ------------------------------------------------------------ walk mode */

  /** Walk (grounded, with collisions) on or off; kept for callers that only know on/off. */
  setWalk(on: boolean, levelElevationMm = 0) {
    this.setNav(on ? 'walk' : 'orbit', levelElevationMm);
  }

  /**
   * Navigation mode. Walk starts at `start` (a plan point, mm) or at the orbit target when the
   * body fits there, else in front of the first exterior door (findStart); fly starts at eye
   * height above the active level, as the old walk mode did. Returns false when a given `start`
   * had no room to stand and the walk began at the entrance instead.
   */
  setNav(mode: NavMode, levelElevationMm = 0, start?: { x: number; y: number }): boolean {
    if (mode === this.nav && !start) return true;
    const was = this.nav;
    this.nav = mode;
    this.controls.enabled = mode === 'orbit';
    this.walkKeys.clear();
    this.walkLast = 0;
    this.stick = { forward: 0, strafe: 0 };
    this.applyFov();
    if (mode === 'orbit') {
      this.unlockPointer();
      this.walker = null;
      this.world = null;
      const fwd = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation);
      this.controls.target.copy(this.camera.position).addScaledVector(fwd, 5);
      this.controls.update();
      this.requestRender();
      return true;
    }
    if (was === 'orbit') {
      const t = this.controls.target;
      const dir = new THREE.Vector3().subVectors(t, this.camera.position);
      this.yaw = Math.atan2(-dir.x, -dir.z);
      this.pitch = 0;
    }
    if (mode === 'fly') {
      this.walker = null;
      this.world = null;
      if (was === 'orbit') this.camera.position.set(this.controls.target.x, (levelElevationMm + this.walkSettings.eyeMm) * M, this.controls.target.z);
      this.applyLook();
      this.requestRender();
      return true;
    }
    // walk
    const doc = this.doc;
    this.world = doc ? buildCollisionWorld(doc, { openDoors: this.design.openDoorIds(), detail: this.design.detailLevel() }) : null;
    let spot: { x: number; z: number; feet: number } | null = null;
    if (this.world) {
      const p = start ?? (was === 'orbit' ? { x: this.controls.target.x / M, y: this.controls.target.z / M } : { x: this.camera.position.x / M, y: this.camera.position.z / M });
      spot = standAt(this.world, p.x, p.y, levelElevationMm, this.walkParams);
      if (!spot && doc) {
        const f = findStart(this.world, doc, this.walkParams);
        spot = f;
        this.yaw = f.yaw;
        this.pitch = 0;
      }
    }
    spot ??= { x: this.controls.target.x / M, z: this.controls.target.z / M, feet: levelElevationMm };
    const honoured = !start || (spot.x === start.x && spot.z === start.y);
    this.walker = { x: spot.x, z: spot.z, feet: spot.feet, vx: 0, vz: 0, vy: 0, grounded: true };
    this.placeEye();
    this.requestRender();
    return honoured;
  }

  /** Back outside in front of the entrance (or beside the design). */
  returnOutside() {
    if (this.nav !== 'walk' || !this.world || !this.doc) return;
    const f = findStart(this.world, this.doc, this.walkParams);
    this.walker = { x: f.x, z: f.z, feet: f.feet, vx: 0, vz: 0, vy: 0, grounded: true };
    this.yaw = f.yaw;
    this.pitch = 0;
    this.placeEye();
    this.requestRender();
  }

  /** Open or close a door (view state only: nothing in the design changes). */
  toggleDoor(id: string): boolean {
    const open = !this.design.isDoorOpen(id);
    this.design.setDoorOpen(id, open);
    if (this.world && this.doc) updateCollisionWorld(this.world, this.doc, [id], { openDoors: this.design.openDoorIds(), detail: this.design.detailLevel() });
    this.requestRender();
    return open;
  }
  /** The door in front of the walker within reach, toggled; returns its id or null. */
  toggleDoorAhead(): string | null {
    if (!this.world || !this.walker) return null;
    const id = doorInReach(this.world, this.walker, this.yaw);
    if (id) this.toggleDoor(id);
    return id;
  }
  /** A click in walk mode: toggles the door under the pointer when it is within 3 m. */
  clickInWalk(px: number, py: number): string | null {
    const doc = this.doc;
    if (!doc) return null;
    const hit = this.design.pick(this.ray(px, py), this.sectionPlanes);
    if (!hit || hit.point.distanceTo(this.camera.position) > 3) return null;
    const e = doc.entities[hit.id];
    if (e?.kind !== 'opening' || !e.hostId) return null;
    const isDoor = ['door', 'doubleDoor', 'slidingDoor'].includes(e.type);
    if (!isDoor) return null;
    this.toggleDoor(e.id);
    return e.id;
  }

  look(dxPx: number, dyPx: number) {
    const l = applyLook(this.yaw, this.pitch, dxPx, dyPx, this.walkSettings);
    this.yaw = l.yaw;
    this.pitch = l.pitch;
    this.applyLook();
    this.requestRender();
  }
  private applyLook() {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
  private placeEye() {
    const w = this.walker;
    if (!w) return;
    this.camera.position.set(w.x * M, (w.feet + this.walkParams.eyeMm) * M, w.z * M);
    this.applyLook();
  }
  private walkerMoving() {
    const w = this.walker;
    return !!w && (this.walkKeys.size > 0 || this.stickActive() || !w.grounded || Math.hypot(w.vx, w.vz) > 1);
  }
  private stickActive() {
    return this.stick.forward !== 0 || this.stick.strafe !== 0;
  }
  private physicsFrame(t: number) {
    const dt = this.walkLast ? (t - this.walkLast) / 1000 : 0;
    this.walkLast = this.walkerMoving() ? t : 0;
    if (!dt || !this.walker || !this.world) return;
    const k = this.walkKeys;
    const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
    const forward = clamp1((k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) + this.stick.forward);
    const strafe = clamp1((k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0) + this.stick.strafe);
    this.walker = physicsStep(this.world, this.walker, { forward, strafe, run: k.has('shift'), yaw: this.yaw }, dt, this.walkParams);
    this.placeEye();
  }
  /** Free flight (no collisions): the former walk mode. */
  private flyStep(t: number) {
    const dt = this.walkLast ? Math.min(0.25, (t - this.walkLast) / 1000) : 0;
    this.walkLast = this.walkKeys.size || this.stickActive() ? t : 0;
    if (!dt) return;
    const k = this.walkKeys;
    const base = (WALK_SPEED * this.walkSettings.speedMps) / DEFAULT_WALK_SETTINGS.speedMps;
    const v = base * (k.has('shift') && !this.reducedMotion ? 3 : 1) * dt;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const p = this.camera.position;
    if (k.has('w') || k.has('arrowup')) p.addScaledVector(fwd, v);
    if (k.has('s') || k.has('arrowdown')) p.addScaledVector(fwd, -v);
    if (k.has('d') || k.has('arrowright')) p.addScaledVector(right, v);
    if (k.has('a') || k.has('arrowleft')) p.addScaledVector(right, -v);
    p.addScaledVector(fwd, v * this.stick.forward).addScaledVector(right, v * this.stick.strafe);
    if (k.has('e')) p.y += v;
    if (k.has('q')) p.y = Math.max(0.3, p.y - v);
  }

  /* ------------------------------------------------------------ picking helpers */

  /** Raycaster through a canvas-relative pixel. */
  ray(px: number, py: number): THREE.Raycaster {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2((px / Math.max(1, r.width)) * 2 - 1, -(py / Math.max(1, r.height)) * 2 + 1);
    const rc = new THREE.Raycaster();
    // the camera may have moved since the last frame (walking, a click before the next render)
    this.camera.updateMatrixWorld();
    rc.setFromCamera(ndc, this.camera);
    return rc;
  }
  /** Plan point (mm) where a ray meets the horizontal plane at `elevationMm`, or null. */
  planPoint(rc: THREE.Raycaster, elevationMm: number): { x: number; y: number } | null {
    const hit = rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -elevationMm * M), new THREE.Vector3());
    return hit ? { x: hit.x / M, y: hit.z / M } : null;
  }
  /** Millimetres per screen pixel at a world point (for snap tolerances). */
  mmPerPixel(at: THREE.Vector3): number {
    const d = this.camera.position.distanceTo(at);
    const h = Math.max(1, this.canvas.getBoundingClientRect().height);
    return ((2 * d * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / h) / M;
  }

  /* ------------------------------------------------------------ ghost, guides, gizmo */

  setGhost(doc: Design | null, e: Entity | null, levelHeightMm = 2896, elevationMm = 0) {
    for (const c of [...this.ghost.children]) this.ghost.remove(c);
    if (doc && e) {
      for (const p of entityParts(doc, e, levelHeightMm)) {
        if (p.bucket === 'gable') continue;
        const m = new THREE.Mesh(this.design.box, this.ghostMat);
        partMatrix(p as Part, m.matrix);
        m.matrixAutoUpdate = false;
        this.ghost.add(m);
      }
      this.ghost.position.y = elevationMm * M;
    }
    this.requestRender();
  }

  setGuides(guides: readonly SnapGuide[], elevationMm: number) {
    if (this.guides) {
      this.scene.remove(this.guides);
      this.guides.geometry.dispose();
      (this.guides.material as THREE.Material).dispose();
      this.guides = null;
    }
    if (guides.length) {
      const y = elevationMm * M + 0.02;
      const pts: number[] = [];
      for (const g of guides) {
        if (g.axis === 'x') pts.push(g.at * M, y, g.from * M, g.at * M, y, g.to * M);
        else pts.push(g.from * M, y, g.at * M, g.to * M, y, g.at * M);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.guides = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xf43f5e, depthTest: false }));
      this.guides.renderOrder = 20;
      this.scene.add(this.guides);
    }
    this.requestRender();
  }

  private buildGizmo() {
    this.gizmo.name = 'gizmo';
    this.gizmo.visible = false;
    const mk = (color: number) => {
      const m = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 });
      this.gizmoMats.push(m);
      return m;
    };
    const shaft = new THREE.CylinderGeometry(0.03, 0.03, 1, 12);
    const head = new THREE.ConeGeometry(0.09, 0.25, 16);
    const ring = new THREE.TorusGeometry(0.75, 0.035, 8, 48);
    this.gizmoGeos.push(shaft, head, ring);
    const arrow = (handle: GizmoHandle, color: number, rotZ: number, rotY: number) => {
      const g = new THREE.Group();
      const mat = mk(color);
      const s = new THREE.Mesh(shaft, mat);
      s.position.y = 0.5;
      const h = new THREE.Mesh(head, mat);
      h.position.y = 1.1;
      g.add(s, h);
      g.rotation.set(0, rotY, rotZ, 'YXZ');
      g.traverse((o) => {
        o.userData.handle = handle;
        o.renderOrder = 30;
      });
      this.gizmo.add(g);
    };
    arrow('x', 0xef4444, -Math.PI / 2, 0); // +x
    arrow('z', 0x3b82f6, -Math.PI / 2, -Math.PI / 2); // +z (plan +y, south)
    const r = new THREE.Mesh(ring, mk(0xfacc15));
    r.rotation.x = Math.PI / 2;
    r.userData.handle = 'rotate';
    r.renderOrder = 30;
    this.gizmo.add(r);
  }
  /** Show the gizmo at a plan point (mm) on a level, or hide it. */
  setGizmo(at: { x: number; y: number; elevationMm: number } | null) {
    this.gizmo.visible = !!at && !this.walking;
    if (at) this.gizmoBase.set(at.x * M, at.elevationMm * M + 0.05, at.y * M);
    this.requestRender();
  }
  private scaleGizmo() {
    if (!this.gizmo.visible) return;
    this.gizmo.position.copy(this.gizmoBase);
    const s = this.camera.position.distanceTo(this.gizmoBase) * 0.09;
    this.gizmo.scale.setScalar(Math.max(0.2, s));
  }
  /** Client coordinates of a gizmo handle (tests, accessibility hints). */
  handleScreen(handle: GizmoHandle): { x: number; y: number } | null {
    if (!this.gizmo.visible) return null;
    this.scaleGizmo();
    this.gizmo.updateMatrixWorld(true);
    let target: THREE.Object3D | null = null;
    this.gizmo.traverse((o) => {
      if (!target && o.userData.handle === handle && (o as THREE.Mesh).isMesh) target = o;
    });
    if (!target) return null;
    const p = new THREE.Vector3();
    if (handle === 'rotate') p.set(0.75, 0, 0).applyMatrix4((target as THREE.Object3D).matrixWorld);
    else (target as THREE.Object3D).getWorldPosition(p);
    p.project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }
  pickGizmo(rc: THREE.Raycaster): GizmoHandle | null {
    if (!this.gizmo.visible) return null;
    this.scaleGizmo();
    this.gizmo.updateMatrixWorld(true);
    const h = rc.intersectObject(this.gizmo, true)[0];
    return (h?.object.userData.handle as GizmoHandle | undefined) ?? null;
  }

  /* ------------------------------------------------------------ info */

  stats() {
    const info = this.renderer.info;
    const s = this.design.stats();
    return { ...s, objects: s.entities, geometries: info.memory.geometries, textures: info.memory.textures, calls: info.render.calls, triangles: info.render.triangles };
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    for (const d of this.disposers) d();
    this.controls.dispose();
    this.setStructure(null);
    this.setGuides([], 0);
    this.design.dispose();
    this.ghostMat.dispose();
    for (const m of this.gizmoMats) m.dispose();
    for (const g of this.gizmoGeos) g.dispose();
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
    if (this.grid) {
      this.grid.geometry.dispose();
      (this.grid.material as THREE.Material).dispose();
    }
    this.renderer.dispose();
  }
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
