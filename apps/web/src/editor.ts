/**
 * Editor controller: owns the store and everything derived from it, and exposes a snapshot
 * for the React UI (useSyncExternalStore). Framework-free.
 *
 * Data flow:  command → EditorStore (patches) → ChangeEvent
 *               → SpatialIndex.update(dirty ids)          (every change, incl. drag previews)
 *               → TakeoffEngine.update / warnings / spaces (committed changes; incremental)
 *               → Autosaver (committed changes; debounced)
 *               → UI snapshot + canvas redraw
 */
import { noteProblem } from './problems';
import type { ConstructionOverlay } from '@contain3r/render3d';
import { DEFAULT_LEVEL_HEIGHT_MM, emptyDesign, formatArea, levelElevationsMm, newId, parseDesignFile, validateDesign, type BedroomSize, type Design, type Entity, type Issue } from '@contain3r/model/v4';
import type { HealthArea, HomeSystems } from '@contain3r/reports';
import { inBackground } from './background';
import { loadSample } from './samples';
import { SpatialIndex, detectRooms, detectSpaces, type Room, type SnapGuide, type Space } from '@contain3r/geometry';
import { Autosaver, EditorStore, MemoryRepository, copyBeforeBigChange, keepStoredText, type ChangeEvent, type Mutation, type ProjectMeta, type ProjectRepository, type Result, type SaveStatus } from '@contain3r/editor-core';
import { reloadUrl, type Deployment } from './version';
import { DEFAULT_WALK_SETTINGS, normaliseRenderSettings, normaliseView3D, normaliseWalkSettings, type RenderSettings, type View3DSettings, type WalkSettings } from '@contain3r/render3d';
import { TakeoffEngine, TakeoffV2Engine, designSnapshot, designWarnings, printed, roomSize, type PlaceState, type SnapRoom, type DesignWarning, type Takeoff, type TakeoffV2 } from '@contain3r/engine';

export type Tool = { kind: 'select' } | { kind: 'place'; template: Entity; viaDrag: boolean } | { kind: 'wall' } | { kind: 'cut' } | { kind: 'walk-start' };
export type ViewMode = '2d' | '3d' | 'split';
export type LevelMode3D = 'all' | 'upToActive' | 'activeOnly';
export type ThemeName = 'dark' | 'light';

export interface Settings {
  theme: ThemeName;
  grid: boolean;
  snapObjects: boolean;
  snapGrid: boolean;
  showDimensions: boolean;
  showUnderlay: boolean;
  /** 3D: which levels to show */
  levels3d: LevelMode3D;
  /** 3D: structural overlay (preliminary screen) */
  structure3d: boolean;
  /** parts of the structure view switched off (render3d STRUCTURE_PARTS) */
  structureHidden: string[];
  /** 3D walkthrough: eye height, speed, field of view, look, reduced motion, touch controls */
  walk: WalkSettings;
  /** 3D viewing modes: hidden categories, wall opacity, projection, exploded, mini-map */
  view3d: View3DSettings;
  /** 3D rendering: mode (design, realistic, presentation), quality, sun, environment, exposure */
  render: RenderSettings;
  /** the cost bar stays on screen */
  costBar: boolean;
  /** every design change is tried first, with its cost, until it is applied */
  tryEdits: boolean;
  /** say while something is placed or dragged whether it fits there */
  liveCheck: boolean;
  /** with it: the floor the item needs, and the nearest place where it fits */
  showClearances: boolean;
  showRecommended: boolean;
  /** what does not fit is not put down (Alt: anyway), or is put at the nearest place where it does */
  keepValid: boolean;
  snapValid: boolean;
  /** side panel widths (px) and whether they are folded away */
  leftW: number;
  rightW: number;
  leftOff: boolean;
  rightOff: boolean;
  /** library items marked as favourites, and the last ones placed (palette ids) */
  favourites: string[];
  recents: string[];
  /** who the steps are explained for (steps.ts READERS) */
  reader: string;
}

export interface Notice {
  title: string;
  body: string;
  items?: string[];
  tone?: 'info' | 'warn' | 'bad';
  /** offer to download this text as a file */
  download?: { name: string; text: string };
}

export interface Derived {
  takeoff: Takeoff;
  /** assembly-based material takeoff (T1) */
  takeoff2: TakeoffV2;
  warnings: DesignWarning[];
  spaces: Space[];
  /** spaces split by interior walls (net areas from typical interior sizes — unverified) */
  rooms: Room[];
  /** room key → the room as the plans, schedules and checks see it: its name and its size between the finishes */
  snapRooms: ReadonlyMap<string, SnapRoom>;
  /** room key → what the 2D plan writes in it, as in the build plans */
  roomLabels: ReadonlyMap<string, readonly [string, string, string]>;
  /** walls that are not orthogonal (they do not split rooms yet) */
  diagonalWallIds: string[];
  elevationsMm: number[];
  errorIds: Set<string>;
  engineeringIds: Set<string>;
  /** ms spent on the last derived recalculation */
  recalcMs: number;
  revision: number;
}

export interface UiState {
  tool: Tool;
  view: ViewMode;
  settings: Settings;
  saveStatus: SaveStatus;
  saveError: string | null;
  persistent: boolean;
  cursor: { x: number; y: number } | null;
  zoomPct: number;
  guides: readonly SnapGuide[];
  notice: Notice | null;
  modal: null | 'find' | 'dashboard' | 'schedule' | 'export' | 'explorer' | 'projects' | 'samples' | 'build-plans' | 'optimize' | 'versions' | 'steps' | 'foundations' | 'property' | 'roofs' | 'floors' | 'courtyard' | 'showers' | 'change' | 'storage-unit' | 'space' | 'readiness' | 'wizard' | 'help' | 'about' | 'allowances' | 'server' | 'takeoff-settings' | 'data-sources' | 'product-search' | 'render';
  /** tab to show when the About dialog opens */
  aboutTab: AboutTab;
  projects: ProjectMeta[];
  toast: string | null;
  /** this page's deployment (version.json), null from disk or before it loads */
  deployment: Deployment | null;
  /** a newer deployment that is live on the server, offered as a reload */
  update: Deployment | null;
  /** an update reload is in progress (saving first) */
  updating: boolean;
  /** the update banner was closed (the version button keeps a dot) */
  updateDismissed: boolean;
  /** a walk start picked in the plan, for the 3D view to start walking there */
  walkStart: { x: number; y: number; levelId: string } | null;
  /** construction layers drawn over the plan and the 3D view (ui/ConstructionInspector.tsx) */
  overlay: ConstructionOverlay | null;
  /** the part of the floor for which a better use is looked for (ui/SpaceContent.tsx); null: the whole home */
  spaceAt: { name: string; levelId: string; rects: { minX: number; maxX: number; minY: number; maxY: number }[] } | null;
  /** what the last check found, for the properties of an item; `doc`: the design it was made of */
  found: { doc: Design; list: { text: string; ids: readonly string[]; tone: 'bad' | 'partial' | 'none'; word: string }[] } | null;
  /** a correction from the Checks tab is on trial: it has its own Apply and Cancel, so the cost bar steps back */
  correcting: boolean;
  /** counts the times something asked for the panel on the right: on a phone it is a drawer that has to open */
  panelAsked: number;
  /** how the place of what is being placed or dragged is, in words */
  placing: { state: PlaceState; text: string } | null;
  /** an item of the materials list to show in the model, for the inspector */
  inspectItem: string | null;
}

export type AboutTab = 'about' | 'changes' | 'status' | 'limitations' | 'updates';

const SETTINGS_KEY = 'contain3r.settings';

function loadSettings(): Settings {
  const d: Settings = { theme: 'dark', grid: true, snapObjects: true, snapGrid: true, showDimensions: true, showUnderlay: true, levels3d: 'all', structure3d: false, structureHidden: [], walk: { ...DEFAULT_WALK_SETTINGS }, view3d: normaliseView3D(null), render: normaliseRenderSettings(null), costBar: false, tryEdits: false, liveCheck: true, showClearances: true, showRecommended: true, keepValid: false, snapValid: false, leftW: 287, rightW: 352, leftOff: false, rightOff: false, favourites: [], recents: [], reader: 'owner' };
  try {
    const raw = globalThis.localStorage?.getItem(SETTINGS_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<Settings>;
      for (const k of Object.keys(d) as (keyof Settings)[]) if (typeof s[k] === typeof d[k]) (d as unknown as Record<string, unknown>)[k] = s[k];
      if (!['all', 'upToActive', 'activeOnly'].includes(d.levels3d)) d.levels3d = 'all';
      if (!Array.isArray(d.structureHidden)) d.structureHidden = [];
      for (const k of ['favourites', 'recents'] as const) d[k] = Array.isArray(d[k]) ? d[k].filter((x) => typeof x === 'string').slice(0, 60) : [];
      d.leftW = Math.min(480, Math.max(240, d.leftW || 287));
      d.rightW = Math.min(620, Math.max(300, d.rightW || 352));
      d.walk = normaliseWalkSettings(s.walk);
      d.view3d = normaliseView3D(s.view3d);
      d.render = normaliseRenderSettings(s.render);
    }
  } catch {
    /* settings are optional */
  }
  return d;
}

export class Editor {
  readonly store: EditorStore;
  readonly index = new SpatialIndex();
  readonly engine = new TakeoffEngine();
  readonly engine2 = new TakeoffV2Engine();
  readonly saver: Autosaver;
  derived: Derived;
  ui: UiState;
  private listeners = new Set<() => void>();
  private uiVersion = 0;
  private snap: { ui: UiState; derived: Derived; v: number } | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  /** redraw hook set by the plan canvas */
  requestRender: () => void = () => {};

  constructor(
    doc: Design,
    readonly repo: ProjectRepository,
  ) {
    this.store = new EditorStore(doc);
    this.index.rebuild(doc);
    this.derived = this.compute(doc, 0);
    this.saver = new Autosaver(this.store, repo, 400);
    this.ui = {
      tool: { kind: 'select' },
      view: '2d',
      settings: loadSettings(),
      saveStatus: 'saved',
      saveError: null,
      persistent: repo.persistent,
      cursor: null,
      zoomPct: 100,
      guides: [],
      notice: null,
      modal: null,
      aboutTab: 'about',
      projects: [],
      toast: null,
      deployment: null,
      update: null,
      updating: false,
      updateDismissed: false,
      walkStart: null,
      overlay: null,
      spaceAt: null,
      found: null,
      inspectItem: null,
      correcting: false,
      panelAsked: 0,
      placing: null,
    };
    this.store.autoTrial = this.ui.settings.tryEdits;
    this.store.alongside = copyBeforeBigChange;
    this.store.onChange((e) => this.onChange(e));
    this.store.subscribe(() => this.emit());
    this.saver.onStatus((s) => this.setUi({ saveStatus: s, saveError: this.saver.lastError }));
  }

  /* ------------------------------------------------------------ subscription */

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => {
    const v = this.store.getSnapshot().version * 1_000_000 + this.uiVersion;
    if (!this.snap || this.snap.v !== v) this.snap = { ui: this.ui, derived: this.derived, v };
    return this.snap;
  };
  private emit() {
    this.requestRender();
    for (const fn of this.listeners) fn();
  }
  setUi(p: Partial<UiState>) {
    this.ui = { ...this.ui, ...p };
    this.uiVersion++;
    this.emit();
  }
  setSettings(p: Partial<Settings>) {
    const settings = { ...this.ui.settings, ...p };
    try {
      globalThis.localStorage?.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* ignore */
    }
    this.store.autoTrial = settings.tryEdits;
    this.setUi({ settings });
  }

  /* ------------------------------------------------------------ derived data */

  private onChange(e: ChangeEvent) {
    if (e.source === 'load' || e.structural && e.dirty.size === 0 && e.patches.some((p) => p.path.length === 0)) this.index.rebuild(e.doc);
    else this.index.update(e.doc, e.dirty);
    if (e.source === 'preview') return;
    try {
      this.derived = this.compute(e.doc, this.derived.revision + 1);
    } catch (err) {
      // the change itself stands and is saved; only the quantities and checks are from before it
      console.error(err);
      noteProblem(`Quantities failed: ${(err as Error).stack ?? String(err)}`);
      this.toast('Quantities and checks could not be updated for this change; undo it to go back');
    }
  }

  private compute(doc: Design, revision: number): Derived {
    const t0 = performance.now();
    const takeoff = this.engine.update(doc);
    const warnings = designWarnings(doc, this.index);
    const spaces = detectSpaces(doc);
    const { rooms, diagonalWallIds } = detectRooms(doc, spaces);
    const takeoff2 = this.engine2.update(doc, revision, { rooms });
    const errorIds = new Set<string>();
    const engineeringIds = new Set<string>();
    for (const w of warnings) {
      if (w.code === 'overlap') for (const id of w.ids) errorIds.add(id);
      else if (w.engineering) for (const id of w.ids) engineeringIds.add(id);
    }
    const snapRooms = new Map(designSnapshot(doc).rooms.map((r) => [r.key, r]));
    const len = printed(doc);
    const roomLabels = new Map([...snapRooms].map(([k, r]) => [k, [r.name, formatArea(r.usableMm2, doc.units), roomSize(r, len)] as const]));
    return { takeoff, takeoff2, warnings, spaces, rooms, snapRooms, roomLabels, diagonalWallIds, elevationsMm: levelElevationsMm(doc), errorIds, engineeringIds, recalcMs: performance.now() - t0, revision };
  }

  /* ------------------------------------------------------------ commands */

  run(m: Mutation): Result {
    const r = this.store.execute(m);
    if (!r.ok && r.error) this.toast(r.error);
    return r;
  }

  toast(msg: string) {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.setUi({ toast: msg });
    this.toastTimer = setTimeout(() => this.setUi({ toast: null }), 2600);
  }

  setTool(tool: Tool) {
    // walls are drawn on the plan: show it when only the 3D view is open
    const view = (tool.kind === 'wall' || tool.kind === 'cut') && this.ui.view === '3d' ? 'split' : this.ui.view;
    this.setUi({ tool, guides: [], view });
  }

  /** A walk start picked in the plan (walk-start tool): the 3D view starts walking there. */
  pickWalkStart(x: number, y: number) {
    this.setUi({ walkStart: { x, y, levelId: this.store.activeLevelId }, tool: { kind: 'select' }, guides: [], view: this.ui.view === '2d' ? 'split' : this.ui.view });
  }

  /** Level directly below the active one (for the underlay and stacking snaps). */
  levelBelow(): string | null {
    const ls = this.store.doc.levels;
    const i = ls.findIndex((l) => l.id === this.store.activeLevelId);
    return i > 0 ? ls[i - 1]!.id : null;
  }

  levelHeightMm(levelId: string): number {
    const i = this.store.doc.levels.findIndex((l) => l.id === levelId);
    const e = this.derived.elevationsMm;
    return i >= 0 && i + 1 < e.length ? e[i + 1]! - e[i]! : DEFAULT_LEVEL_HEIGHT_MM;
  }

  /* ------------------------------------------------------------ updates */

  /**
   * Reload into a newer deployment without losing work: wait for any drag to finish, save, and
   * reload only when the save succeeded. Without browser storage the user must save to a file first.
   */
  async applyUpdate(): Promise<boolean> {
    const d = this.ui.update;
    if (!d || this.trialOpen()) return false;
    this.setUi({ updating: true });
    try {
      for (let i = 0; i < 50 && this.store.inTransaction; i++) await new Promise((r) => setTimeout(r, 100));
      if (this.store.inTransaction) throw new Error('an edit is still in progress');
      await this.saver.flush();
      if (!this.repo.persistent) {
        this.setUi({ notice: { title: 'Save your design first', body: 'This browser does not keep projects, so reloading would lose the design. Use File → Save to file, then reload.', tone: 'warn' } });
        return false;
      }
      if (this.saver.status !== 'saved') throw new Error(this.saver.lastError ? `the design could not be saved (${this.saver.lastError})` : 'the design is not saved yet');
      this.navigate(reloadUrl(d));
      return true;
    } catch (e) {
      this.setUi({ notice: { title: 'Update postponed', body: `Not reloaded because ${(e as Error).message}. Your design is still open; save it to a file to be safe.`, tone: 'bad' } });
      return false;
    } finally {
      this.setUi({ updating: false });
    }
  }
  /** replaced in tests */
  navigate = (url: string) => location.replace(url);

  /* ------------------------------------------------------------ projects */

  /** Opening another design would lose changes being tried: asks for a decision first. */
  private trialOpen(): boolean {
    if (!this.store.inTrial) return false;
    this.setUi({ modal: null, notice: { title: 'You are trying changes', body: 'Apply, cancel or save them as an alternative first (the bar under the drawing).', tone: 'warn' } });
    return true;
  }

  async refreshProjects() {
    try {
      this.setUi({ projects: await this.repo.list() });
    } catch (e) {
      this.toast(`Could not list projects: ${(e as Error).message}`);
    }
  }

  async openProject(id: string) {
    if (this.trialOpen()) return;
    await this.saver.flush();
    const r = await this.repo.load(id);
    if (!r.ok) {
      this.setUi({ notice: { title: 'Project could not be opened', body: r.error, tone: 'bad', ...(r.raw ? { download: { name: `contain3r-recovered-${id}.json`, text: r.raw } } : {}) } });
      return;
    }
    this.store.load(r.design);
    this.setUi({ modal: null, tool: { kind: 'select' } });
    await this.repo.setSetting('lastProject', r.design.id).catch(() => {});
    if (r.issues.length) this.showRepairs(r.issues, r.design.name, r.raw);
  }

  async newProject(name = 'Untitled design') {
    if (this.trialOpen()) return;
    await this.saver.flush();
    const d = emptyDesign(name);
    this.store.load(d);
    this.setUi({ modal: null, tool: { kind: 'select' } });
    this.saver.markDirty();
    await this.repo.setSetting('lastProject', d.id).catch(() => {});
  }

  /** Open a fresh copy of a sample design as a new project (the sample itself never changes). */
  async openSample(id: string) {
    let d: Design | null;
    try {
      d = await loadSample(id);
    } catch (e) {
      this.toast(e instanceof Error ? e.message : 'The sample did not open.');
      return;
    }
    if (d) await this.openNewDesign(d, `Opened sample: ${d.name}`);
  }

  /**
   * Open a home the program made in the browser: finished, checked and corrected first (finishHome).
   * True once it is open; otherwise nothing has changed.
   */
  async openGenerated(design: Design, systems: HomeSystems, message: string, step?: (text: string) => void, stopped?: () => boolean | 'keep'): Promise<boolean> {
    if (this.trialOpen()) return false;
    try {
      const home = await inBackground('finish', design, [systems], step, stopped);
      if (!home) return false;
      const n = home.left.length;
      await this.openNewDesign(home.design, `${message}. ${home.early ? `${home.early}. ` : ''}${n ? `Checked: ${n} ${n === 1 ? 'point' : 'points'} left to look at in the Checks tab` : 'Checked: nothing found that would not work. An engineer and the building department still have to look at it'}`);
      return true;
    } catch (e) {
      this.toast(e instanceof Error ? e.message : 'The home could not be checked, so it was not opened.');
      return false;
    }
  }

  /** The design health of a home the wizard would make, finished and corrected as it would be; nothing is opened. */
  async healthOfGenerated(design: Design, systems: HomeSystems, step?: (text: string) => void): Promise<{ areas: HealthArea[]; cents: number; seats: number; bedrooms: BedroomSize[] }> {
    return (await inBackground('health', design, [systems], step))!;
  }

  /** Open a design as a new project, after validating it. What the program makes itself goes through openGenerated. */
  async openNewDesign(design: Design, message: string) {
    if (this.trialOpen()) return;
    const v = validateDesign(JSON.parse(JSON.stringify(design)));
    if (!v.ok) {
      this.toast(`The design did not open: ${v.issues.map((i) => i.message).join('; ')}`);
      return;
    }
    const d = v.design;
    d.id = newId();
    await this.saver.flush();
    this.store.load(d);
    this.setUi({ modal: null, tool: { kind: 'select' } });
    this.saver.markDirty();
    await this.saver.flush();
    await this.repo.setSetting('lastProject', d.id).catch(() => {});
    this.toast(message);
  }

  async deleteProject(id: string) {
    if (id === this.store.doc.id && this.trialOpen()) return;
    await this.repo.delete(id);
    if (id === this.store.doc.id) await this.newProject();
    await this.refreshProjects();
  }

  async duplicateProject() {
    if (this.trialOpen()) return;
    await this.saver.flush();
    const d = structuredClone(this.store.doc);
    d.id = newId();
    d.name = `${d.name} (copy)`.slice(0, 120);
    d.createdAt = d.updatedAt = new Date().toISOString();
    this.store.load(d);
    this.saver.markDirty();
    await this.saver.flush();
    await this.repo.setSetting('lastProject', d.id).catch(() => {});
    this.toast('Project duplicated');
  }

  /** Open a design file (v4 or legacy). The design becomes a new project. */
  async importFile(text: string, fileName: string) {
    if (this.trialOpen()) return false;
    const r = parseDesignFile(text, { fileName });
    if (!r.ok) {
      this.setUi({ notice: { title: 'File could not be opened', body: r.issues.map((i) => i.message).join('; '), tone: 'bad' } });
      return false;
    }
    await this.saver.flush();
    const existing = await this.repo.load(r.design.id).catch(() => null);
    if (existing?.ok) {
      r.design.id = newId(); // never overwrite a stored project with a file of the same id
    }
    // converted or repaired on the way in: the file as it was stays with the project
    if (r.format !== 'contain3r-v4' || r.issues.length) await keepStoredText(this.repo, r.design.id, text);
    this.store.load(r.design);
    this.saver.markDirty();
    await this.repo.setSetting('lastProject', r.design.id).catch(() => {});
    if (r.issues.length || r.design.provenance?.notes?.length) this.showIssues(r.format.startsWith('legacy') ? 'Classic design imported' : 'Design opened with repairs', r.issues, r.design.provenance?.notes);
    else this.toast(`Opened ${fileName}`);
    return true;
  }

  /** a stored project that was not right: what was changed, and the project as it was */
  showRepairs(issues: Issue[], name: string, raw?: string) {
    this.showIssues('Project opened with repairs', issues);
    if (raw && this.ui.notice) this.setUi({ notice: { ...this.ui.notice, body: 'Some items were removed or adjusted. The project as it was is kept: save it to a file here, or later under File → Projects.', download: { name: beforeRepairsFile(name), text: raw } } });
  }

  showIssues(title: string, issues: Issue[], notes: string[] = []) {
    const items = [...notes, ...issues.slice(0, 50).map((i) => `${i.path ? i.path + ': ' : ''}${i.message}`)];
    if (issues.length > 50) items.push(`…and ${issues.length - 50} more`);
    this.setUi({ notice: { title, body: issues.length ? 'Some items were removed or adjusted:' : 'Notes:', items, tone: issues.length ? 'warn' : 'info' } });
  }
}

export const beforeRepairsFile = (name: string) => `${name.replace(/[^\w-]+/g, '-').slice(0, 60) || 'design'}-before-repairs.json`;

/** Pick IndexedDB when it works, else an in-memory store (with a visible "not saved" warning). */
export async function createRepository(): Promise<ProjectRepository> {
  const { IdbRepository } = await import('@contain3r/editor-core');
  const f = globalThis.indexedDB;
  if (f) {
    const repo = new IdbRepository(f);
    try {
      await repo.open();
      return repo;
    } catch {
      /* fall through */
    }
  }
  return new MemoryRepository();
}
