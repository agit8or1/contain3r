import { noteProblem } from '../problems';
import { Fragment, useEffect, useRef, useState } from 'react';
import { WALKTHROUGH_LIMITS, formatLength, newId, type Viewpoint } from '@contain3r/model/v4';
import { deleteTour, deleteViewpoint, renameViewpoint, saveTour, saveViewpoint } from '@contain3r/editor-core';
import { supportCheck } from '@contain3r/geometry';
import { drainageArrows } from '@contain3r/engine';
import {
  DEFAULT_WALK_SETTINGS,
  WALK_LIMITS,
  resolve,
  stickInput,
  type StructurePart,
  type StructureSummary,
  type Tristate,
  type WalkSettings,
  VIEW_STYLES,
  VIEW_STYLE_INFO,
  styleOf,
  withViewStyle,
  type ViewStyleId,
} from '@contain3r/render3d';
import { Interaction3D } from '../view3d/interaction3d';
import {
  Viewport3D,
  webglAvailable,
  type AutoWalkInfo,
  type LevelMode,
  type NavMode,
  type SectionState,
} from '../view3d/Viewport3D';
import { Icon } from './Icons';
import { download } from '../export';
import { LightingPanel, Minimap, ViewPanel } from './ViewModes';
import { Popover } from './Popover';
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
  const mq = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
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

const LEGEND_PLACE = 'contain3r.legendPos';
type LegendPos = { x: number; y: number } | null;
function savedLegendPos(): LegendPos {
  try {
    const p = JSON.parse(localStorage.getItem(LEGEND_PLACE) ?? 'null') as LegendPos;
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null;
  } catch {
    return null;
  }
}

/**
 * Key to the structural overlay: bottom left, out of the way. Drag it by its title to put it
 * elsewhere (remembered on this device); double-click the title to send it back.
 */
function StructureLegend({ summary, raised, hidden, onHide, onOff }: { summary: StructureSummary; raised: boolean; hidden: readonly string[]; onHide: (parts: string[]) => void; onOff: () => void }) {
  const part = (k: StructurePart, label: string) => (
    <label>
      <input type="checkbox" id={`structure-${k}`} checked={!hidden.includes(k)} onChange={(e) => onHide(e.target.checked ? hidden.filter((x) => x !== k) : [...hidden, k])} /> {label}
    </label>
  );
  const ref = useRef<HTMLDivElement>(null);
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const [pos, setPos] = useState<LegendPos>(savedLegendPos);
  const store = (p: LegendPos) => {
    try {
      if (p) localStorage.setItem(LEGEND_PLACE, JSON.stringify(p));
      else localStorage.removeItem(LEGEND_PLACE);
    } catch {
      // private browsing: the place is kept until the page closes
    }
  };
  const end = () => {
    if (grab.current) store(pos);
    grab.current = null;
  };
  // CSS keeps the title inside the view when the view gets smaller
  const style = pos ? { left: `max(0px, min(${pos.x}px, 100% - 260px))`, top: `max(0px, min(${pos.y}px, 100% - 40px))`, right: 'auto', bottom: 'auto' } : undefined;
  return (
    <div ref={ref} className={`structure-legend${raised ? ' raised' : ''}`} id="structure-legend" role="group" aria-label="Structural overlay legend" style={style}>
      <button className="btn small" id="btn-structure-off" title="Turn the structure view off (the Structure button turns it on again)" onClick={onOff}>
        Off
      </button>
      <b
        className="legend-title"
        title="Drag to move; double-click to put back"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const r = ref.current!.getBoundingClientRect();
          grab.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
          e.currentTarget.setPointerCapture(e.pointerId);
          e.preventDefault();
        }}
        onPointerMove={(e) => {
          const el = ref.current;
          const area = (el?.offsetParent as HTMLElement | null)?.getBoundingClientRect();
          if (!grab.current || !el || !area) return;
          const fit = (v: number, max: number) => Math.round(Math.max(0, Math.min(v, max)));
          setPos({ x: fit(e.clientX - area.left - grab.current.dx, area.width - el.offsetWidth), y: fit(e.clientY - area.top - grab.current.dy, area.height - el.offsetHeight) });
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onDoubleClick={() => {
          setPos(null);
          store(null);
        }}
      >
        Structure — preliminary screen
      </b>
      {part('castings', 'Castings')}
      {!hidden.includes('castings') && <ul>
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
          <i style={{ background: '#3b82f6' }} /> Ground level: {summary.castings.ground}
        </li>
      </ul>}
      {part('load-paths', 'Load paths (green lines)')}
      {part('support-points', `Support points: ${summary.supportPoints}`)}
      {part('wall-removals', `Wall removals (red outlines): ${summary.joins}`)}
      <p className="fine">
        Geometric screen of corner castings, not a structural analysis. Support symbols are not footing sizes.{' '}
        {summary.engineeringItems} item{summary.engineeringItems === 1 ? '' : 's'} need a licensed engineer.
      </p>
    </div>
  );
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
function WalkSettingsPanel({
  value,
  units,
  onChange,
  onClose,
}: {
  value: WalkSettings;
  units: 'imperial' | 'metric';
  onChange: (w: WalkSettings) => void;
  onClose: () => void;
}) {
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
        <input
          id="walk-eye"
          type="range"
          min={WALK_LIMITS.eyeMm[0]}
          max={WALK_LIMITS.eyeMm[1]}
          step={10}
          value={value.eyeMm}
          onChange={(e) => set({ eyeMm: Number(e.target.value) })}
        />
      </label>
      <label className="mini">
        <span>
          Walking speed {value.speedMps.toFixed(1)} m/s ({(value.speedMps * 2.23694).toFixed(1)} mph)
        </span>
        <input
          id="walk-speed"
          type="range"
          min={WALK_LIMITS.speedMps[0]}
          max={WALK_LIMITS.speedMps[1]}
          step={0.1}
          value={value.speedMps}
          onChange={(e) => set({ speedMps: Number(e.target.value) })}
        />
      </label>
      <label className="mini">
        <span>Field of view {Math.round(value.fovDeg)}°</span>
        <input
          id="walk-fov"
          type="range"
          min={WALK_LIMITS.fovDeg[0]}
          max={WALK_LIMITS.fovDeg[1]}
          step={1}
          value={value.fovDeg}
          onChange={(e) => set({ fovDeg: Number(e.target.value) })}
        />
      </label>
      <label className="mini">
        <span>Look sensitivity ×{value.lookSensitivity.toFixed(1)}</span>
        <input
          id="walk-look"
          type="range"
          min={WALK_LIMITS.lookSensitivity[0]}
          max={WALK_LIMITS.lookSensitivity[1]}
          step={0.1}
          value={value.lookSensitivity}
          onChange={(e) => set({ lookSensitivity: Number(e.target.value) })}
        />
      </label>
      <label className="check">
        <input
          id="walk-invert"
          type="checkbox"
          checked={value.invertY}
          onChange={(e) => set({ invertY: e.target.checked })}
        />{' '}
        Invert up and down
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

/** Saved viewpoints and tours (§8): save where you stand, walk to a viewpoint, build and play tours. */
function ToursPanel({ vp, onClose }: { vp: () => Viewport3D | undefined; onClose: () => void }) {
  const ed = useEditor();
  const s = useStore();
  const wt = s.doc.walkthrough ?? { viewpoints: [], tours: [] };
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [dwell, setDwell] = useState(3);
  const [tourName, setTourName] = useState('');
  const byId = new Map(wt.viewpoints.map((v) => [v.id, v]));
  const inTour = picked.filter((id) => byId.has(id));
  const say = (msg: string | null) => msg && ed.toast(msg);
  const saveView = () => {
    const v = vp()?.currentView();
    if (!v) return;
    const r = ed.run(saveViewpoint({ id: newId(), name: name.trim() || `View ${wt.viewpoints.length + 1}`, ...v }));
    if (r.ok) {
      setName('');
      ed.toast('Viewpoint saved');
    }
  };
  const play = (stops: { viewpoint: Viewpoint; dwellS: number }[], title: string) => {
    const msg = vp()?.playTour(stops, title) ?? null;
    say(msg);
    if (!msg) onClose();
  };
  return (
    <div className="walk-settings tours-panel" id="tours-panel" role="dialog" aria-label="Viewpoints and tours">
      <b>Viewpoints</b>
      <div className="row">
        <input
          id="viewpoint-name"
          placeholder={`View ${wt.viewpoints.length + 1}`}
          value={name}
          maxLength={WALKTHROUGH_LIMITS.maxNameLength}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && saveView()}
          aria-label="Name of the new viewpoint"
        />
        <button
          className="btn small primary"
          id="btn-save-viewpoint"
          onClick={saveView}
          title="Save where you stand and look"
        >
          Save view
        </button>
      </div>
      {wt.viewpoints.length === 0 ? (
        <p className="fine">
          Walk somewhere, look at what matters and save the view. Double-click a floor (or press G) to walk to it.
        </p>
      ) : (
        <ul className="viewpoints" id="viewpoint-list">
          {wt.viewpoints.map((v) => {
            const n = inTour.indexOf(v.id);
            return (
              <li key={v.id} data-viewpoint={v.id}>
                <label className="check" title="Add to the new tour (in the order picked)">
                  <input
                    type="checkbox"
                    checked={n >= 0}
                    onChange={(e) => setPicked((p) => (e.target.checked ? [...p, v.id] : p.filter((x) => x !== v.id)))}
                    aria-label={`Add ${v.name} to the tour`}
                  />
                  {n >= 0 ? <span className="order">{n + 1}</span> : null}
                </label>
                <input
                  className="vp-name"
                  defaultValue={v.name}
                  key={v.name}
                  maxLength={WALKTHROUGH_LIMITS.maxNameLength}
                  aria-label="Viewpoint name"
                  onBlur={(e) =>
                    e.target.value.trim() &&
                    e.target.value.trim() !== v.name &&
                    ed.run(renameViewpoint(v.id, e.target.value))
                  }
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                />
                <button
                  className="btn small"
                  onClick={() => say(vp()?.goToViewpoint(v) ?? null)}
                  title="Walk there and look"
                >
                  Go
                </button>
                <button
                  className="btn small"
                  onClick={() => ed.run(deleteViewpoint(v.id))}
                  aria-label={`Delete ${v.name}`}
                  title="Delete (its tour stops go too)"
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {wt.viewpoints.length > 0 && (
        <>
          <b>New tour</b>
          <div className="row">
            <input
              id="tour-name"
              placeholder={`Tour ${wt.tours.length + 1}`}
              value={tourName}
              maxLength={WALKTHROUGH_LIMITS.maxNameLength}
              onChange={(e) => setTourName(e.target.value)}
              aria-label="Tour name"
            />
            <label className="mini inline">
              <span>Wait s</span>
              <input
                id="tour-dwell"
                type="number"
                min={0}
                max={WALKTHROUGH_LIMITS.maxDwellS}
                step={1}
                value={dwell}
                onChange={(e) =>
                  setDwell(Math.max(0, Math.min(WALKTHROUGH_LIMITS.maxDwellS, Number(e.target.value) || 0)))
                }
              />
            </label>
          </div>
          <button
            className="btn small"
            id="btn-save-tour"
            disabled={!inTour.length}
            onClick={() => {
              const r = ed.run(
                saveTour({
                  id: newId(),
                  name: tourName.trim() || `Tour ${wt.tours.length + 1}`,
                  stops: inTour.map((id) => ({ viewpointId: id, dwellS: dwell })),
                }),
              );
              if (r.ok) {
                setPicked([]);
                setTourName('');
              }
            }}
          >
            Save tour of {inTour.length} stop{inTour.length === 1 ? '' : 's'}
          </button>
        </>
      )}
      {wt.tours.length > 0 && (
        <>
          <b>Tours</b>
          <ul className="viewpoints" id="tour-list">
            {wt.tours.map((t) => (
              <li key={t.id} data-tour={t.id}>
                <span className="vp-name">
                  {t.name}{' '}
                  <span className="fine">
                    · {t.stops.length} stop{t.stops.length === 1 ? '' : 's'}
                  </span>
                </span>
                <button
                  className="btn small primary"
                  onClick={() =>
                    play(
                      t.stops.map((st) => ({ viewpoint: byId.get(st.viewpointId)!, dwellS: st.dwellS })),
                      t.name,
                    )
                  }
                >
                  Play
                </button>
                <button className="btn small" onClick={() => ed.run(deleteTour(t.id))} aria-label={`Delete ${t.name}`}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="fine">
        Routes are planned through the walk&apos;s own collision world; doors on the way open. A stop that cannot be
        reached stops the tour before it starts. Moving or looking pauses a walk.
      </p>
      <div className="actions">
        <button className="btn small primary" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}

/** The automatic walk in progress: where it is going, pause or resume, stop, speed. */
function AutoWalkBar({
  info,
  speed,
  onSpeed,
  vp,
}: {
  info: AutoWalkInfo;
  speed: number;
  onSpeed: (v: number) => void;
  vp: () => Viewport3D | undefined;
}) {
  const ed = useEditor();
  const doing =
    info.status === 'paused'
      ? 'Paused'
      : info.phase === 'dwell'
        ? 'At'
        : info.phase === 'turn'
          ? 'Looking at'
          : 'Walking';
  return (
    <div className="autowalk-bar" id="autowalk-bar" role="status" aria-live="polite">
      <span id="autowalk-label">
        {doing} · {info.label}
        {info.stops > 1 ? ` (${info.stop} of ${info.stops})` : ''}
      </span>
      {info.status === 'paused' ? (
        <button
          className="btn small primary"
          id="autowalk-resume"
          onClick={() => {
            const m = vp()?.resumeTour();
            if (m) ed.toast(m);
            vp()?.canvas.focus();
          }}
        >
          Resume
        </button>
      ) : (
        <button className="btn small" id="autowalk-pause" onClick={() => vp()?.pauseTour()}>
          Pause
        </button>
      )}
      <button className="btn small" id="autowalk-stop" onClick={() => vp()?.stopTour()}>
        Stop
      </button>
      <label className="mini inline">
        <span>Speed</span>
        <select id="autowalk-speed" value={speed} onChange={(e) => onSpeed(Number(e.target.value))}>
          <option value={0.5}>Slow</option>
          <option value={0.75}>Steady</option>
          <option value={1}>Walking</option>
        </select>
      </label>
    </div>
  );
}

const NO_WEBGL =
  'WebGL is not available in this browser, so the 3D view cannot be shown. The 2D plan and all other features still work.';

/** The Floors menu's value: "all" also when "and below" names the top floor or there is one floor. */
function floorsValue(mode: LevelMode, active: string, levels: readonly { id: string }[]): string {
  if (mode === 'all' || levels.length < 2 || (mode === 'upToActive' && levels.at(-1)!.id === active)) return 'all';
  return `${mode}:${active}`;
}

/**
 * On a design of several floors: a switch for each floor above the lowest, to look into the ones below from above.
 * Switching a floor off takes the floors over it along (they would stand in the air and hide what is under them), and
 * switching one on brings the floors under it back. The design is not changed.
 */
function FloorSwitches({ onAbove }: { onAbove: () => void }) {
  const ed = useEditor();
  const { ui } = useUi();
  const s = useStore();
  const levels = s.doc.levels;
  if (levels.length < 2) return null;
  const mode = ui.settings.levels3d;
  const active = levels.findIndex((l) => l.id === s.activeLevelId);
  const shown = (i: number) => mode === 'all' || (mode === 'upToActive' ? i <= active : i === active);
  /** show the floors up to this one */
  const upTo = (i: number) => {
    if (i < levels.length - 1 && levels[i]!.id !== ed.store.activeLevelId) ed.store.setActiveLevel(levels[i]!.id);
    ed.setSettings({ levels3d: i < levels.length - 1 ? 'upToActive' : 'all' });
  };
  return (
    <div className="floor-buttons in-3d" id="floor-switches" role="group" aria-label="Floors shown in 3D">
      {levels
        .map((l, i) => {
          const on = shown(i);
          return i === 0 ? null : (
            <button key={l.id} className={`btn small${on ? ' on' : ''}`} aria-pressed={on} data-level={i + 1} title={on ? `Hide ${l.name}${i < levels.length - 1 ? ' and the floors over it' : ''}, to look into the floor below` : `Show ${l.name} again`} onClick={() => upTo(on ? i - 1 : i)}>
              {l.name}: {on ? 'shown' : 'hidden'}
            </button>
          );
        })
        .reverse()}
      <button className="btn small" id="btn-from-above" title="Look straight down at the floors that are shown" onClick={onAbove}>
        From above
      </button>
    </div>
  );
}

/** Interactive 3D view: select, move, rotate and place items; section box; levels; walk; structure. */
export function View3D({ canvasRef }: { canvasRef: React.RefObject<HTMLCanvasElement | null> }) {
  const ed = useEditor();
  const { ui } = useUi();
  const s = useStore();
  const v3 = useView3D();
  const wrap = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(() => (webglAvailable() ? null : NO_WEBGL));
  const [nav, setNav] = useState<NavMode>('orbit');
  const [section, setSection] = useState<SectionState>({ enabled: false, topM: 100, maxXM: null, maxZM: null });
  const [summary, setSummary] = useState<StructureSummary | null>(null);
  const [heightM, setHeightM] = useState(10);
  const [locked, setLocked] = useState(false);
  const [showWalkSettings, setShowWalkSettings] = useState(false);
  const [showTours, setShowTours] = useState(false);
  const [showView, setShowView] = useState(false);
  const [showLight, setShowLight] = useState(false);
  const [texStatus, setTexStatus] = useState({ requested: 0, loaded: 0, failed: 0 });
  const [auto, setAuto] = useState<AutoWalkInfo | null>(null);
  const [tourSpeed, setTourSpeed] = useState(1);
  const vpOf = () => v3.current?.vp;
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
    vp.onContextLost = () => {
      noteProblem('3D view: graphics context lost');
      const r = ed.ui.settings.render;
      // the same load would lose it again: draw simpler from now on
      if (r.quality !== 'low') ed.setSettings({ render: { ...r, quality: 'low' } });
      ed.setUi({
        notice: {
          title: 'The 3D view was reset',
          body: 'The graphics card ran out of memory or restarted, which leaves the 3D view white for a moment. Your design is safe. Quality is now Low; you can raise it again in the 3D view settings.',
          tone: 'warn',
        },
      });
    };
    vp.onAutoWalk = (i) => setAuto(i.active ? { ...i } : null);
    vp.onWalkMessage = (m) => m && ed.toast(m);
    // the active level follows the walker up and down the stairs
    vp.onWalkLevel = (lid) => {
      if (ed.store.activeLevelId === lid) return;
      ed.store.setActiveLevel(lid);
      ed.toast(`Level: ${ed.store.doc.levels.find((l) => l.id === lid)?.name ?? ''}`);
    };
    vp.setViewSettings(ed.ui.settings.view3d);
    vp.onTextureStatus = setTexStatus;
    vp.setRenderSettings(ed.ui.settings.render);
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
      setSummary(
        vp.setStructure({
          doc: ed.store.doc,
          support: supportCheck(ed.store.doc, ed.index),
          elevationsMm: ed.derived.elevationsMm,
        }),
      );
    };
    structure();
    // roof drainage arrows whenever there is a roofing design (directive §10)
    let drainDoc: unknown = null;
    const drainage = () => {
      const d = ed.store.doc;
      const key = d.roofing ? d : null;
      if (key === drainDoc) return;
      drainDoc = key;
      vp.setDrainage(d.roofing ? drainageArrows(d) : null);
    };
    drainage();
    const gizmo = () => vp.setGizmo(ed.store.inTransaction ? null : ia.selectionCenter());
    gizmo();
    // follow every change, drag previews included (2D drags show live in 3D in split view)
    const off = ed.store.onChange((e) => {
      const committed = e.source !== 'preview';
      vp.sync(e.doc, e.source === 'load' ? undefined : e.dirty, flags(), committed);
      if (committed) {
        structure();
        drainage();
        setHeightM(total());
        // a white frame after an edit: say so in the problem list and draw it afresh
        window.setTimeout(() => {
          if (v3.current?.vp !== vp || !vp.frameIsWhite()) return;
          noteProblem('3D view: a white frame after an edit');
          vp.sync(ed.store.doc, undefined, flags());
        }, 400);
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
  useEffect(() => v3.current?.vp.setViewSettings(ui.settings.view3d), [ui.settings.view3d, v3, error]);
  // panels open below the toolbar, however many rows it wraps to in a narrow pane
  useEffect(() => {
    const w = wrap.current;
    const tb = w?.querySelector<HTMLElement>('.view3d-toolbar');
    if (!w || !tb || typeof ResizeObserver === 'undefined') return;
    const set = () => w.style.setProperty('--tb-bottom', `${tb.offsetTop + tb.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(tb);
    return () => ro.disconnect();
  }, [error]);
  useEffect(() => v3.current?.vp.setLayers(ui.overlay), [ui.overlay, v3, error]);
  useEffect(() => v3.current?.vp.setRenderSettings(ui.settings.render), [ui.settings.render, v3, error]);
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
    if (nav !== 'walk') setShowTours(false);
  }, [nav]);
  useEffect(() => v3.current?.vp.setTourSpeed(tourSpeed), [tourSpeed, v3]);
  useEffect(
    () => v3.current?.vp.setLevels(ui.settings.levels3d, ed.store.activeLevelId),
    [ui.settings.levels3d, ed, v3],
  );
  useEffect(() => v3.current?.vp.hideStructureParts(ui.settings.structureHidden), [ui.settings.structureHidden, v3]);
  useEffect(() => {
    const c = v3.current;
    if (!c) return;
    if (ui.settings.structure3d)
      setSummary(
        c.vp.setStructure({
          doc: ed.store.doc,
          support: supportCheck(ed.store.doc, ed.index),
          elevationsMm: ed.derived.elevationsMm,
        }),
      );
    else {
      c.vp.setStructure(null);
      setSummary(null);
    }
  }, [ui.settings.structure3d, ed, v3]);
  useEffect(() => v3.current?.vp.setSection(section), [section, v3]);
  useEffect(() => {
    const c = v3.current;
    if (!c) return;
    c.vp.setNav(
      nav,
      ed.derived.elevationsMm[ed.store.doc.levels.findIndex((l) => l.id === ed.store.activeLevelId)] ?? 0,
    );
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

  const style = styleOf(ui.settings.render);
  const pickStyle = (id: ViewStyleId) => {
    const { render, view3d, structure3d } = ui.settings;
    ed.setSettings(withViewStyle({ render, view3d, structure3d }, id));
    if (id === 'section') setSection((x) => ({ ...x, enabled: true, topM: Math.min(x.topM, Math.max(1.2, heightM - 1.4)) }));
    else if (style === 'section') setSection((x) => ({ ...x, enabled: false }));
    if (id === 'dollhouse') v3.current?.vp.viewDollhouse();
  };
  const [full, setFull] = useState(false);
  useEffect(() => {
    const f = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const u = s.doc.units;
  const placing = ui.tool.kind === 'place';
  const hint =
    nav === 'walk'
      ? locked
        ? 'Mouse look: move the mouse to look, W A S D to walk, click or E to open and close the door ahead, G to walk to the point in the middle. Esc releases the mouse.'
        : 'Walk: W A S D or arrows to move, drag to look (or Mouse look), Shift faster, E or click to open and close doors, double-click a floor (or G) to walk there. Walls, closed doors, windows and furniture stop you; stairs take you up. Esc leaves.'
      : nav === 'fly'
        ? 'Fly: W A S D or arrows to move where you look (look down to descend), drag to look, E or Space up, Q or C down, wheel sets the speed, Shift faster. No collisions. Esc leaves.'
        : ui.settings.view3d.lockEdits && !placing
          ? 'Locked: click to select, drag to orbit, right-drag to pan, wheel to zoom. Nothing can be moved here until you unlock.'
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
        <canvas
          ref={canvasRef}
          aria-label="3D view of the design. Click to select, drag to move, drag empty space to orbit."
          id="view3d-canvas"
          tabIndex={0}
        />
      )}
      {!error && (
        <div className="view3d-toolbar" role="toolbar" aria-label="3D view tools">
          {nav === 'orbit' && (
            <Popover id="btn-style" label="Presentation style" text={VIEW_STYLE_INFO[style].label} title={VIEW_STYLE_INFO[style].hint} caret>
              {(close) =>
                VIEW_STYLES.map((id) => (
                  <button
                    key={id}
                    role="menuitemradio"
                    aria-checked={style === id}
                    id={`style-${id}`}
                    title={VIEW_STYLE_INFO[id].hint}
                    onClick={() => {
                      close();
                      pickStyle(id);
                    }}
                  >
                    <Icon name={style === id ? 'check' : ''} />
                    <span>
                      {VIEW_STYLE_INFO[id].label}
                      <small>{VIEW_STYLE_INFO[id].hint}</small>
                    </span>
                  </button>
                ))
              }
            </Popover>
          )}
          {/* overhead views (orbit and fly); the walk toolbar stays on one row beside the mini-map */}
          {nav !== 'walk' &&
            (['roofs', 'ceilings'] as const).map((c) => {
            const off = ui.settings.view3d.hidden.includes(c);
            return (
              <button
                key={c}
                className="btn"
                id={c === 'roofs' ? 'btn-roof-off' : 'btn-ceiling-off'}
                aria-pressed={off}
                onClick={() => {
                  const h = ui.settings.view3d.hidden;
                  ed.setSettings({ view3d: { ...ui.settings.view3d, hidden: off ? h.filter((x) => x !== c) : [...h, c] } });
                }}
                title={c === 'roofs' ? 'Hide every roof (container roofs and framed roofs) to look in from above' : 'Hide the ceilings too (with the roof off: a dollhouse view)'}
              >
                {c === 'roofs' ? 'Roof off' : 'Ceilings off'}
              </button>
            );
          })
          }
          {nav === 'orbit' && (
            <button
              className="btn"
              id="btn-lighting"
              aria-pressed={showLight}
              aria-expanded={showLight}
              onClick={() => {
                setShowLight((x) => !x);
                setShowView(false);
                setShowWalkSettings(false);
                setShowTours(false);
              }}
              title="Quality, time of day, sun, sky and exposure"
            >
              Lighting
              <Icon name="down" />
            </button>
          )}
          <button
            className="btn"
            aria-pressed={nav === 'walk'}
            id="btn-walk"
            onClick={() => setNav((x) => (x === 'walk' ? 'orbit' : 'walk'))}
            title="Walk through the house at eye height: walls, doors and furniture stop you, stairs take you up"
          >
            Walk
          </button>
          {nav === 'walk' && (
            <>
              <button
                className="btn"
                id="btn-walk-outside"
                onClick={() => v3.current?.vp.returnOutside()}
                title="Go back outside to the entrance"
              >
                Outside
              </button>
              <button
                className="btn"
                id="btn-tours"
                aria-pressed={showTours}
                aria-expanded={showTours}
                onClick={() => {
                  setShowTours((x) => !x);
                  setShowWalkSettings(false);
                  setShowView(false);
                }}
                title="Saved viewpoints and guided tours"
              >
                Tours
              </button>
            </>
          )}
          {nav !== 'orbit' && (
            <>
              <button
                className="btn"
                id="btn-mouse-look"
                aria-pressed={locked}
                onClick={() => (locked ? v3.current?.vp.unlockPointer() : v3.current?.vp.lockPointer())}
                title="Capture the mouse to look around; Esc releases it"
              >
                Mouse look
              </button>
              <button
                className="btn"
                id="btn-walk-settings"
                aria-pressed={showWalkSettings}
                aria-expanded={showWalkSettings}
                onClick={() => {
                  setShowWalkSettings((x) => !x);
                  setShowTours(false);
                  setShowView(false);
                }}
                title="Eye height, speed, field of view, look and motion"
              >
                Settings
              </button>
            </>
          )}
          <Popover id="btn-more" label="More 3D tools" icon="dots" role="dialog" align="right" className="btn icon">
            {(close) => (
              <div className="tool-grid" onClick={(e) => (e.target as HTMLElement).closest('button') && close()}>
          <label className="mini" title="Hide the floors above to see and edit a lower floor: its roof and ceilings come off too">
            <span>Floors</span>
            <select
              id="levels3d"
              value={floorsValue(ui.settings.levels3d, s.activeLevelId, s.doc.levels)}
              onChange={(e) => {
                const [mode, lid] = e.target.value.split(':') as [LevelMode, string | undefined];
                if (lid && lid !== ed.store.activeLevelId) ed.store.setActiveLevel(lid);
                ed.setSettings({ levels3d: mode });
              }}
            >
              <option value="all">All floors</option>
              {s.doc.levels.map((l, i) => (
                <Fragment key={l.id}>
                  {i < s.doc.levels.length - 1 && <option value={`upToActive:${l.id}`}>{l.name} and below</option>}
                  {s.doc.levels.length > 1 && <option value={`activeOnly:${l.id}`}>{l.name} only</option>}
                </Fragment>
              ))}
            </select>
          </label>
          <button
            className="btn"
            id="btn-view"
            aria-pressed={showView}
            aria-expanded={showView}
            onClick={() => {
              setShowView((x) => !x);
              setShowLight(false);
              setShowWalkSettings(false);
              setShowTours(false);
            }}
            title="What to show: no roof, dollhouse, walls, furniture, see-through walls, orthographic, exploded levels"
          >
            View
          </button>
          <button
            className="btn"
            aria-pressed={section.enabled}
            id="btn-section"
            onClick={() =>
              setSection((x) => ({ ...x, enabled: !x.enabled, topM: x.enabled ? x.topM : Math.min(x.topM, heightM) }))
            }
            title="Section box: cut the model to look inside"
          >
            Section
          </button>
          <button
            className="btn"
            aria-pressed={ui.settings.structure3d}
            id="btn-structure"
            onClick={() => ed.setSettings({ structure3d: !ui.settings.structure3d })}
            title="Structure view on or off: castings, load paths, supports, wall removals (preliminary screen). Choose the parts in its box."
          >
            Structure
          </button>
          {/* navigation never edits while walking or flying: Lock is for orbit */}
          {nav === 'orbit' && (
            <>
          <button
            className="btn"
            id="btn-lock3d"
            aria-pressed={ui.settings.view3d.lockEdits}
            onClick={() => {
              const on = !ui.settings.view3d.lockEdits;
              ed.setSettings({ view3d: { ...ui.settings.view3d, lockEdits: on } });
              ed.toast(on ? '3D editing locked: drag to look around, nothing moves' : '3D editing unlocked');
            }}
            title="Lock 3D editing: drags only navigate, nothing can be moved, rotated, placed or deleted here; clicks still select"
          >
            {ui.settings.view3d.lockEdits ? 'Locked' : 'Lock'}
          </button>
            </>
          )}
          <button
            className="btn"
            aria-pressed={nav === 'fly'}
            id="btn-fly"
            onClick={() => setNav((x) => (x === 'fly' ? 'orbit' : 'fly'))}
            title="Fly freely through the model (no collisions)"
          >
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
                <button className="btn" id="btn-full" aria-pressed={full} onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void wrap.current?.requestFullscreen().catch(() => ed.toast('The browser did not allow full screen')))} title="The 3D view on the whole screen; Esc leaves">
                  Full screen
                </button>
                <button className="btn" id="btn-camera-reset" onClick={() => v3.current?.vp.viewPreset('iso')} title="Back to the first view of the whole home">
                  Reset camera
                </button>
              </div>
            )}
          </Popover>
        </div>
      )}
      {!error && section.enabled && (
        <div className="view3d-toolbar section-bar" role="group" aria-label="Section cuts">
          {section.enabled && (
            <>
              <label className="mini">
                <span>Cut height {formatLength(Math.min(section.topM, heightM) * 1000, u)}</span>
                <input
                  id="section-top"
                  type="range"
                  min={0.2}
                  max={heightM}
                  step={0.05}
                  value={Math.min(section.topM, heightM)}
                  onChange={(e) => setSection((x) => ({ ...x, topM: Number(e.target.value) }))}
                />
              </label>
              {b && (
                <>
                  <label className="mini">
                    <span>Cut x</span>
                    <input
                      id="section-x"
                      type="range"
                      min={b.min.x}
                      max={b.max.x + 0.01}
                      step={0.05}
                      value={section.maxXM ?? b.max.x + 0.01}
                      onChange={(e) =>
                        setSection((x) => ({
                          ...x,
                          maxXM: Number(e.target.value) >= b.max.x ? null : Number(e.target.value),
                        }))
                      }
                    />
                  </label>
                  <label className="mini">
                    <span>Cut y</span>
                    <input
                      id="section-z"
                      type="range"
                      min={b.min.z}
                      max={b.max.z + 0.01}
                      step={0.05}
                      value={section.maxZM ?? b.max.z + 0.01}
                      onChange={(e) =>
                        setSection((x) => ({
                          ...x,
                          maxZM: Number(e.target.value) >= b.max.z ? null : Number(e.target.value),
                        }))
                      }
                    />
                  </label>
                </>
              )}
            </>
          )}
        </div>
      )}
      {summary && (
        <StructureLegend
          summary={summary}
          raised={joystick}
          hidden={ui.settings.structureHidden}
          onHide={(structureHidden) => ed.setSettings({ structureHidden })}
          onOff={() => ed.setSettings({ structure3d: false })}
        />
      )}
      {showLight && nav === 'orbit' && (
        <LightingPanel
          value={ui.settings.render}
          facingDeg={typeof ed.store.doc.conditions?.facingDeg?.value === 'number' ? ed.store.doc.conditions.facingDeg.value : null}
          effective={v3.current?.vp.quality ?? 'medium'}
          gpu={v3.current?.vp.gpu.renderer ?? ''}
          textures={texStatus}
          onChange={(r) => ed.setSettings({ render: r })}
          onClose={() => setShowLight(false)}
        />
      )}
      {showView && (
        <ViewPanel
          value={ui.settings.view3d}
          onChange={(v) => ed.setSettings({ view3d: v })}
          onClose={() => setShowView(false)}
          camera={{
            preset: (p) => v3.current?.vp.viewPreset(p),
            fitSelection: () => v3.current?.vp.fitSelection([...ed.store.selection]),
            doors: (which, open) => {
              const vp = v3.current?.vp;
              if (!vp) return;
              const n = vp.setDoorsOpen(which === 'cargo' ? vp.cargoDoorIds() : vp.hostedDoorIds(), open);
              const what = which === 'cargo' ? 'cargo doors' : 'doors';
              ed.toast(n ? `${open ? 'Opened' : 'Shut'} ${n} ${which === 'cargo' ? `container${n === 1 ? "'s" : "s'"} ${what}` : n === 1 ? 'door' : what} (view only)` : `No ${what} to ${open ? 'open' : 'shut'}`);
            },
            screenshot: (scale) => {
              const vp = v3.current?.vp;
              if (!vp) return;
              vp.captureImage(scale)
                .then(({ blob, width, height }) => {
                  const name = `${(ed.store.doc.name || 'design').replace(/[^\w.-]+/g, '-').slice(0, 60)}-3d-${width}x${height}.png`;
                  download(name, blob);
                  ed.toast(`Saved ${name}`);
                })
                .catch((e: Error) => ed.toast(e.message));
            },
          }}
        />
      )}
      {nav === 'walk' && ui.settings.view3d.minimap && !error && <Minimap vp={vpOf} onMessage={(m) => ed.toast(m)} />}
      {showWalkSettings && nav !== 'orbit' && (
        <WalkSettingsPanel
          value={ws}
          units={u}
          onChange={(w) => ed.setSettings({ walk: w })}
          onClose={() => setShowWalkSettings(false)}
        />
      )}
      {showTours && nav === 'walk' && (
        <ToursPanel
          vp={vpOf}
          onClose={() => {
            setShowTours(false);
            v3.current?.vp.canvas.focus();
          }}
        />
      )}
      {auto && nav === 'walk' && <AutoWalkBar info={auto} speed={tourSpeed} onSpeed={setTourSpeed} vp={vpOf} />}
      {locked && <div className="walk-crosshair" id="walk-crosshair" aria-hidden="true" />}
      {joystick && !error && <Joystick onMove={(f, st) => v3.current?.vp.setStick(f, st)} />}
      {nav === 'orbit' && !error && <FloorSwitches onAbove={() => v3.current?.vp.viewPreset('top')} />}
      <div className="canvas-hint view3d-hint">{hint}</div>
      {!error && (
        <div className="canvas-tools">
          <button
            className="btn icon"
            aria-label="Frame the whole design"
            onClick={() => v3.current?.vp.fit()}
            id="btn-fit-3d"
          >
            <Icon name="fit" />
          </button>
        </div>
      )}
    </div>
  );
}
