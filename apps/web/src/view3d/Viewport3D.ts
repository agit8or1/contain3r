/**
 * 3D viewport: renderer, camera, orbit and walk navigation, lights, ground, section box, level
 * isolation, structural overlay, placement ghost, snap guides and the move/rotate gizmo.
 * Scene content comes from @contain3r/render3d (instanced, incremental). Editing gestures live in
 * interaction3d.ts. Renders on demand, not in a loop (except while walking).
 * Units: metres in the scene; plan x → scene x, plan y → scene z, up = scene y.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Accumulator, halton } from './accumulate';
import type { StudioView } from './pictures';
import { AmbientOcclusion } from './ao';
import { doorOperation, emptyDesign, levelElevationsMm, type Design, type Entity, type Viewpoint } from '@contain3r/model/v4';
import type { SnapGuide, SupportResult } from '@contain3r/geometry';
import {
  DEFAULT_WALK,
  DEFAULT_WALK_SETTINGS,
  FLY_EASE_RATE,
  FLY_EASE_RATE_REDUCED,
  FLY_PITCH_LIMIT_RAD,
  FLY_SPEED_MUL,
  PITCH_LIMIT_RAD,
  flyEase,
  flyTarget,
  DesignScene,
  applyLook,
  M,
  NavPlanner,
  PATH_FAILURE_TEXT,
  TourPlayer,
  buildCollisionWorld,
  doorsOnPath,
  goalPoint,
  planTour,
  viewpointLook,
  viewpointStand,
  worldBounds,
  DEFAULT_VIEW3D,
  EXPLODE_GAP_MM,
  hiddenBuckets,
  orthoHalfSize,
  pickableBucket,
  levelAtFeet,
  minimapShapes,
  type MinimapShape,
  buildStructureOverlay,
  buildConstructionLayers,
  buildDrainageArrows,
  type ConstructionOverlay,
  type LayersGroup,
  type DrainageArrowInput,
  doorInReach,
  entityParts,
  findStart,
  partMatrix,
  standAt,
  updateCollisionWorld,
  walkParamsFor,
  walkStep as physicsStep,
  type CollisionWorld,
  type NavPoint,
  type Part,
  type SceneFlags,
  type TourStopPlan,
  type StructureOverlay,
  type StructureSummary,
  type WalkParams,
  type WalkSettings,
  type WalkState,
  type Bucket,
  type PickHit,
  type View3DSettings,
  DEFAULT_RENDER,
  createFinishMaterial,
  effectiveQuality,
  environmentFor,
  modeConfig,
  sunOf,
  motionAfter,
  MOTION_PIXELS,
  MOTION_REST_MS,
  MOTION_START,
  type MotionState,
  groundMean,
  naturalGround,
  autoQuality,
  SCENERY,
  Surroundings,
  type GpuInfo,
  type ModeConfig,
  type Quality,
  type RenderSettings,
  framedShape,
  framedView,
  presetView,
  lerpView,
  transitionMs,
  screenshotScale,
  type CameraPreset,
  type CameraView,
  doorFace,
  hasCargoDoors,
  partsContext,
  hasSiteModel,
} from '@contain3r/render3d';
import { containerRect } from '@contain3r/geometry';
import { TextureLibrary } from './textures';
import { ModelLibrary } from './models';

export type NavMode = 'orbit' | 'walk' | 'fly';

/** How long a door leaf and a pair of cargo doors take to swing open (none with reduced motion). */
export const DOOR_SWING_MS = 700;
export const CARGO_SWING_MS = 1800;

/** What the automatic walk is doing, for the toolbar (changes only, not every frame). */
export interface AutoWalkInfo {
  active: boolean;
  status: 'playing' | 'paused' | 'done' | 'stuck' | 'idle';
  /** "Walking to …", the tour name */
  label: string;
  stop: number;
  stops: number;
  phase: 'walk' | 'turn' | 'dwell';
}
const IDLE_WALK: AutoWalkInfo = { active: false, status: 'idle', label: '', stop: 0, stops: 0, phase: 'walk' };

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

/**
 * three's neutral tone curve takes the darkest channel off dark colours (it expects a sheen that
 * shaded surfaces do not have): graphite came out navy, dark timber red. Without that step the
 * curve leaves colours as they are and only rolls off the highlights.
 */
const TOE = 'float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;';
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(TOE, 'float offset = 0.0;');
const DOLLHOUSE_DIR: [number, number, number] = [0.42, 1.05, 0.72];
/** Strength of the drawn sun against the sky's light. */
const SUN_GAIN = 1.25;
/** Direction of the brightest part of a sky picture, atan2(z, x). */
function brightestAngle(t: THREE.Texture): number {
  const { data, width: w, height: h } = t.image as { data: Uint16Array | Float32Array; width: number; height: number };
  const at = (i: number) => (data instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat(data[i]!) : data[i]!);
  const sum = new Float64Array(72);
  const step = Math.max(1, w >> 9);
  for (let y = 0; y < h / 2; y += step) for (let x = 0; x < w; x += step) sum[Math.floor((x / w) * 72)]! += at((y * w + x) * 4 + 1) ** 2;
  return ((sum.indexOf(Math.max(...sum)) + 0.5) / 72 - 0.5) * 2 * Math.PI;
}
/**
 * The light of a sky picture. Its blue is mostly taken out, as a camera's white balance does:
 * otherwise everything in the shade, such as graphite steel, reads as navy. The visible sky keeps its colour.
 */
function skyLight(pmrem: THREE.PMREMGenerator, hdr: THREE.DataTexture, keep = 0.35): THREE.WebGLRenderTarget {
  const src = hdr.image.data as Uint16Array | Float32Array;
  const half = src instanceof Uint16Array;
  const out = src.slice();
  for (let i = 0; i + 3 < src.length; i += 4) {
    const c = [0, 1, 2].map((k) => (half ? THREE.DataUtils.fromHalfFloat(src[i + k]!) : src[i + k]!)) as [number, number, number];
    const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    for (let k = 0; k < 3; k++) {
      const v = l + (c[k]! - l) * keep;
      out[i + k] = half ? THREE.DataUtils.toHalfFloat(Math.min(65504, v)) : v;
    }
  }
  const t = hdr.clone();
  t.image = { ...hdr.image, data: out } as typeof hdr.image;
  t.needsUpdate = true;
  const target = pmrem.fromEquirectangular(t);
  t.dispose();
  return target;
}
/** Mean colour of a sky picture just above its horizon, linear. */
function horizonColor(t: THREE.Texture): THREE.Color {
  const { data, width: w, height: h } = t.image as { data: Uint16Array | Float32Array; width: number; height: number };
  const at = (i: number) => (data instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat(data[i]!) : data[i]!);
  const c = [0, 0, 0];
  let n = 0;
  const y = Math.floor(h * (t.flipY ? 0.485 : 0.485));
  for (let x = 0; x < w; x += Math.max(1, w >> 7), n++) for (let k = 0; k < 3; k++) c[k]! += Math.min(4, at((y * w + x) * 4 + k));
  return new THREE.Color(c[0]! / n, c[1]! / n, c[2]! / n);
}

export class Viewport3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  /** the perspective camera (orbit, walk and fly) */
  readonly camera = new THREE.PerspectiveCamera(ORBIT_FOV_DEG, 1, 0.1, 5000);
  /** the orthographic camera, used while orbiting with the orthographic projection */
  readonly ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, -2000, 5000);
  /** view settings (§7): hidden categories, wall opacity, projection, exploded levels, mini-map */
  viewSettings: View3DSettings = { ...DEFAULT_VIEW3D, hidden: [] };
  private hiddenSet = new Set<Bucket | 'gable'>();
  /** the camera the view is drawn and picked with */
  get view(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    return this.orthoActive ? this.ortho : this.camera;
  }
  private get orthoActive() {
    return this.viewSettings.projection === 'orthographic' && this.nav === 'orbit';
  }
  /** levels are pulled apart (editing gestures are paused) */
  get exploded() {
    return this.viewSettings.explode && this.nav === 'orbit';
  }
  /** what a click can select: not hidden, not see-through walls */
  readonly canPick = (b: Bucket | 'gable') => pickableBucket(b, this.viewSettings, this.hiddenSet);
  /** Nearest entity under a ray, honouring the section box and the view settings. */
  pickAt(rc: THREE.Raycaster): PickHit | null {
    return this.design.pick(rc, this.sectionPlanes, this.canPick);
  }
  readonly controls: OrbitControls;
  readonly design = new DesignScene();
  private ground: THREE.Mesh;
  private grid: THREE.GridHelper | null = null;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  /** vendored textures, procedural maps and HDR environments */
  readonly textures = new TextureLibrary();
  /** vendored CC0 furniture models (Realistic and Presentation) */
  readonly models = new ModelLibrary();
  private pmrem: THREE.PMREMGenerator;
  private envTargets = new Map<string, THREE.WebGLRenderTarget>();
  private envRequest = '';
  /** rendering mode, quality and lighting (§7, §10, §12) */
  renderSettings: RenderSettings = { ...DEFAULT_RENDER };
  readonly gpu: GpuInfo;
  quality: Quality = 'medium';
  modeCfg: ModeConfig;
  private dark = true;
  private size = { w: 1, h: 1, dpr: 1 };
  private groundPlain: THREE.Material;
  private groundMats = new Map<string, THREE.Material>();
  onTextureStatus: (s: { requested: number; loaded: number; failed: number }) => void = () => {};
  private raf = 0;
  private fitted = false;
  private boundsKey = '';
  private bounds = new THREE.Box3(new THREE.Vector3(-6, 0, -6), new THREE.Vector3(6, 3, 6));
  private structure: StructureOverlay | null = null;
  private structureHidden: readonly string[] = [];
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
  /** automatic walks: a planner kept for the walk (doors planned open), warmed in idle time */
  private planner: NavPlanner | null = null;
  private plannerWarm = 0;
  private tour: TourPlayer | null = null;
  private tourName = '';
  private route: THREE.Line | null = null;
  private routePts: readonly NavPoint[] = [];
  /** the level the walker stands on changed (the active level follows it) */
  onWalkLevel: (levelId: string) => void = () => {};
  private walkLevel = '';
  /** 0.25…1 of the walking speed for automatic walks and tours */
  tourSpeed = 1;
  autoWalk: AutoWalkInfo = IDLE_WALK;
  onAutoWalk: (info: AutoWalkInfo) => void = () => {};
  lastBuildMs = 0;
  onRender: () => void = () => {};

  constructor(
    readonly canvas: HTMLCanvasElement,
    dark: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // physically based output: ACES filmic tone mapping into sRGB, exposure from the settings
    this.renderer.toneMapping = THREE.NoToneMapping; // set by setRenderSettings
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = {
      renderer: String((dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) ?? ''),
      maxTextureSize: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096,
      dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    };
    this.modeCfg = modeConfig(this.renderSettings, this.quality);
    this.dark = dark;
    // A lost WebGL context (GPU reset or memory pressure) leaves the canvas blank; three.js
    // restores its state, but this view draws on demand, so draw again, and remake the
    // prefiltered environment maps (render targets lose their contents with the context).
    const restored = () => {
      for (const t of this.envTargets.values()) t.dispose();
      this.envTargets.clear();
      if (this.envRequest) this.loadEnvironment(this.envRequest as 'day' | 'dusk');
      this.requestRender();
    };
    canvas.addEventListener('webglcontextrestored', restored);
    this.disposers.push(() => canvas.removeEventListener('webglcontextrestored', restored));
    // say so when it happens (the canvas otherwise just goes blank or white until restored)
    const lostCtx = () => {
      console.warn('3D view: WebGL context lost');
      this.onContextLost();
    };
    canvas.addEventListener('webglcontextlost', lostCtx);
    this.disposers.push(() => canvas.removeEventListener('webglcontextlost', lostCtx));
    this.hemi = new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.1);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);
    this.groundPlain = new THREE.MeshStandardMaterial({ color: 0x5f7f4a, roughness: 1 });
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(1, 64), this.groundPlain);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.02;
    this.ground.receiveShadow = true;
    this.ground.name = 'ground';
    this.ghost.name = 'ghost';
    this.scene.add(this.ground, this.surroundings.group, this.design.root, this.ghost, this.gizmo);
    this.buildGizmo();
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.screenSpacePanning = false;
    this.controls.addEventListener('change', () => this.requestRender(true));
    // the user takes over: a camera transition stops where it is
    this.controls.addEventListener('start', () => (this.camAnim = null));
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (!this.walking) return;
      // typing in a field (a viewpoint name, a slider) is not walking
      const tg = e.target as HTMLElement | null;
      if (down && tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (this.nav === 'walk' && k === 'e' && down) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) this.toggleDoorAhead();
        return;
      }
      if (this.nav === 'walk' && k === 'g' && down) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) {
          const r = this.canvas.getBoundingClientRect();
          this.onWalkMessage(this.walkTo(r.width / 2, r.height / 2));
        }
        return;
      }
      // fly also rises with Space and sinks with C (as well as E and Q)
      const flyKey = this.nav === 'fly' && (k === ' ' || k === 'c');
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'q', 'e'].includes(k) || flyKey) {
        if (down && k !== 'shift') this.interruptTour();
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
    // fly: the wheel sets the speed (orbit keeps its zoom; walking ignores the wheel)
    const wheel = (e: WheelEvent) => {
      if (this.nav !== 'fly' || !e.deltaY) return;
      e.preventDefault();
      const m = this.flySpeedBy(e.deltaY < 0 ? 1 : -1);
      this.onWalkMessage(`Fly speed ×${m}`);
    };
    canvas.addEventListener('wheel', wheel, { passive: false });
    this.disposers.push(() => canvas.removeEventListener('wheel', wheel));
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
    if (forward || strafe) this.interruptTour();
    this.stick = { forward, strafe };
    this.requestRender();
  }

  setTheme(dark: boolean) {
    this.dark = dark;
    this.applyBackground();
    this.requestRender();
  }
  /** a picture for paper: white behind the home and no ground */
  private paper = false;
  private applyBackground() {
    if (this.cutout !== null) {
      this.scene.background = new THREE.Color(this.cutout);
      return;
    }
    if (this.paper) {
      this.scene.background = new THREE.Color(0xffffff);
      return;
    }
    if (this.plainBackdrop !== null) {
      this.scene.background = new THREE.Color(this.plainBackdrop);
      return;
    }
    const env = this.modeCfg.skyBackground ? this.envTargets.get(environmentFor(this.renderSettings)) : undefined;
    if (env && this.envSource) {
      this.scene.background = this.envSource;
      this.scene.backgroundIntensity = Math.min(1.2, 0.6 + 0.4 * this.renderSettings.envIntensity);
      this.scene.backgroundBlurriness = 0;
    } else this.scene.background = new THREE.Color(this.dark ? 0x0b1220 : 0xe2e8f0);
  }
  private envSource: THREE.Texture | null = null;
  /** where the sun stands in the sky picture: atan2(z, x) */
  private envSunAngle: number | null = null;

  /**
   * Rendering mode, quality and lighting. Design: flat colours, no environment; Realistic: PBR
   * textures, HDR environment and sky, shadows; Presentation: larger soft shadows, no gizmos.
   * Changes how the view is drawn only.
   */
  setRenderSettings(rs: RenderSettings) {
    this.renderSettings = { ...rs };
    this.fullDetail();
    this.motion = MOTION_START;
    this.quality = effectiveQuality(rs, this.gpu);
    const cfg = (this.modeCfg = modeConfig(rs, this.quality));
    const r = this.renderer;
    // filmic tone mapping with physically based light; Design and Low keep the plain colours
    const tm = cfg.environmentMap ? THREE.NeutralToneMapping : THREE.NoToneMapping;
    if (r.toneMapping !== tm) {
      r.toneMapping = tm;
      this.groundPlain.needsUpdate = true;
      for (const m of this.groundMats.values()) m.needsUpdate = true;
    }
    r.toneMappingExposure = rs.exposure;
    r.shadowMap.enabled = cfg.shadows;
    // three r187 filters PCF shadows itself (PCFSoftShadowMap is gone): softness is the radius
    this.sun.shadow.radius = cfg.softShadows ? 4 : 1;
    if (this.sun.shadow.mapSize.x !== cfg.shadowMapSize) {
      this.sun.shadow.mapSize.set(cfg.shadowMapSize, cfg.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      r.shadowMap.needsUpdate = true;
    }
    this.sun.castShadow = cfg.shadows;
    this.placeSun();
    // detail level by quality: above the limit containers are drawn as boxes (a full rebuild)
    if (this.design.detailLimit !== cfg.detailLimit) {
      this.design.detailLimit = cfg.detailLimit;
      if (this.doc) this.design.sync(this.doc);
    }
    // distance level of detail: applied on the next frame (updateLod)
    this.design.lodDistanceM = cfg.lodDistanceM;
    // environment light replaces most of the hemisphere fill when it is on
    this.hemi.intensity = cfg.environmentMap ? 0.35 * rs.ambient : 1.1 * (0.75 + rs.ambient);
    this.scene.environmentIntensity = rs.envIntensity;
    this.design.indoor.uniforms.inClay.value = cfg.clay ? 1 : 0;
    this.scene.overrideMaterial = cfg.wire ? (this.wireMat ??= new THREE.MeshBasicMaterial({ color: 0x5fb4ff, wireframe: true })) : null;
    this.design.indoor.uniforms.inGloss.value = rs.reflections ? 1 : 0;
    this.design.indoor.uniforms.inLampColor.value.setRGB(1, 0.8, 0.58).multiplyScalar(rs.interiorLights ? 1.6 : 0);
    this.design.setKeepRoofShade(rs.keepRoofShade && cfg.shadows && cfg.textures);
    this.textures.setAnisotropy(Math.min(cfg.anisotropy, r.capabilities.getMaxAnisotropy()));
    this.textures.onStatus = (st) => this.onTextureStatus({ ...st });
    // materials are rebuilt (shaders recompiled) only when textures turn on or off, never while a
    // lighting slider moves
    if (this.materialTextures !== cfg.textures) {
      this.materialTextures = cfg.textures;
      this.design.setMaterialOptions({
        textures: this.textures.get,
        procedural: this.textures.procedural,
        useTextures: cfg.textures,
        envIntensity: 1,
        onTextureLoad: () => this.requestRender(),
      });
    }
    // ground: grass in Realistic and Presentation, the plain green in Design
    this.applyGround();
    this.placeSurroundings();
    if (this.grid) this.grid.visible = !cfg.textures;
    this.requestModels();
    // ceiling fixtures (textured modes): they glow, and light their own room through the indoor grid
    this.design.setLightFixtures(cfg.fixtures);
    this.design.setFixtureGlow(rs.interiorLights ? 1 : 0);
    if (cfg.environmentMap) this.loadEnvironment(environmentFor(rs));
    else {
      this.scene.environment = null;
      this.envRequest = '';
    }
    this.applyBackground();
    this.updateAo();
    this.resize(this.size.w, this.size.h, this.size.dpr);
    if (!cfg.gizmos) this.gizmo.visible = false;
    this.requestRender();
  }
  private surroundings = new Surroundings();
  private groundShadow = new THREE.ShadowMaterial({ opacity: 0.32 });
  /** the plain backdrop colour of the studio surroundings, else null */
  private get plainBackdrop(): number | null {
    if (this.modeCfg.backdrop !== null) return this.modeCfg.backdrop;
    return this.modeCfg.skyBackground ? (SCENERY[this.renderSettings.surroundings].plain ?? null) : null;
  }
  /** Scenery round the home: realistic views only, not in pictures on white paper. */
  private placeSurroundings() {
    const on = this.modeCfg.scenery && this.modeCfg.skyBackground && this.modeCfg.textures && !this.paper && !!this.doc;
    const s = this.siteBounds;
    this.surroundings.set(on ? this.renderSettings.surroundings : null, this.doc ?? emptyDesign(''), { minX: s.min.x, maxX: s.max.x, minY: s.min.z, maxY: s.max.z }, this.quality === 'high' || this.quality === 'ultra' ? 1 : 0.5, this.haze.gHaze.value);
    this.ground.visible = !this.paper && !this.modeCfg.wire;
  }
  private siteBounds = new THREE.Box3(new THREE.Vector3(-6, 0, -6), new THREE.Vector3(6, 3, 6));
  private modelsAsked: Promise<void> = Promise.resolve();
  /** Resolves when the textures, furniture models and sky asked for have arrived or failed, or after `ms`. */
  async settled(ms = 20_000) {
    const end = performance.now() + ms;
    await this.modelsAsked;
    const m = this.models.status;
    const t = this.textures.status;
    const busy = () => m.loaded + m.failed < m.requested || t.loaded + t.failed < t.requested || (this.envRequest !== '' && !this.envFailed && !this.envTargets.has(this.envRequest));
    while (busy() && performance.now() < end) await new Promise((r) => setTimeout(r, 40));
  }
  private envFailed = false;
  private wireMat: THREE.MeshBasicMaterial | null = null;
  /** the colour the ground fades into and over which distances (m) */
  private haze = { gHaze: { value: new THREE.Color(0xb8c4cf) }, gHazeM: { value: new THREE.Vector2(120, 420) } };
  /** Load the furniture models of the types in the design (textured modes, full detail only). */
  private requestModels() {
    if (!this.modeCfg.textures || !this.doc) return;
    const types = new Set<string>();
    for (const id in this.doc.entities) {
      const e = this.doc.entities[id]!;
      if (e.kind === 'furniture' || (e.kind === 'outdoor' && hasSiteModel(e.type))) types.add(e.type);
    }
    this.modelsAsked = this.models.request(types, (type, model) => {
      this.design.setFurnitureModel(type, model);
      this.requestRender();
    }, Math.min(this.modeCfg.anisotropy, this.renderer.capabilities.getMaxAnisotropy()));
  }
  /** Ground: the design's site surface (grass by default) in Realistic and Presentation; plain green in Design. */
  private applyGround() {
    if (!this.modeCfg.textures) {
      this.ground.material = this.groundPlain;
      return this.requestRender();
    }
    if (this.plainBackdrop !== null) {
      // a studio floor: only the shadows show on it
      this.ground.material = this.groundShadow;
      return this.requestRender();
    }
    const id = this.doc?.site?.ground ?? SCENERY[this.renderSettings.surroundings].ground;
    let m = this.groundMats.get(id);
    if (!m) {
      m = createFinishMaterial(id, 'floor', { textures: this.textures.get, procedural: null, useTextures: true, envIntensity: 1, onTextureLoad: () => this.requestRender() });
      naturalGround(m as THREE.MeshStandardMaterial, groundMean(id), this.haze, id === 'grass' ? 0.26 : 0.14, id === 'grass' ? [0.62, 0.74, 0.66] : undefined);
      // grass and soil do not mirror the sky or glint in the sun (the map is scaled up to fully rough)
      Object.assign(m, { roughness: 4, envMapIntensity: 0.85 });
      this.groundMats.set(id, m);
    }
    this.ground.material = m;
    this.requestRender();
  }
  private loadEnvironment(id: 'day' | 'dusk') {
    this.envRequest = id;
    const have = this.envTargets.get(id);
    if (have) {
      this.scene.environment = have.texture;
      return;
    }
    this.textures
      .environment(id)
      .then((hdr) => {
        if (!this.envTargets.has(id)) this.envTargets.set(id, skyLight(this.pmrem, hdr));
        if (this.envRequest !== id) return;
        this.scene.environment = this.envTargets.get(id)!.texture;
        this.envSource = hdr;
        this.envSunAngle = brightestAngle(hdr);
        this.placeSun();
        this.haze.gHaze.value.copy(horizonColor(hdr)).multiplyScalar(Math.min(1.2, 0.6 + 0.4 * this.renderSettings.envIntensity));
        this.applyBackground();
        this.requestRender();
      })
      .catch(() => {
        /* no environment: the hemisphere light still lights the scene */
        this.envFailed = true;
        this.hemi.intensity = 1.1 * (0.75 + this.renderSettings.ambient);
        this.requestRender();
      });
  }
  /** Sun from the time of day and site orientation, around the design's bounds. */
  private placeSun() {
    const sp = sunOf(this.renderSettings);
    this.sun.color.setHex(sp.color);
    this.sun.intensity = this.modeCfg.environmentMap ? sp.intensity * SUN_GAIN : this.renderSettings.sun === 'place' && sp.elevationDeg <= 0 ? 0 : 1.6 * this.renderSettings.sunIntensity;
    // turn the sky picture so that its own sun stands where the drawn sun does
    const turn = this.envSunAngle === null ? 0 : this.envSunAngle - Math.atan2(sp.dir[2], sp.dir[0]);
    this.scene.backgroundRotation.y = this.scene.environmentRotation.y = turn;
    const c = this.sun.target.position;
    const reach = this.sunReach;
    this.sun.position.set(c.x + sp.dir[0] * reach * 2.5, Math.max(0.5, sp.dir[1] * reach * 2.5), c.z + sp.dir[2] * reach * 2.5);
    this.sun.shadow.camera.far = reach * 6;
    this.sun.shadow.camera.updateProjectionMatrix();
  }
  private sunReach = 20;
  private materialTextures: boolean | null = null;

  /** The camera's shape for a picture drawn in tiles: no drawing buffer of the whole size is made. */
  frameFor(w: number, h: number) {
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }
  /** Draw only the home on one plain colour (pictures with a clear background); null: as usual. */
  setCutout(colour: number | null) {
    this.cutout = colour;
    this.placeSurroundings();
    if (colour !== null) this.ground.visible = this.surroundings.group.visible = false;
    else this.surroundings.group.visible = true;
    this.applyBackground();
  }
  private cutout: number | null = null;
  resize(w: number, h: number, dpr: number) {
    this.size = { w, h, dpr };
    this.sizeBuffer();
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    if (this.orthoActive) {
      const halfH = this.ortho.top;
      this.ortho.left = -halfH * this.camera.aspect;
      this.ortho.right = halfH * this.camera.aspect;
      this.ortho.updateProjectionMatrix();
    }
    this.requestRender();
  }

  /** The pixels of the canvas: fewer while the camera moves and frames come slowly. */
  private sizeBuffer() {
    const { w, h, dpr } = this.size;
    const less = this.drawnLevel === 2;
    this.renderer.setPixelRatio(Math.min(dpr, this.modeCfg.pixelRatioCap) * (less ? MOTION_PIXELS : 1));
    this.renderer.setSize(w, h, false);
    if (!less) this.ao?.setSize();
  }

  /** how much is left out while the camera moves, learnt from the frames so far (render3d motion.ts) */
  private motion: Readonly<MotionState> = MOTION_START;
  /** what the frame on the canvas leaves out: 0 = nothing */
  private drawnLevel: MotionState['level'] = 0;
  private settleTimer = 0;
  private askedAt = 0;
  /** something other than the camera changed since the last frame: the shadows have to follow */
  private changed = true;
  /** Effects left out of the picture now shown (0: none), and what the next movement starts with. */
  motionInfo() {
    return { shown: this.drawnLevel, next: this.motion.level };
  }
  private setDrawnLevel(level: MotionState['level']) {
    const was = this.drawnLevel;
    this.drawnLevel = level;
    if ((was === 2) !== (level === 2)) this.sizeBuffer();
  }
  /** Back to every effect at once, before a picture is taken or the settings change. */
  private fullDetail() {
    clearTimeout(this.settleTimer);
    this.settleTimer = 0;
    this.setDrawnLevel(0);
  }
  /** Draw a frame of a moving view, and learn from how long the picture kept waiting. */
  private drawMoving(waited: number) {
    const lighter = this.renderSettings.lighterMoving;
    this.setDrawnLevel(lighter ? this.motion.level : 0);
    const maps = this.renderer.shadowMap;
    const auto = maps.autoUpdate;
    // the sun and the home stand still: so do the shadows
    if (this.drawnLevel && !this.changed) maps.autoUpdate = false;
    const t0 = performance.now();
    try {
      this.draw();
    } finally {
      maps.autoUpdate = auto;
    }
    if (lighter) {
      // a slow computer spends most of the time after this, on showing the picture: a task of its own runs only
      // when that is over
      const settings = this.renderSettings;
      setTimeout(() => {
        // learnt under other settings: says nothing about these
        if (settings === this.renderSettings) this.motion = motionAfter(this.motion, Math.max(waited, performance.now() - t0));
      });
    }
    this.onRender();
    clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(() => {
      this.settleTimer = 0;
      this.requestRender();
    }, MOTION_REST_MS);
  }

  /** only draw when told to (pictures): no frame for every texture that arrives */
  onDemand = false;
  /** frames averaged while the view rests (render3d modeConfig.accumulate) */
  private acc: Accumulator | null = null;
  private restTimer = 0;
  private refineRaf = 0;
  /** the refinement under way; one that was stopped finds another here */
  private refineRun: object | null = null;
  /** how far the resting picture is refined: frames averaged of how many (0 of 0: not refining) */
  refined = { done: 0, of: 0 };
  private stopRefining() {
    clearTimeout(this.restTimer);
    cancelAnimationFrame(this.refineRaf);
    this.restTimer = this.refineRaf = 0;
    this.refineRun = null;
    this.refined = { done: 0, of: 0 };
    this.acc?.reset();
  }
  /** The view has come to rest: sharpen it frame by frame until something changes. */
  private rest() {
    const of = this.modeCfg.accumulate;
    // without a graphics processor every frame takes too long: only when asked for
    const asked = this.renderSettings.antialias === 'taa' || this.renderSettings.style === 'photoreal';
    if (!of || this.walking || (!asked && autoQuality(this.gpu) === 'low')) return;
    this.restTimer = window.setTimeout(() => {
      this.restTimer = 0;
      const run = (this.refineRun = {});
      const step = async () => {
        this.refineRaf = 0;
        if (!this.canvas.isConnected) return;
        const t0 = performance.now();
        this.sample(this.refined.done);
        this.refined = { done: this.refined.done + 1, of };
        this.onRender();
        // frames never pile up behind the controls; where one takes this long, the picture stays as it is
        await this.drawn().catch(() => undefined);
        if (run !== this.refineRun || (!asked && performance.now() - t0 > 500)) return;
        if (this.refined.done < of) this.refineRaf = requestAnimationFrame(() => void step());
      };
      void step();
    }, 220);
  }
  /** Draw sample `i` of the average: camera and sun a little moved; the canvas shows the average so far. */
  private sample(i: number) {
    this.acc ??= new Accumulator(this.renderer);
    if (i === 0) this.acc.reset();
    const cam = this.view;
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const v = cam.view?.enabled ? { ...cam.view } : null;
    const [jx, jy] = [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5];
    if (v) cam.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX + (jx * v.width) / s.x, v.offsetY + (jy * v.height) / s.y, v.width, v.height);
    else cam.setViewOffset(s.x, s.y, jx, jy, s.x, s.y);
    const at = this.sun.position.clone();
    // the sun's disc, drawn a little larger than life so that its shadow edges read as soft
    // (four samples share a sun position: its shadow map is the dearest part of a frame)
    const sun = Math.floor(i / 4) + 1;
    const [a, r] = [halton(sun, 5) * Math.PI * 2, Math.sqrt(halton(sun, 7)) * 0.012 * at.distanceTo(this.sun.target.position)];
    const to = at.clone().sub(this.sun.target.position).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(to).normalize();
    this.sun.position.addScaledVector(side, Math.cos(a) * r).addScaledVector(to.cross(side), Math.sin(a) * r);
    const maps = this.renderer.shadowMap;
    const auto = maps.autoUpdate;
    maps.autoUpdate = i % 4 === 0;
    try {
      this.draw();
      this.acc.add();
    } finally {
      maps.autoUpdate = auto;
      this.sun.position.copy(at);
      if (v) cam.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height);
      else cam.clearViewOffset();
    }
  }
  /** Resolves when the graphics card has finished what it was given: progress is real, and nothing piles up behind Cancel. */
  private async drawn(signal?: AbortSignal) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    do await new Promise((r) => setTimeout(r));
    while (fence && !signal?.aborted && !gl.isContextLost() && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED);
    if (gl.isContextLost()) throw new Error('The graphics card ran out of memory or was reset. Try a smaller size or less detail.');
    gl.deleteSync(fence);
  }
  /**
   * One picture at any size, averaged from `samples` frames, drawn in tiles where the graphics
   * processor cannot hold it at once.
   */
  async renderPicture(o: { width: number; height: number; samples: number; signal?: AbortSignal; onProgress?: (done: number, of: number) => void }): Promise<HTMLCanvasElement> {
    const out = document.createElement('canvas');
    out.width = o.width;
    out.height = o.height;
    const g = out.getContext('2d');
    if (!g) throw new Error('The browser could not make a picture of this size.');
    const EDGE = 48; // occlusion looks at the pixels around: tiles overlap and their edges are cut off
    const tile = Math.min(2048, this.gpu.maxTextureSize) - 2 * EDGE;
    const cols = Math.ceil(o.width / tile);
    const rows = Math.ceil(o.height / tile);
    const cam = this.view as THREE.PerspectiveCamera;
    this.stopRefining();
    this.fullDetail();
    this.frameFor(o.width, o.height);
    let done = 0;
    const of = cols * rows * o.samples;
    try {
      for (let ty = 0; ty < rows; ty++)
        for (let tx = 0; tx < cols; tx++) {
          const x = tx * tile;
          const y = ty * tile;
          const w = Math.min(tile, o.width - x);
          const h = Math.min(tile, o.height - y);
          this.renderer.setPixelRatio(1);
          this.renderer.setSize(w + 2 * EDGE, h + 2 * EDGE, false);
          this.ao?.setSize();
          cam.setViewOffset(o.width, o.height, x - EDGE, y - EDGE, w + 2 * EDGE, h + 2 * EDGE);
          for (let i = 0; i < o.samples; i++) {
            if (o.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
            this.sample(i);
            await this.drawn(o.signal);
            o.onProgress?.(++done, of);
          }
          g.drawImage(this.canvas, EDGE, EDGE, w, h, x, y, w, h);
        }
    } finally {
      cam.clearViewOffset();
      this.acc?.reset();
    }
    return out;
  }
  /** Draw again soon. `camera`: only the view moved, the scene is as it was. */
  requestRender(camera = false) {
    if (this.restTimer || this.refineRaf || this.refined.of) this.stopRefining();
    if (camera) this.moved = true;
    else this.changed = true;
    if (this.raf || this.onDemand) return;
    this.askedAt = performance.now();
    this.raf = requestAnimationFrame((t) => {
      this.raf = 0;
      const waited = performance.now() - this.askedAt;
      const moving = this.moved || !!this.camAnim || (this.walking && this.travelling());
      this.moved = false;
      if (this.camAnim) this.camStep(t);
      if (this.design.doorsMoving) this.design.stepDoors(t);
      if (this.nav === 'fly') this.flyStep(t);
      else if (this.nav === 'walk') this.physicsFrame(t);
      const lodLeft = this.updateLod();
      if (this.design.doorsMoving) this.changed = true;
      if (moving) this.drawMoving(waited);
      else this.renderNow();
      this.changed = lodLeft || this.design.doorsMoving;
      // left-over detail is no movement of its own, and does not end one
      if (this.changed) this.requestRender(moving);
      else if (this.camAnim || this.travelling()) this.requestRender(true);
      else if (!moving) this.rest();
    });
  }
  private moved = false;
  /** walking, flying or being walked */
  private travelling() {
    return this.nav === 'fly' ? this.flyMoving() : this.nav === 'walk' && (this.walkerMoving() || this.tour?.status === 'playing');
  }
  /** Distance level of detail from where the view is; true while redraws are left over. */
  private updateLod(): boolean {
    if (this.orthoActive) {
      // an orthographic view draws everything at one scale: the distance at which a perspective
      // view would show the same width
      const halfH = this.ortho.top / this.ortho.zoom;
      return this.design.updateLod(this.ortho.position, 60, halfH / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    }
    return this.design.updateLod(this.camera.position);
  }
  /** Ceiling fixtures drawn (tests). The fixtures only glow: there are no interior point lights. */
  lightInfo() {
    return { fixtures: this.design.fixtureCount };
  }

  renderNow() {
    this.fullDetail();
    this.draw();
    this.onRender();
  }
  private draw() {
    this.scaleGizmo();
    this.design.updateIndoor(this.modeCfg.environmentMap && this.renderSettings.indirect);
    if (this.orthoActive) {
      // keep the perspective camera where the view is (callers read camera.position)
      this.camera.position.copy(this.ortho.position);
      this.camera.quaternion.copy(this.ortho.quaternion);
    }
    this.surroundings.aim.value.set(this.controls.target.x, this.controls.target.z, this.walking ? 0 : 1);
    if (this.ao && !this.drawnLevel) this.ao.render(this.view, this.design.shadeOnly());
    else this.renderer.render(this.scene, this.view);
  }

  /* ------------------------------------------------------------ content */

  /**
   * Bring the scene in line with the design. `dirty` = changed ids (all if omitted).
   * `committed` = false for drag previews: bounds, ground and shadows are left alone.
   */
  sync(doc: Design, dirty?: Iterable<string>, flags: Partial<SceneFlags> = {}, committed = true) {
    const t0 = performance.now();
    const ground = this.doc?.site?.ground;
    this.doc = doc;
    if (doc.site?.ground !== ground) this.applyGround();
    this.requestModels();
    this.design.sync(doc, dirty, flags);
    if (this.world && committed) {
      this.world = buildCollisionWorld(doc, { openDoors: this.design.openDoorIds(), detail: this.design.detailLevel() });
      this.resetPlanner(); // the routes learnt so far may cross what changed
    }
    this.levelOrder = doc.levels.map((l) => l.id);
    if (!this.activeLevel || !this.levelOrder.includes(this.activeLevel)) this.activeLevel = this.levelOrder[0] ?? null;
    this.applyLevelMode();
    if (committed) {
      this.updateBounds();
      this.placeSurroundings();
    }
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
    // floors above hidden: lift the roof and ceilings off the top floor shown, to see into it and edit it
    const above = this.levelMode !== 'all' && ai >= 0 && ai < this.levelOrder.length - 1;
    this.design.setOpenLevel(above ? this.activeLevel : null);
    if (this.structure) this.structure.group.visible = true;
    this.placeLayers();
  }

  /** Roof drainage arrows (roofing design). Pass null or an empty list to hide. */
  setDrainage(arrows: readonly DrainageArrowInput[] | null) {
    if (this.drainage) {
      this.scene.remove(this.drainage.group);
      this.drainage.dispose();
      this.drainage = null;
    }
    if (arrows?.length) {
      this.drainage = buildDrainageArrows(arrows);
      this.scene.add(this.drainage.group);
    }
    this.requestRender();
  }
  private drainage: { group: THREE.Group; dispose: () => void } | null = null;
  /** drainage arrows drawn (tests) */
  get drainageArrowCount() {
    return this.drainage?.group.children.length ?? 0;
  }

  /** the graphics context was lost: the canvas is blank until the browser restores it */
  onContextLost: () => void = () => {};
  /** Every sampled point of the last frame is pure white (a healthy frame has ground, sky and edges). */
  frameIsWhite(): boolean {
    const gl = this.renderer.getContext();
    if (gl.isContextLost()) return true;
    const px = new Uint8Array(4);
    for (let i = 0; i < 25; i++) {
      gl.readPixels(Math.floor((gl.drawingBufferWidth * ((i % 5) + 0.5)) / 5), Math.floor((gl.drawingBufferHeight * (Math.floor(i / 5) + 0.5)) / 5), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (px[0]! + px[1]! + px[2]! < 760) return false;
    }
    return true;
  }

  /** Construction layers (inspector). Pass null to hide. */
  setLayers(o: ConstructionOverlay | null) {
    if (this.layers) {
      this.scene.remove(this.layers.group);
      this.layers.dispose();
      this.layers = null;
    }
    if (o?.parts.length) {
      this.layers = buildConstructionLayers(o);
      this.scene.add(this.layers.group);
      this.placeLayers();
    }
    this.requestRender();
  }
  private layers: LayersGroup | null = null;
  private placeLayers() {
    this.layers?.place(
      (id) => this.design.isLevelVisible(id),
      (id) => this.design.levelDisplayOffsetMm(id),
    );
  }
  /** the construction part under a ray */
  pickLayer(rc: THREE.Raycaster): string | null {
    return this.layers?.pick(rc, this.sectionPlanes) ?? null;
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
    this.hideStructureParts(this.structureHidden);
    return this.structure?.summary ?? null;
  }
  /** Switch parts of the structural overlay off (STRUCTURE_PARTS), now and when it is drawn again. */
  hideStructureParts(parts: readonly string[]) {
    this.structureHidden = parts;
    for (const o of this.structure?.group.children ?? []) o.visible = !parts.includes(o.name);
    this.requestRender();
  }

  /**
   * Viewing modes (§7): hide categories (roofs, ceilings, walls …), see-through walls, exploded
   * levels, perspective or orthographic. View state only: the design and quantities never change.
   */
  setViewSettings(v: View3DSettings) {
    const was = this.viewSettings;
    this.viewSettings = { ...v, hidden: [...v.hidden] };
    this.hiddenSet = hiddenBuckets(v.hidden);
    this.design.setHiddenBuckets(this.hiddenSet);
    this.design.setWallOpacity(v.wallOpacity);
    this.updateAo();
    if (was.explode !== v.explode) this.applyExplode();
    if (was.projection !== v.projection && this.nav === 'orbit') this.useProjection();
    if (was.lockEdits !== v.lockEdits) this.setGizmo(this.gizmoAt);
    this.requestRender();
  }
  /** 3D editing locked (view setting): navigation only */
  get editLocked() {
    return this.viewSettings.lockEdits;
  }
  /**
   * Ambient occlusion on or off (render3d modeConfig). Off while walls are see-through: the pass
   * would darken what is seen through a wall as if the wall were solid.
   */
  private updateAo() {
    const want = this.modeCfg.ao && this.viewSettings.wallOpacity >= 1;
    if (want && !this.ao) this.ao = new AmbientOcclusion(this.renderer, this.scene, this.view);
    else if (!want && this.ao) {
      this.ao.dispose();
      this.ao = null;
    }
  }
  private ao: AmbientOcclusion | null = null;
  /** ambient occlusion is being drawn */
  get aoActive() {
    return !!this.ao;
  }
  private applyExplode() {
    this.design.setExplode(this.exploded ? EXPLODE_GAP_MM : 0);
    this.placeLayers();
    this.updateBounds();
    if (this.exploded) this.setGizmo(null);
  }
  /** Point the orbit controls at the camera of the current projection, keeping the view. */
  private useProjection() {
    const t = this.controls.target;
    if (this.orthoActive) {
      this.ortho.position.copy(this.camera.position);
      this.ortho.quaternion.copy(this.camera.quaternion);
      this.ortho.zoom = 1;
      const { halfW, halfH } = orthoHalfSize(this.camera.position.distanceTo(t), ORBIT_FOV_DEG, this.camera.aspect);
      this.ortho.left = -halfW;
      this.ortho.right = halfW;
      this.ortho.top = halfH;
      this.ortho.bottom = -halfH;
      this.ortho.updateProjectionMatrix();
      this.controls.object = this.ortho;
    } else {
      // the perspective camera moves to show about the same area as the zoomed orthographic view
      const dir = new THREE.Vector3().subVectors(this.ortho.position, t).divideScalar(Math.max(0.05, this.ortho.zoom));
      this.camera.position.copy(t).add(dir);
      this.camera.lookAt(t);
      this.controls.object = this.camera;
    }
    this.controls.update();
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
    // the ground, grid and sun's shadow cover the whole site; framing and camera presets use the
    // building alone (a fenced garden would otherwise push the camera out past the detail distance)
    const b = this.design.boundsM();
    const empty = b.isEmpty();
    if (empty) b.set(new THREE.Vector3(-6, 0, -6), new THREE.Vector3(6, 3, 6));
    const building = this.design.boundsM({ building: true });
    const frame = building.isEmpty() ? b.clone() : building;
    const key = [b.min.x, b.min.z, b.max.x, b.max.y, b.max.z, frame.min.x, frame.max.x].map((v) => v.toFixed(1)).join(',');
    this.bounds = frame;
    if (key === this.boundsKey && this.fitted) return;
    this.boundsKey = key;
    this.siteBounds.copy(b);
    const size = Math.max(b.max.x - b.min.x, b.max.z - b.min.z, 12);
    const cx = (b.min.x + b.max.x) / 2;
    const cz = (b.min.z + b.max.z) / 2;
    const land = Math.max(500, size * 6);
    this.ground.scale.set(land, land, 1);
    this.haze.gHazeM.value.set(land * 0.35, land);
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
    this.grid.visible = !this.modeCfg.textures; // the 10 ft grid is for Design mode; grass elsewhere
    this.scene.add(this.grid);
    const s = this.sun.shadow.camera;
    const reach = Math.max(size, b.max.y) * 0.75 + 5;
    s.left = s.bottom = -reach;
    s.right = s.top = reach;
    s.near = 0.5;
    s.far = reach * 6;
    s.updateProjectionMatrix();
    this.sunReach = reach;
    this.sun.target.position.set(cx, 0, cz);
    this.placeSun();
    this.camera.far = Math.max(2000, size * 20);
    this.camera.updateProjectionMatrix();
    this.ortho.far = this.camera.far;
    this.ortho.updateProjectionMatrix();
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
    if (this.orthoActive) {
      this.controls.object = this.camera;
      this.camera.lookAt(this.controls.target);
      this.useProjection();
    } else this.controls.update();
    this.fitted = true;
    this.requestRender();
  }

  /* ------------------------------------------------------------ camera presets (§11) */

  private camAnim: { from: CameraView; to: CameraView; t0: number; ms: number } | null = null;
  lastPreset: CameraPreset = 'iso';
  private get orbitCam(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    return this.orthoActive ? this.ortho : this.camera;
  }
  /** Move the orbit camera to a preset view of the design, or of a box in metres. Animated. */
  /** Draw the design alone, close up, on one plain colour (library pictures). */
  itemOnly(background: number) {
    this.ground.visible = false;
    if (this.grid) this.grid.visible = false;
    this.gizmo.visible = false;
    const b = new THREE.Box3();
    for (const id of Object.keys(this.doc?.entities ?? {})) {
      const mm = this.design.entityBoxMm(id);
      if (mm) b.union(new THREE.Box3(mm.min.multiplyScalar(0.001), mm.max.multiplyScalar(0.001)));
    }
    const size = b.getSize(new THREE.Vector3());
    // long things are seen more from their long side
    const dir: [number, number, number] = size.x > size.z * 2.2 ? [0.62, 0.42, 1] : [0.8, 0.55, 1];
    const v = framedView(dir, { min: b.min.toArray(), max: b.max.toArray() }, 24, this.camera.aspect);
    this.camera.fov = 24;
    this.camera.near = 0.01;
    this.applyView(v);
    this.camera.updateProjectionMatrix();
    this.scene.background = new THREE.Color(background);
    const tone = this.renderer.toneMapping;
    this.renderNow();
    this.renderer.toneMapping = tone;
  }
  /** The point the camera looks at (metres): the orbit target, or straight ahead while walking. */
  lookTarget(): number[] {
    if (!this.walking) return this.controls.target.toArray();
    return this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(4).add(this.camera.position).toArray();
  }
  /** Put the camera at a view at once (pictures). */
  lookFrom(v: StudioView) {
    const b = { min: this.bounds.min.toArray(), max: this.bounds.max.toArray() };
    if (v.kind === 'preset') return this.applyView(presetView(v.preset, b, ORBIT_FOV_DEG, this.camera.aspect));
    if (v.kind === 'dollhouse') return this.applyView(framedView(DOLLHOUSE_DIR, b, ORBIT_FOV_DEG, this.camera.aspect));
    if (v.kind === 'camera') return this.applyView({ position: v.position as [number, number, number], target: v.target as [number, number, number], up: [0, 1, 0] });
    const p = v.viewpoint;
    const i = Math.max(0, this.levelOrder.indexOf(p.levelId));
    const floor = (this.doc ? levelElevationsMm(this.doc)[i]! : 0) / 1000 + 0.17;
    const [yaw, pitch] = [(p.yawDeg * Math.PI) / 180, (p.pitchDeg * Math.PI) / 180];
    const at: [number, number, number] = [p.x / 1000, floor + this.walkSettings.eyeMm / 1000, p.y / 1000];
    this.applyView({ position: at, target: [at[0] - Math.sin(yaw) * Math.cos(pitch), at[1] + Math.sin(pitch), at[2] - Math.cos(yaw) * Math.cos(pitch)], up: [0, 1, 0] });
  }
  /** From above and to one side, steep enough to look into every room. */
  viewDollhouse() {
    if (this.walking) this.setNav('orbit');
    const b = this.bounds;
    this.animateTo(framedView(DOLLHOUSE_DIR, { min: b.min.toArray(), max: b.max.toArray() }, ORBIT_FOV_DEG, this.camera.aspect));
  }
  viewPreset(preset: CameraPreset, box?: THREE.Box3) {
    if (this.nav !== 'orbit') this.setWalk(false);
    const b = box ?? this.bounds;
    this.lastPreset = preset;
    this.animateTo(presetView(preset, { min: b.min.toArray(), max: b.max.toArray() }, ORBIT_FOV_DEG, this.camera.aspect));
  }
  /** Point the orbit camera from a direction so the visible floors fill the picture, at once, with every distance detail settled. */
  /** The shape of a picture that the building fills, seen from there. */
  stillShape(dir: [number, number, number]): number {
    return framedShape(dir, { min: this.bounds.min.toArray(), max: this.bounds.max.toArray() }, ORBIT_FOV_DEG);
  }
  stillView(dir: [number, number, number], paper = false) {
    this.paper = paper;
    this.placeSurroundings();
    if (this.grid) this.grid.visible = false;
    this.applyBackground();
    this.applyView(framedView(dir, { min: this.bounds.min.toArray(), max: this.bounds.max.toArray() }, ORBIT_FOV_DEG, this.camera.aspect));
    for (let i = 0; i < 500 && this.updateLod(); i++);
  }
  /** One part of one floor, seen from steeply above: a place on the plan in mm. */
  viewPart(r: { minX: number; minY: number; maxX: number; maxY: number }, levelId: string) {
    this.setLevels('activeOnly', levelId);
    const floor = (this.doc ? levelElevationsMm(this.doc)[Math.max(0, this.levelOrder.indexOf(levelId))]! : 0) / 1000;
    this.applyView(framedView([0, 1, 0.08], { min: [r.minX / 1000, floor, r.minY / 1000], max: [r.maxX / 1000, floor + 1, r.maxY / 1000] }, ORBIT_FOV_DEG, this.camera.aspect));
    for (let i = 0; i < 500 && this.updateLod(); i++);
  }
  /** Frame the given items from the current direction (the whole design when none). */
  fitSelection(ids: readonly string[]) {
    if (this.nav !== 'orbit') this.setWalk(false);
    const box = new THREE.Box3();
    for (const id of ids) {
      const b = this.design.entityBoxMm(id);
      if (b) box.union(b);
    }
    const b = box.isEmpty() ? this.bounds : new THREE.Box3(box.min.clone().multiplyScalar(M), box.max.clone().multiplyScalar(M));
    const v = presetView('iso', { min: b.min.toArray(), max: b.max.toArray() }, ORBIT_FOV_DEG, this.camera.aspect, box.isEmpty() ? 1.12 : 1.35);
    const dir = new THREE.Vector3().subVectors(this.orbitCam.position, this.controls.target).normalize();
    if (dir.lengthSq() < 0.5) dir.set(0.55, 0.62, 0.9).normalize();
    this.animateTo({ target: v.target, up: [0, 1, 0], position: [v.target[0] + dir.x * v.distance, v.target[1] + dir.y * v.distance, v.target[2] + dir.z * v.distance] });
  }
  private orbitView(): CameraView {
    return { position: this.orbitCam.position.toArray(), target: this.controls.target.toArray(), up: [0, 1, 0] };
  }
  private animateTo(to: CameraView) {
    const from = this.orbitView();
    const ms = transitionMs(from, to, this.reducedMotion);
    if (!ms) {
      this.camAnim = null;
      this.applyView(to);
      return;
    }
    this.camAnim = { from, to, t0: performance.now(), ms };
    this.requestRender();
  }
  private camStep(now: number) {
    const a = this.camAnim!;
    const t = Math.min(1, (now - a.t0) / a.ms);
    this.applyView(t >= 1 ? a.to : lerpView(a.from, a.to, t));
    if (t >= 1) this.camAnim = null;
  }
  /** True while a camera transition runs. */
  get cameraMoving() {
    return !!this.camAnim;
  }
  private applyView(v: CameraView) {
    const cam = this.orbitCam;
    const dist = Math.hypot(v.position[0] - v.target[0], v.position[1] - v.target[1], v.position[2] - v.target[2]);
    // straight down: a hair to the south so north stays up (OrbitControls keeps y up)
    const south = v.up[2] < 0 ? dist * 1e-3 : 0;
    cam.position.set(v.position[0], v.position[1], v.position[2] + south);
    this.controls.target.set(v.target[0], v.target[1], v.target[2]);
    this.controls.maxDistance = Math.max(this.controls.maxDistance, dist * 2);
    cam.lookAt(this.controls.target);
    if (this.orthoActive) {
      const { halfW, halfH } = orthoHalfSize(dist, ORBIT_FOV_DEG, this.camera.aspect);
      this.ortho.zoom = 1;
      this.ortho.left = -halfW;
      this.ortho.right = halfW;
      this.ortho.top = halfH;
      this.ortho.bottom = -halfH;
      this.ortho.updateProjectionMatrix();
    }
    this.controls.update();
    this.fitted = true;
  }

  /**
   * High-resolution image of the current view (§11): rendered at up to 4× the canvas size (as the
   * GPU allows), without editing handles, as a PNG.
   */
  async captureImage(want = 2): Promise<{ blob: Blob; width: number; height: number; scale: number }> {
    const gl = this.renderer.getContext();
    const max = Math.min(Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)) || 4096, Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096, 8192);
    const { w, h, dpr } = this.size;
    const scale = screenshotScale(want, w, h, max);
    const gizmo = this.gizmo.visible;
    const guides = this.guides?.visible ?? false;
    this.gizmo.visible = false;
    if (this.guides) this.guides.visible = false;
    this.fullDetail();
    try {
      this.renderer.setPixelRatio(scale);
      this.renderer.setSize(w, h, false);
      this.ao?.setSize();
      this.renderNow();
      const blob = await new Promise<Blob | null>((res) => this.renderer.domElement.toBlob(res, 'image/png'));
      if (!blob) throw new Error('The browser could not make the image.');
      return { blob, width: w * scale, height: h * scale, scale };
    } finally {
      this.gizmo.visible = gizmo;
      if (this.guides) this.guides.visible = guides;
      this.resize(w, h, dpr);
      this.renderNow();
    }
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
    this.flyVel = [0, 0, 0];
    this.stick = { forward: 0, strafe: 0 };
    // walking keeps the 80° look limit
    if (mode === 'walk') this.pitch = Math.max(-PITCH_LIMIT_RAD, Math.min(PITCH_LIMIT_RAD, this.pitch));
    this.applyFov();
    this.stopTour();
    this.planner = null;
    this.walkLevel = '';
    if (mode === 'orbit') {
      this.unlockPointer();
      this.walker = null;
      this.world = null;
      const fwd = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation);
      this.controls.target.copy(this.camera.position).addScaledVector(fwd, 5);
      this.controls.object = this.camera;
      this.controls.update();
      if (this.orthoActive) this.useProjection();
      if (this.viewSettings.explode) this.applyExplode();
      this.requestRender();
      return true;
    }
    // walk and fly: perspective, levels assembled
    if (was === 'orbit') {
      if (this.viewSettings.projection === 'orthographic') {
        this.camera.position.copy(this.ortho.position);
        this.camera.quaternion.copy(this.ortho.quaternion);
        this.controls.object = this.camera;
      }
      if (this.viewSettings.explode) this.design.setExplode(0);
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
      // where the camera happened to look may be a table or a bed: not a place to start
      if (!start && spot && spot.feet > levelElevationMm + 400) spot = null;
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
    this.resetPlanner();
    this.requestRender();
    return honoured;
  }

  /** Back outside in front of the entrance (or beside the design). */
  returnOutside() {
    if (this.nav !== 'walk' || !this.world || !this.doc) return;
    this.stopTour();
    const f = findStart(this.world, this.doc, this.walkParams);
    this.walker = { x: f.x, z: f.z, feet: f.feet, vx: 0, vz: 0, vy: 0, grounded: true };
    this.yaw = f.yaw;
    this.pitch = 0;
    this.placeEye();
    this.requestRender();
  }

  /**
   * Open or close a door, or a container's cargo doors (view state only: nothing in the design
   * changes). Collision follows at once; the leaves swing unless motion is reduced.
   */
  toggleDoor(id: string): boolean {
    const open = !this.design.isDoorOpen(id);
    this.setDoorsOpen([id], open);
    return open;
  }
  /** Open or shut several doors (and cargo doors) at once; returns how many changed. */
  setDoorsOpen(ids: Iterable<string>, open: boolean): number {
    const doc = this.doc;
    const changed: string[] = [];
    for (const id of ids) {
      if (this.design.isDoorOpen(id) === open) continue;
      const cargo = doc?.entities[id]?.kind === 'container';
      this.design.setDoorOpen(id, open, this.reducedMotion ? 0 : cargo ? CARGO_SWING_MS : DOOR_SWING_MS);
      changed.push(id);
    }
    if (changed.length && this.world && doc) updateCollisionWorld(this.world, doc, changed, { openDoors: this.design.openDoorIds(), detail: this.design.detailLevel() });
    this.requestRender();
    return changed.length;
  }
  /** Ids of the hinged and sliding doors hosted in walls and containers. */
  hostedDoorIds(): string[] {
    return [...this.doorIds()].filter((id) => {
      const e = this.doc?.entities[id];
      return e?.kind === 'opening' && !!e.hostId;
    });
  }
  /** Containers whose cargo doors are drawn (door end not cut by openings or joins). */
  cargoDoorIds(): string[] {
    const doc = this.doc;
    if (!doc) return [];
    const ctx = partsContext(doc);
    const out: string[] = [];
    for (const id in doc.entities) {
      const e = doc.entities[id]!;
      if (e.kind !== 'container') continue;
      // a container's shell does not depend on the level height
      const parts = entityParts(doc, e, 2896, ctx);
      if (hasCargoDoors(e, parts.filter((p): p is Part => p.bucket !== 'gable'))) out.push(id);
    }
    return out;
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
    const hit = this.pickAt(this.ray(px, py));
    if (!hit || hit.point.distanceTo(this.camera.position) > 3) return null;
    const e = doc.entities[hit.id];
    // a click on a container's cargo-door end opens or shuts its cargo doors
    if (e?.kind === 'container') {
      const R = containerRect(e);
      const face = doorFace(e);
      const x = hit.point.x / M;
      const y = hit.point.z / M;
      const dist = face === 'minX' ? Math.abs(x - R.minX) : face === 'maxX' ? Math.abs(x - R.maxX) : face === 'minY' ? Math.abs(y - R.minY) : Math.abs(y - R.maxY);
      if (dist > 300 || !this.cargoDoorIds().includes(e.id)) return null;
      this.toggleDoor(e.id);
      return e.id;
    }
    if (e?.kind !== 'opening' || !e.hostId) return null;
    const isDoor = !!doorOperation(e.type);
    if (!isDoor) return null;
    this.toggleDoor(e.id);
    return e.id;
  }

  /* ------------------------------------------------------------ automatic walks (§8) */

  /** Messages for the user (toasts) from automatic walks. */
  onWalkMessage: (msg: string | null) => void = () => {};

  private doorIds(): Set<string> {
    const out = new Set<string>();
    const doc = this.doc;
    if (!doc) return out;
    for (const id in doc.entities) {
      const e = doc.entities[id]!;
      if (e.kind === 'opening' && doorOperation(e.type)) out.add(id);
    }
    return out;
  }
  /** The planner of this walk: the design with every door open (doors on a route are opened as it starts). */
  private navPlanner(): NavPlanner | null {
    if (this.planner) return this.planner;
    const doc = this.doc;
    if (!doc || this.nav !== 'walk') return null;
    const navWorld = buildCollisionWorld(doc, { openDoors: this.doorIds(), detail: this.design.detailLevel() });
    this.planner = new NavPlanner(navWorld, this.walkParams);
    return this.planner;
  }
  /** Forget what was learnt (the design changed) and learn the walkable area again in idle moments. */
  private resetPlanner() {
    this.planner = null;
    clearTimeout(this.plannerWarm);
    if (this.nav !== 'walk') return;
    let bounds: ReturnType<typeof worldBounds> | undefined;
    const step = () => {
      this.plannerWarm = 0;
      const nav = this.navPlanner();
      const w = this.walker;
      if (!nav || !w) return;
      bounds ??= worldBounds(nav.world);
      const done = nav.warm({ x: w.x, z: w.z, feet: w.feet }, 200, bounds ?? undefined);
      if (!done && this.planner === nav) this.plannerWarm = window.setTimeout(step, 16);
    };
    this.plannerWarm = window.setTimeout(step, 50);
  }
  private here(): NavPoint | null {
    const w = this.walker;
    return w ? { x: w.x, z: w.z, feet: w.feet } : null;
  }
  private levelElevation(levelId: string): number | null {
    const doc = this.doc;
    if (!doc) return null;
    const i = doc.levels.findIndex((l) => l.id === levelId);
    return i < 0 ? null : (levelElevationsMm(doc)[i] ?? 0);
  }

  /**
   * Walk to what is under a canvas pixel (a floor, the ground, or the floor in front of a wall).
   * Returns a message for the user, or null when the walk started without one.
   */
  walkTo(px: number, py: number): string | null {
    if (this.nav !== 'walk' || !this.world || !this.walker) return null;
    const rc = this.ray(px, py);
    const hit = this.pickAt(rc);
    let at: THREE.Vector3 | null = hit?.point ?? null;
    if (!at) at = rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!at) return 'Point at a floor or the ground to walk there';
    // the clicked surface, else a little back towards the eye (a wall: the floor in front of it)
    const back = new THREE.Vector3(this.camera.position.x - at.x, 0, this.camera.position.z - at.z).normalize();
    const maxFeet = at.y / M + 5;
    let goal: NavPoint | null = null;
    for (const d of [0, 0.3, 0.6, 0.9]) {
      goal = goalPoint(this.world, (at.x + back.x * d) / M, (at.z + back.z * d) / M, maxFeet, this.walkParams);
      if (goal) break;
    }
    if (!goal) return 'No room to stand there';
    return this.startAutoWalk([{ point: goal, yaw: null, pitch: null, dwellS: 0, label: 'there' }], 'Walking there', false);
  }

  /** Walk to a saved viewpoint and turn to its view. */
  goToViewpoint(v: Viewpoint): string | null {
    return this.playTour([{ viewpoint: v, dwellS: 0 }], `Walking to ${v.name}`, false);
  }

  /** Play a tour: every stop is planned first; an unreachable stop rejects the tour (named). */
  playTour(stops: readonly { viewpoint: Viewpoint; dwellS: number }[], name: string, isTour = true): string | null {
    if (this.nav !== 'walk' || !this.world) return 'Start walking first';
    const plans: TourStopPlan[] = [];
    for (const s of stops) {
      const el = this.levelElevation(s.viewpoint.levelId);
      const point = el === null ? null : viewpointStand(this.world, s.viewpoint, el, this.walkParams);
      if (!point) return `${isTour ? 'Tour not started: ' : ''}${s.viewpoint.name}: no room to stand there now`;
      const look = viewpointLook(s.viewpoint);
      plans.push({ point, yaw: look.yaw, pitch: look.pitch, dwellS: s.dwellS, label: s.viewpoint.name });
    }
    return this.startAutoWalk(plans, name, isTour);
  }

  private startAutoWalk(stops: TourStopPlan[], name: string, isTour: boolean): string | null {
    const nav = this.navPlanner();
    const from = this.here();
    if (!nav || !from || !this.world) return null;
    this.stopTour();
    const plan = planTour(nav, from, stops, this.walkParams);
    if (!plan.ok) return isTour ? `Tour not started: ${plan.label}: ${PATH_FAILURE_TEXT[plan.reason]}` : `Cannot walk there: ${PATH_FAILURE_TEXT[plan.reason]}`;
    // open the closed doors the routes go through (view state only)
    const doors = this.doorIds();
    for (const leg of plan.legs) for (const id of doorsOnPath(this.world, leg.route, doors, this.walkParams)) if (!this.design.isDoorOpen(id)) this.toggleDoor(id);
    this.tour = new TourPlayer(plan.legs, this.tourSpeed, this.reducedMotion ? 1.2 : 2.5);
    this.tourName = name;
    this.showRoute(plan.legs.flatMap((l) => l.route));
    this.walkKeys.clear();
    this.publishAutoWalk();
    this.requestRender();
    return null;
  }
  pauseTour() {
    this.tour?.pause();
    this.publishAutoWalk();
  }
  resumeTour(): string | null {
    const t = this.tour;
    const nav = this.navPlanner();
    if (!t || !nav) return null;
    const ok = t.resume((a, b) => {
      const r = nav.find(a, b);
      return r.ok ? r.points : null;
    }, this.here() ?? undefined);
    if (ok) {
      const leg = t.current;
      if (leg) for (const id of doorsOnPath(this.world!, leg.route, this.doorIds(), this.walkParams)) if (!this.design.isDoorOpen(id)) this.toggleDoor(id);
    }
    this.publishAutoWalk();
    this.requestRender();
    return ok ? null : 'No way on from here: the tour stopped';
  }
  stopTour() {
    if (!this.tour) return;
    this.tour = null;
    this.showRoute(null);
    this.publishAutoWalk();
  }
  setTourSpeed(v: number) {
    this.tourSpeed = Math.max(0.25, Math.min(1, v));
    if (this.tour) this.tour.speed = this.tourSpeed;
  }
  /** The user moved: an automatic walk pauses (resume carries on from there). */
  private interruptTour() {
    if (this.tour?.status !== 'playing') return;
    this.tour.pause();
    this.publishAutoWalk();
  }
  private publishAutoWalk() {
    const t = this.tour;
    let info: AutoWalkInfo;
    if (!t) info = IDLE_WALK;
    else {
      const leg = t.current;
      const label = t.legs.length > 1 ? `${this.tourName}: ${leg?.label ?? ''}` : this.tourName;
      info = { active: t.active, status: t.status, label, stop: Math.min(t.leg + 1, t.legs.length), stops: t.legs.length, phase: t.phase };
    }
    const a = this.autoWalk;
    if (a.active === info.active && a.status === info.status && a.label === info.label && a.stop === info.stop && a.phase === info.phase) return;
    this.autoWalk = info;
    if (t && (t.status === 'done' || t.status === 'stuck')) {
      if (t.status === 'stuck') this.onWalkMessage('The walk was blocked on the way and stopped');
      this.tour = null;
      this.showRoute(null);
      this.autoWalk = IDLE_WALK;
    }
    this.onAutoWalk(this.autoWalk);
  }
  /** The planned route as a line just above the floors (never in exports: removed when the walk ends). */
  private showRoute(pts: readonly NavPoint[] | null) {
    if (this.route) {
      this.scene.remove(this.route);
      this.route.geometry.dispose();
      (this.route.material as THREE.Material).dispose();
      this.route = null;
    }
    this.routePts = pts ?? [];
    if (!pts || pts.length < 2) return;
    const geo = new THREE.BufferGeometry().setFromPoints(pts.map((q) => new THREE.Vector3(q.x * M, q.feet * M + 0.03, q.z * M)));
    this.route = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x22d3ee, depthTest: false, transparent: true, opacity: 0.8 }));
    this.route.name = 'walk-route';
    this.route.renderOrder = 25;
    this.scene.add(this.route);
  }
  /** Where the walker stands and looks, as a viewpoint (without id and name). */
  currentView(): Omit<Viewpoint, 'id' | 'name'> | null {
    const w = this.walker;
    const doc = this.doc;
    if (!w || !doc) return null;
    const ev = levelElevationsMm(doc);
    // the highest level whose floor is at or below the feet (one step of tolerance)
    let li = 0;
    for (let i = 0; i < ev.length; i++) if (ev[i]! <= w.feet + this.walkParams.stepMm) li = i;
    const deg = 180 / Math.PI;
    return { levelId: doc.levels[li]!.id, x: Math.round(w.x), y: Math.round(w.z), yawDeg: Math.round(this.yaw * deg * 10) / 10, pitchDeg: Math.round(this.pitch * deg * 10) / 10 };
  }

  look(dxPx: number, dyPx: number) {
    this.interruptTour();
    const l = applyLook(this.yaw, this.pitch, dxPx, dyPx, this.walkSettings, this.nav === 'fly' ? FLY_PITCH_LIMIT_RAD : PITCH_LIMIT_RAD);
    this.yaw = l.yaw;
    this.pitch = l.pitch;
    this.applyLook();
    this.requestRender(true);
  }
  private applyLook() {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
  private placeEye() {
    const w = this.walker;
    if (!w) return;
    this.camera.position.set(w.x * M, (w.feet + this.walkParams.eyeMm) * M, w.z * M);
    this.applyLook();
    const doc = this.doc;
    if (doc && w.grounded) {
      const lid = doc.levels[levelAtFeet(levelElevationsMm(doc), w.feet, this.walkParams.stepMm)]?.id ?? '';
      if (lid && lid !== this.walkLevel) {
        const first = !this.walkLevel;
        this.walkLevel = lid;
        if (!first) this.onWalkLevel(lid);
      }
    }
  }

  /** The walker's surroundings for the mini-map (plan mm), or null when not walking. */
  minimap(spanMm: number): { shapes: MinimapShape[]; x: number; z: number; yaw: number; route: readonly NavPoint[] } | null {
    const w = this.walker;
    if (!w || !this.world || this.nav !== 'walk') return null;
    return { shapes: minimapShapes(this.world, w.x, w.z, w.feet, spanMm * 0.75, this.walkParams.heightMm), x: w.x, z: w.z, yaw: this.yaw, route: this.routePts };
  }
  /** Walk to a plan point on the walker's floor (a click on the mini-map). */
  walkToPlan(x: number, z: number): string | null {
    const w = this.walker;
    if (this.nav !== 'walk' || !this.world || !w) return null;
    const goal = goalPoint(this.world, x, z, w.feet + 1000, this.walkParams);
    if (!goal) return 'No room to stand there';
    return this.startAutoWalk([{ point: goal, yaw: null, pitch: null, dwellS: 0, label: 'there' }], 'Walking there', false);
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
    const touring = this.tour?.status === 'playing';
    this.walkLast = this.walkerMoving() || touring ? t : 0;
    if (!dt || !this.walker || !this.world) return;
    if (touring && this.tour) {
      const v = this.tour.step(this.world, { walker: this.walker, yaw: this.yaw, pitch: this.pitch }, Math.min(0.25, dt), this.walkParams);
      this.walker = v.walker;
      this.yaw = v.yaw;
      this.pitch = v.pitch;
      this.placeEye();
      this.publishAutoWalk();
      return;
    }
    const k = this.walkKeys;
    const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
    const forward = clamp1((k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) + this.stick.forward);
    const strafe = clamp1((k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0) + this.stick.strafe);
    this.walker = physicsStep(this.world, this.walker, { forward, strafe, run: k.has('shift'), yaw: this.yaw }, dt, this.walkParams);
    this.placeEye();
  }
  /** Fly speed multiplier (mouse wheel while flying). */
  flySpeedMul = 1;
  private flyVel: [number, number, number] = [0, 0, 0];
  private flyMoving() {
    return this.walkKeys.size > 0 || this.stickActive() || this.flyVel.some((v) => v !== 0);
  }
  /** Free flight (no collisions): eases in and out; forward follows the view, pitch included. */
  private flyStep(t: number) {
    const dt = this.walkLast ? Math.min(0.25, (t - this.walkLast) / 1000) : 0;
    this.walkLast = this.flyMoving() ? t : 0;
    if (!dt) return;
    const k = this.walkKeys;
    const base = (WALK_SPEED * this.walkSettings.speedMps) / DEFAULT_WALK_SETTINGS.speedMps;
    const speed = base * this.flySpeedMul * (k.has('shift') && !this.reducedMotion ? 3 : 1);
    const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
    const input = {
      forward: clamp1((k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) + this.stick.forward),
      strafe: clamp1((k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0) + this.stick.strafe),
      up: (k.has('e') || k.has(' ') ? 1 : 0) - (k.has('q') || k.has('c') ? 1 : 0),
    };
    const target = flyTarget(input, this.yaw, this.pitch, speed);
    this.flyVel = flyEase(this.flyVel, target, dt, this.reducedMotion ? FLY_EASE_RATE_REDUCED : FLY_EASE_RATE);
    const p = this.camera.position;
    p.x += this.flyVel[0] * dt;
    p.y = Math.max(0.3, p.y + this.flyVel[1] * dt);
    p.z += this.flyVel[2] * dt;
  }
  /** Mouse wheel while flying: faster (up) or slower (down); returns the new multiplier. */
  flySpeedBy(steps: number): number {
    const m = this.flySpeedMul * Math.pow(FLY_SPEED_MUL.step, steps);
    this.flySpeedMul = Math.round(Math.max(FLY_SPEED_MUL.min, Math.min(FLY_SPEED_MUL.max, m)) * 100) / 100;
    return this.flySpeedMul;
  }

  /* ------------------------------------------------------------ picking helpers */

  /** Raycaster through a canvas-relative pixel. */
  ray(px: number, py: number): THREE.Raycaster {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2((px / Math.max(1, r.width)) * 2 - 1, -(py / Math.max(1, r.height)) * 2 + 1);
    const rc = new THREE.Raycaster();
    // the camera may have moved since the last frame (walking, a click before the next render)
    this.camera.updateMatrixWorld();
    rc.setFromCamera(ndc, this.view);
    return rc;
  }
  /** Plan point (mm) where a ray meets the horizontal plane at `elevationMm`, or null. */
  planPoint(rc: THREE.Raycaster, elevationMm: number): { x: number; y: number } | null {
    const hit = rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -elevationMm * M), new THREE.Vector3());
    return hit ? { x: hit.x / M, y: hit.z / M } : null;
  }
  /** Millimetres per screen pixel at a world point (for snap tolerances). */
  mmPerPixel(at: THREE.Vector3): number {
    const h = Math.max(1, this.canvas.getBoundingClientRect().height);
    if (this.orthoActive) return (this.ortho.top - this.ortho.bottom) / this.ortho.zoom / h / M;
    const d = this.camera.position.distanceTo(at);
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
  private gizmoAt: { x: number; y: number; elevationMm: number } | null = null;
  setGizmo(at: { x: number; y: number; elevationMm: number } | null) {
    this.gizmoAt = at;
    this.gizmo.visible = !!at && !this.walking && !this.exploded && !this.viewSettings.lockEdits && this.modeCfg.gizmos;
    if (at) this.gizmoBase.set(at.x * M, at.elevationMm * M + 0.05, at.y * M);
    this.requestRender();
  }
  private scaleGizmo() {
    if (!this.gizmo.visible) return;
    this.gizmo.position.copy(this.gizmoBase);
    const s = this.orthoActive ? ((this.ortho.top - this.ortho.bottom) / this.ortho.zoom) * 0.045 : this.camera.position.distanceTo(this.gizmoBase) * 0.09;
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
    p.project(this.view);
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
    clearTimeout(this.settleTimer);
    this.stopRefining();
    this.acc?.dispose();
    this.wireMat?.dispose();
    clearTimeout(this.plannerWarm);
    this.showRoute(null);
    for (const d of this.disposers) d();
    this.controls.dispose();
    this.setStructure(null);
    this.setGuides([], 0);
    this.design.dispose();
    this.surroundings.dispose();
    this.groundShadow.dispose();
    for (const m of this.groundMats.values()) m.dispose();
    this.textures.dispose();
    this.models.dispose();
    for (const t of this.envTargets.values()) t.dispose();
    this.pmrem.dispose();
    this.ghostMat.dispose();
    for (const m of this.gizmoMats) m.dispose();
    for (const g of this.gizmoGeos) g.dispose();
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
    if (this.grid) {
      this.grid.geometry.dispose();
      (this.grid.material as THREE.Material).dispose();
    }
    this.ao?.dispose();
    this.ao = null;
    this.renderer.dispose();
    // give the context back now, not whenever the canvas is collected
    this.renderer.forceContextLoss();
  }
}

let webgl: boolean | null = null;
/**
 * Whether 3D can be drawn. Asked once, and its context given back at once: browsers keep about 16
 * and then drop the oldest, the 3D view on screen, which left it white.
 */
export function webglAvailable(): boolean {
  if (webgl !== null) return webgl;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    webgl = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}
