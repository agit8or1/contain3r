import { useEffect, useRef, useState } from 'react';
import { formatLength } from '@contain3r/model/v4';
import { supportCheck } from '@contain3r/geometry';
import { DEFAULT_WALK_SETTINGS, WALK_LIMITS, resolve, stickInput, type StructureSummary, type Tristate, type WalkSettings } from '@contain3r/render3d';
import { Interaction3D } from '../view3d/interaction3d';
import { Viewport3D, webglAvailable, type LevelMode, type NavMode, type SectionState } from '../view3d/Viewport3D';
import { Icon } from './Icons';
import { useEditor, useStore, useUi, useView3D } from './hooks';

function useResize(el: React.RefObject<HTMLElement | null>, fn: (w: number, h: number) => void) {
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const ro = new ResizeObserver(() => {
      const r = node.getBoundingClientRect();
      fn(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height)));
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, [el]);
}

/** A media query's current answer, kept up to date. */
function useMedia(query: string): boolean {
  const mq = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null);
  const [on, setOn] = useState(() => mq()?.matches ?? false);
  useEffect(() => {
    const m = mq();
    if (!m) return;
    const f = () => setOn(m.matches);
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, [query]);
  return on;
}

/** On-screen joystick for touch screens: drag the thumb to walk (analog, with a dead zone). */
function Joystick({ onMove }: { onMove: (forward: number, strafe: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const active = useRef<number | null>(null);
  const [thumb, setThumb] = useState({ x: 0, y: 0 });
  const R = 56;
  const update = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const m = Math.hypot(dx, dy);
    if (m > R) {
      dx *= R / m;
      dy *= R / m;
    }
    setThumb({ x: dx, y: dy });
    const v = stickInput(dx, dy, R);
    onMove(v.forward, v.strafe);
  };
  const end = (e: React.PointerEvent) => {
    if (active.current !== e.pointerId) return;
    active.current = null;
    setThumb({ x: 0, y: 0 });
    onMove(0, 0);
  };
  return (
    <div
      className="joystick"
      id="walk-joystick"
      ref={ref}
      role="application"
      aria-label="Movement joystick: drag to walk"
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => active.current === e.pointerId && update(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="joystick-thumb" style={{ transform: `translate(${thumb.x}px, ${thumb.y}px)` }} />
    </div>
  );
}

/** Walk settings: eye height, speed, field of view, look sensitivity, invert, reduced motion, touch controls. */
function WalkSettingsPanel({ value, units, onChange, onClose }: { value: WalkSettings; units: 'imperial' | 'metric'; onChange: (w: WalkSettings) => void; onClose: () => void }) {
  const set = (p: Partial<WalkSettings>) => onChange({ ...value, ...p });
  const tri = (id: string, label: string, v: Tristate, k: 'reducedMotion' | 'touch', auto: string) => (
    <label className="mini">
      <span>{label}</span>
      <select id={id} value={v} onChange={(e) => set({ [k]: e.target.value as Tristate })}>
        <option value="auto">{auto}</option>
        <option value="on">On</option>
        <option value="off">Off</option>
      </select>
    </label>
  );
  return (
    <div className="walk-settings" id="walk-settings" role="dialog" aria-label="Walk settings">
      <b>Walk settings</b>
      <label className="mini">
        <span>Eye height {formatLength(value.eyeMm, units)}</span>
        <input id="walk-eye" type="range" min={WALK_LIMITS.eyeMm[0]} max={WALK_LIMITS.eyeMm[1]} step={10} value={value.eyeMm} onChange={(e) => set({ eyeMm: Number(e.target.value) })} />
      </label>
      <label className="mini">
        <span>
          Walking speed {value.speedMps.toFixed(1)} m/s ({(value.speedMps * 2.23694).toFixed(1)} mph)
        </span>
        <input id="walk-speed" type="range" min={WALK_LIMITS.speedMps[0]} max={WALK_LIMITS.speedMps[1]} step={0.1} value={value.speedMps} onChange={(e) => set({ speedMps: Number(e.target.value) })} />
      </label>
      <label className="mini">
        <span>Field of view {Math.round(value.fovDeg)}°</span>
        <input id="walk-fov" type="range" min={WALK_LIMITS.fovDeg[0]} max={WALK_LIMITS.fovDeg[1]} step={1} value={value.fovDeg} onChange={(e) => set({ fovDeg: Number(e.target.value) })} />
      </label>
      <label className="mini">
        <span>Look sensitivity ×{value.lookSensitivity.toFixed(1)}</span>
        <input id="walk-look" type="range" min={WALK_LIMITS.lookSensitivity[0]} max={WALK_LIMITS.lookSensitivity[1]} step={0.1} value={value.lookSensitivity} onChange={(e) => set({ lookSensitivity: Number(e.target.value) })} />
      </label>
      <label className="check">
        <input id="walk-invert" type="checkbox" checked={value.invertY} onChange={(e) => set({ invertY: e.target.checked })} /> Invert up and down
      </label>
      {tri('walk-reduced', 'Reduced motion', value.reducedMotion, 'reducedMotion', 'As the system')}
      {tri('walk-touch', 'Touch joystick', value.touch, 'touch', 'On touch screens')}
      <p className="fine">Reduced motion caps the speed at 1 m/s, turns off running and eases starts and stops.</p>
      <div className="actions">
        <button className="btn small" id="walk-settings-reset" onClick={() => onChange({ ...DEFAULT_WALK_SETTINGS })}>
          Reset
        </button>
        <button className="btn small primary" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}

const NO_WEBGL = 'WebGL is not available in this browser, so the 3D view cannot be shown. The 2D plan and all other features still work.';

/** Interactive 3D view: select, move, rotate and place items; section box; levels; walk; structure. */
export function View3D({ canvasRef }: { canvasRef: React.RefObject<HTMLCanvasElement | null> }) {
  const ed = useEditor();
  const { ui } = useUi();
  const s = useStore();
  const v3 = useView3D();
  const wrap = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(webglAvailable() ? null : NO_WEBGL);
  const [nav, setNav] = useState<NavMode>('orbit');
  const [section, setSection] = useState<SectionState>({ enabled: false, topM: 100, maxXM: null, maxZM: null });
  const [summary, setSummary] = useState<StructureSummary | null>(null);
  const [heightM, setHeightM] = useState(10);
  const [locked, setLocked] = useState(false);
  const [showWalkSettings, setShowWalkSettings] = useState(false);
  const systemReduced = useMedia('(prefers-reduced-motion: reduce)');
  const coarse = useMedia('(pointer: coarse)');
  const ws = ui.settings.walk;
  const reduced = resolve(ws.reducedMotion, systemReduced);
  const joystick = nav !== 'orbit' && resolve(ws.touch, coarse);

  useEffect(() => {
    if (error || !canvasRef.current) return;
    let vp: Viewport3D;
    try {
      vp = new Viewport3D(canvasRef.current, ed.ui.settings.theme === 'dark');
    } catch (e) {
      setError(`3D view failed to start: ${(e as Error).message}`);
      return;
    }
    vp.onPointerLockChange = setLocked;
    const ia = new Interaction3D(vp, ed);
    v3.current = { vp, ia };
    const w = window as unknown as { __contain3r3d?: unknown; __contain3r3di?: unknown };
    w.__contain3r3d = vp;
    w.__contain3r3di = ia;
    const flags = () => ({ selection: ed.store.selection, errorIds: ed.derived.errorIds });
    vp.setLevels(ed.ui.settings.levels3d, ed.store.activeLevelId);
    vp.sync(ed.store.doc, undefined, flags());
    const total = () => Math.max(3, vp.designBounds.max.y + 0.5);
    setHeightM(total());
    const structure = () => {
      if (!ed.ui.settings.structure3d) return;
      setSummary(vp.setStructure({ doc: ed.store.doc, support: supportCheck(ed.store.doc, ed.index), elevationsMm: ed.derived.elevationsMm }));
    };
    structure();
    const gizmo = () => vp.setGizmo(ed.store.inTransaction ? null : ia.selectionCenter());
    gizmo();
    // follow every change, drag previews included (2D drags show live in 3D in split view)
    const off = ed.store.onChange((e) => {
      const committed = e.source !== 'preview';
      vp.sync(e.doc, e.source === 'load' ? undefined : e.dirty, flags(), committed);
      if (committed) {
        structure();
        setHeightM(total());
      }
      if (e.source === 'load') vp.fit();
    });
    let lastSel = ed.store.selection;
    let lastLevel = ed.store.activeLevelId;
    const unsub = ed.store.subscribe(() => {
      const st = ed.store;
      if (st.selection !== lastSel) {
        lastSel = st.selection;
        vp.setFlags({ selection: lastSel });
      }
      if (st.activeLevelId !== lastLevel) {
        lastLevel = st.activeLevelId;
        vp.setLevels(ed.ui.settings.levels3d, lastLevel);
      }
      gizmo();
    });
    return () => {
      off();
      unsub();
      ia.dispose();
      vp.dispose();
      v3.current = null;
      w.__contain3r3d = undefined;
      w.__contain3r3di = undefined;
    };
  }, [ed, error, canvasRef, v3]);

  useEffect(() => v3.current?.vp.setTheme(ui.settings.theme === 'dark'), [ui.settings.theme, v3]);
  useEffect(() => v3.current?.vp.setWalkSettings(ws, reduced), [ws, reduced, v3, error]);
  // a walk start picked in the plan (walk-start tool)
  useEffect(() => {
    const c = v3.current;
    const p = ui.walkStart;
    if (!c || !p) return;
    ed.setUi({ walkStart: null });
    const i = ed.store.doc.levels.findIndex((l) => l.id === p.levelId);
    const ok = c.vp.setNav('walk', ed.derived.elevationsMm[i] ?? 0, { x: p.x, y: p.y });
    setNav('walk');
    c.vp.canvas.focus();
    if (!ok) ed.toast('No room to stand at that point: the walk starts at the entrance instead');
  }, [ui.walkStart, ed, v3]);
  useEffect(() => {
    if (nav === 'orbit') setShowWalkSettings(false);
  }, [nav]);
  useEffect(() => v3.current?.vp.setLevels(ui.settings.levels3d, ed.store.activeLevelId), [ui.settings.levels3d, ed, v3]);
  useEffect(() => {
    const c = v3.current;
    if (!c) return;
    if (ui.settings.structure3d) setSummary(c.vp.setStructure({ doc: ed.store.doc, support: supportCheck(ed.store.doc, ed.index), elevationsMm: ed.derived.elevationsMm }));
    else {
      c.vp.setStructure(null);
      setSummary(null);
    }
  }, [ui.settings.structure3d, ed, v3]);
  useEffect(() => v3.current?.vp.setSection(section), [section, v3]);
  useEffect(() => {
    const c = v3.current;
    if (!c) return;
    c.vp.setNav(nav, ed.derived.elevationsMm[ed.store.doc.levels.findIndex((l) => l.id === ed.store.activeLevelId)] ?? 0);
    c.vp.setGizmo(nav !== 'orbit' ? null : c.ia.selectionCenter());
    if (nav !== 'orbit') c.vp.canvas.focus();
  }, [nav, ed, v3]);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const off = () => setNav('orbit');
    c.addEventListener('contain3r:walk-off', off);
    return () => c.removeEventListener('contain3r:walk-off', off);
  }, [canvasRef, error]);
  useResize(wrap, (w, h) => v3.current?.vp.resize(w, h, Math.min(2, window.devicePixelRatio || 1)));

  const u = s.doc.units;
  const placing = ui.tool.kind === 'place';
  const hint =
    nav === 'walk'
      ? locked
        ? 'Mouse look: move the mouse to look, W A S D to walk, click or E to open and close the door ahead. Esc releases the mouse.'
        : 'Walk: W A S D or arrows to move, drag to look (or Mouse look), Shift faster, E or click to open and close doors. Walls, closed doors, windows and furniture stop you; stairs take you up. Esc leaves.'
      : nav === 'fly'
        ? 'Fly: W A S D or arrows to move, drag to look, Q / E down / up, Shift faster. No collisions. Esc leaves.'
    : placing
      ? 'Click to place on the active level · Shift+click to place several · Esc to cancel'
      : 'Click to select · drag an item to move it (snaps like the plan) · arrows: move along x / y · ring: rotate 90° · drag empty space to orbit, right-drag to pan, wheel to zoom';
  const b = v3.current?.vp.designBounds;
  return (
    <div className="view3d" ref={wrap}>
      {error ? (
        <div className="view3d-msg" role="alert">
          {error}
        </div>
      ) : (
        <canvas ref={canvasRef} aria-label="3D view of the design. Click to select, drag to move, drag empty space to orbit." id="view3d-canvas" tabIndex={0} />
      )}
      {!error && (
        <div className="view3d-toolbar" role="toolbar" aria-label="3D view tools">
          <label className="mini">
            <span>Levels</span>
            <select id="levels3d" value={ui.settings.levels3d} onChange={(e) => ed.setSettings({ levels3d: e.target.value as LevelMode })}>
              <option value="all">All levels</option>
              <option value="upToActive">Up to active</option>
              <option value="activeOnly">Active only</option>
            </select>
          </label>
          <button className="btn" aria-pressed={section.enabled} id="btn-section" onClick={() => setSection((x) => ({ ...x, enabled: !x.enabled, topM: x.enabled ? x.topM : Math.min(x.topM, heightM) }))} title="Section box: cut the model to look inside">
            Section
          </button>
          {section.enabled && (
            <>
              <label className="mini">
                <span>Cut height {formatLength(Math.min(section.topM, heightM) * 1000, u)}</span>
                <input id="section-top" type="range" min={0.2} max={heightM} step={0.05} value={Math.min(section.topM, heightM)} onChange={(e) => setSection((x) => ({ ...x, topM: Number(e.target.value) }))} />
              </label>
              {b && (
                <>
                  <label className="mini">
                    <span>Cut x</span>
                    <input id="section-x" type="range" min={b.min.x} max={b.max.x + 0.01} step={0.05} value={section.maxXM ?? b.max.x + 0.01} onChange={(e) => setSection((x) => ({ ...x, maxXM: Number(e.target.value) >= b.max.x ? null : Number(e.target.value) }))} />
                  </label>
                  <label className="mini">
                    <span>Cut y</span>
                    <input id="section-z" type="range" min={b.min.z} max={b.max.z + 0.01} step={0.05} value={section.maxZM ?? b.max.z + 0.01} onChange={(e) => setSection((x) => ({ ...x, maxZM: Number(e.target.value) >= b.max.z ? null : Number(e.target.value) }))} />
                  </label>
                </>
              )}
            </>
          )}
          <button className="btn" aria-pressed={ui.settings.structure3d} id="btn-structure" onClick={() => ed.setSettings({ structure3d: !ui.settings.structure3d })} title="Structural overlay: castings, load paths, supports, wall removals (preliminary screen)">
            Structure
          </button>
          <button className="btn" aria-pressed={nav === 'walk'} id="btn-walk" onClick={() => setNav((x) => (x === 'walk' ? 'orbit' : 'walk'))} title="Walk through the house at eye height: walls, doors and furniture stop you, stairs take you up">
            Walk
          </button>
          <button className="btn" aria-pressed={nav === 'fly'} id="btn-fly" onClick={() => setNav((x) => (x === 'fly' ? 'orbit' : 'fly'))} title="Fly freely through the model (no collisions)">
            Fly
          </button>
          {nav === 'orbit' && (
            <button
              className="btn"
              id="btn-walk-pick"
              onClick={() => {
                ed.setTool({ kind: 'walk-start' });
                if (ui.view === '3d') ed.setUi({ view: 'split' });
              }}
              title="Pick the walk's start point in the 2D plan"
            >
              Start from plan
            </button>
          )}
          {nav === 'walk' && (
            <button className="btn" id="btn-walk-outside" onClick={() => v3.current?.vp.returnOutside()} title="Go back outside to the entrance">
              Outside
            </button>
          )}
          {nav !== 'orbit' && (
            <>
              <button className="btn" id="btn-mouse-look" aria-pressed={locked} onClick={() => (locked ? v3.current?.vp.unlockPointer() : v3.current?.vp.lockPointer())} title="Capture the mouse to look around; Esc releases it">
                Mouse look
              </button>
              <button className="btn" id="btn-walk-settings" aria-pressed={showWalkSettings} aria-expanded={showWalkSettings} onClick={() => setShowWalkSettings((x) => !x)} title="Eye height, speed, field of view, look and motion">
                Settings
              </button>
            </>
          )}
        </div>
      )}
      {summary && (
        <div className="structure-legend" id="structure-legend" role="note" aria-label="Structural overlay legend">
          <b>Structure — preliminary screen</b>
          <ul>
            <li>
              <i style={{ background: '#16a34a' }} /> On castings below: {summary.castings.casting}
            </li>
            <li>
              <i style={{ background: '#f59e0b' }} /> On a roof (engineer): {summary.castings.roof}
            </li>
            <li>
              <i style={{ background: '#dc2626' }} /> Nothing below: {summary.castings.none}
            </li>
            <li>
              <i style={{ background: '#3b82f6' }} /> Ground level: {summary.castings.ground} castings, {summary.supportPoints} support points
            </li>
            <li>
              <i style={{ background: '#ef4444', opacity: 0.6 }} /> Wall removals: {summary.joins}
            </li>
          </ul>
          <p className="fine">
            Geometric screen of corner castings, not a structural analysis. Support symbols are not footing sizes. {summary.engineeringItems} item{summary.engineeringItems === 1 ? '' : 's'} need a licensed engineer.
          </p>
        </div>
      )}
      {showWalkSettings && nav !== 'orbit' && <WalkSettingsPanel value={ws} units={u} onChange={(w) => ed.setSettings({ walk: w })} onClose={() => setShowWalkSettings(false)} />}
      {locked && <div className="walk-crosshair" id="walk-crosshair" aria-hidden="true" />}
      {joystick && !error && <Joystick onMove={(f, st) => v3.current?.vp.setStick(f, st)} />}
      <div className="canvas-hint view3d-hint">{hint}</div>
      {!error && (
        <div className="canvas-tools">
          <button className="btn icon" aria-label="Frame the whole design" onClick={() => v3.current?.vp.fit()} id="btn-fit-3d">
            <Icon name="fit" />
          </button>
        </div>
      )}
    </div>
  );
}
