/**
 * 3D viewing modes (directive §7): a View panel (presets such as no roof and dollhouse, element
 * categories, wall transparency, perspective or orthographic, exploded levels) and the walk
 * mini-map drawn from the walker's own collision world. View state only: nothing here changes
 * the design or its quantities.
 */
import { useEffect, useRef, useState } from 'react';
import { CAMERA_PRESETS, CAMERA_PRESET_KEYS, CAMERA_PRESET_LABELS, DEFAULT_RENDER, LIGHT_PRESETS, RENDER_LIMITS, isSunDate, northFromFacing, solarDay, sunOf, sunPlaceOf, withLightPreset, type LightPresetId, type CameraPreset, VIEW_CATEGORIES, VIEW_PRESETS, WALL_OPACITY_MIN, minimapProject, minimapUnproject, presetOf, type MinimapKind, type RenderSettings, type View3DSettings, type ViewPreset } from '@contain3r/render3d';
import type { Viewport3D } from '../view3d/Viewport3D';

const PRESET_TEXT: Record<ViewPreset, string> = { full: 'Everything', roofOff: 'No roof', dollhouse: 'Dollhouse (no roof or ceilings)' };

export function ViewPanel({ value, onChange, onClose, camera }: { value: View3DSettings; onChange: (v: View3DSettings) => void; onClose: () => void; camera?: CameraControls }) {
  const set = (p: Partial<View3DSettings>) => onChange({ ...value, ...p });
  const preset = presetOf(value.hidden);
  return (
    <div className="walk-settings view-panel" id="view-panel" role="dialog" aria-label="View options">
      {camera && (
        <>
          <b>Camera</b>
          <div className="row" role="group" aria-label="Camera views" style={{ flexWrap: 'wrap' }}>
            {CAMERA_PRESETS.map((k) => (
              <button key={k} className="btn small" id={`camera-${k}`} title={`${CAMERA_PRESET_LABELS[k]} view of the whole design (key ${CAMERA_PRESET_KEYS[k]})`} aria-keyshortcuts={CAMERA_PRESET_KEYS[k]} onClick={() => camera.preset(k)}>
                {CAMERA_PRESET_LABELS[k].replace(/ \(.*\)$/, '')}
              </button>
            ))}
            <button className="btn small" id="camera-fit-selection" title="Frame the selected items (all when nothing is selected; Shift+F)" aria-keyshortcuts="Shift+F" onClick={camera.fitSelection}>
              Fit selection
            </button>
          </div>
          {camera.doors && (
            <div className="row" role="group" aria-label="Doors (view only)" style={{ flexWrap: 'wrap' }}>
              <button className="btn small" id="doors-cargo-open" title="Swing every container's cargo doors open against its sides (view only: the design does not change)" onClick={() => camera.doors!('cargo', true)}>
                Open cargo doors
              </button>
              <button className="btn small" id="doors-cargo-shut" title="Shut every container's cargo doors" onClick={() => camera.doors!('cargo', false)}>
                Shut cargo doors
              </button>
              <button className="btn small" id="doors-all-open" title="Open every door in the design (view only)" onClick={() => camera.doors!('rooms', true)}>
                Open doors
              </button>
              <button className="btn small" id="doors-all-shut" title="Shut every door in the design" onClick={() => camera.doors!('rooms', false)}>
                Shut doors
              </button>
            </div>
          )}
          <div className="row">
            <select id="camera-shot-scale" aria-label="Image size" defaultValue="2">
              <option value="1">Screen size</option>
              <option value="2">2× (sharp)</option>
              <option value="4">4× (print)</option>
            </select>
            <button className="btn small" id="camera-shot" title="Save the current view as a PNG image, without editing handles" onClick={() => camera.screenshot(Number((document.getElementById('camera-shot-scale') as HTMLSelectElement).value))}>
              Save image
            </button>
          </div>
        </>
      )}
      <b>Show</b>
      <div className="row" role="group" aria-label="View presets">
        {(Object.keys(VIEW_PRESETS) as ViewPreset[]).map((k) => (
          <button key={k} className="btn small" id={`view-preset-${k}`} aria-pressed={preset === k} onClick={() => set({ hidden: [...VIEW_PRESETS[k]] })}>
            {PRESET_TEXT[k]}
          </button>
        ))}
      </div>
      <fieldset className="view-cats">
        <legend className="fine">Elements</legend>
        {VIEW_CATEGORIES.map((c) => (
          <label key={c.id} className="row">
            <input
              type="checkbox"
              id={`view-cat-${c.id}`}
              checked={!value.hidden.includes(c.id)}
              onChange={(e) => set({ hidden: e.target.checked ? value.hidden.filter((h) => h !== c.id) : [...value.hidden, c.id] })}
            />{' '}
            {c.label}
          </label>
        ))}
      </fieldset>
      <label className="mini">
        <span>Walls see-through: {Math.round((1 - value.wallOpacity) * 100)}%</span>
        <input id="view-wall-opacity" type="range" min={0} max={1 - WALL_OPACITY_MIN} step={0.05} value={1 - value.wallOpacity} onChange={(e) => set({ wallOpacity: 1 - Number(e.target.value) })} />
      </label>
      {value.wallOpacity < 0.5 && <span className="fine">Clicks pass through the walls to what is behind them.</span>}
      <label className="mini">
        <span>Projection</span>
        <select id="view-projection" value={value.projection} onChange={(e) => set({ projection: e.target.value as View3DSettings['projection'] })}>
          <option value="perspective">Perspective</option>
          <option value="orthographic">Orthographic (no perspective; plan and elevation views)</option>
        </select>
      </label>
      <label className="row">
        <input type="checkbox" id="view-explode" checked={value.explode} onChange={(e) => set({ explode: e.target.checked })} /> Exploded: pull the levels apart
      </label>
      {value.explode && <span className="fine">Editing in 3D pauses while the levels are apart; clicking still selects.</span>}
      <label className="row">
        <input type="checkbox" id="view-minimap" checked={value.minimap} onChange={(e) => set({ minimap: e.target.checked })} /> Mini-map while walking
      </label>
      <p className="fine">Walking still collides with hidden walls, roofs and furniture: hiding changes the view, not the house.</p>
      <div className="row">
        <button className="btn small" onClick={() => onChange({ hidden: [], wallOpacity: 1, projection: 'perspective', explode: false, minimap: value.minimap, lockEdits: value.lockEdits })}>
          Reset view
        </button>
        <button className="btn small" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

const FILL: Record<MinimapKind, string> = {
  floor: 'rgba(148, 163, 184, 0.35)',
  wall: '#e2e8f0',
  door: '#f59e0b',
  window: '#38bdf8',
  furniture: 'rgba(167, 139, 250, 0.85)',
  stair: 'rgba(52, 211, 153, 0.8)',
};
export const MINIMAP_SPAN_MM = 16000;
const SIZE = 180;

/** Plan around the walker, north up, redrawn with the view (at most ten times a second). Click to walk there. */
export function Minimap({ vp, onMessage }: { vp: () => Viewport3D | undefined; onMessage: (m: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const v = vp();
    const c = ref.current;
    if (!v || !c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = SIZE * dpr;
    c.height = SIZE * dpr;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    let last = 0;
    let timer = 0;
    const draw = () => {
      timer = 0;
      last = performance.now();
      const m = v.minimap(MINIMAP_SPAN_MM);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = 'rgba(11, 18, 32, 0.82)';
      ctx.fillRect(0, 0, SIZE, SIZE);
      if (!m) return;
      const at = { x: m.x, z: m.z };
      for (const sh of m.shapes) {
        ctx.beginPath();
        sh.pts.forEach(([x, z], i) => {
          const [u, w] = minimapProject(x, z, at, SIZE, MINIMAP_SPAN_MM);
          if (i) ctx.lineTo(u, w);
          else ctx.moveTo(u, w);
        });
        ctx.closePath();
        ctx.fillStyle = FILL[sh.kind];
        ctx.fill();
      }
      if (m.route.length > 1) {
        ctx.beginPath();
        m.route.forEach((q, i) => {
          const [u, w] = minimapProject(q.x, q.z, at, SIZE, MINIMAP_SPAN_MM);
          if (i) ctx.lineTo(u, w);
          else ctx.moveTo(u, w);
        });
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      // the walker: a triangle pointing where the camera looks (yaw 0 = plan −z = up)
      ctx.save();
      ctx.translate(SIZE / 2, SIZE / 2);
      ctx.rotate(-m.yaw);
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(6, 6);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fillStyle = '#f43f5e';
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px sans-serif';
      ctx.fillText('N', SIZE / 2 - 3, 11);
      ctx.fillText(`${MINIMAP_SPAN_MM / 1000} m`, 6, SIZE - 6);
    };
    const prev = v.onRender;
    v.onRender = () => {
      prev();
      if (timer) return;
      const wait = Math.max(0, 100 - (performance.now() - last));
      timer = window.setTimeout(draw, wait);
    };
    draw();
    return () => {
      clearTimeout(timer);
      v.onRender = prev;
    };
  }, [vp]);
  return (
    <canvas
      ref={ref}
      className="minimap"
      id="walk-minimap"
      style={{ width: SIZE, height: SIZE }}
      aria-label="Mini-map of the floor around you, north up. Click a spot to walk there."
      onClick={(e) => {
        const v = vp();
        const m = v?.minimap(MINIMAP_SPAN_MM);
        if (!v || !m) return;
        const r = e.currentTarget.getBoundingClientRect();
        const p = minimapUnproject(((e.clientX - r.left) / r.width) * SIZE, ((e.clientY - r.top) / r.height) * SIZE, { x: m.x, z: m.z }, SIZE, MINIMAP_SPAN_MM);
        const msg = v.walkToPlan(p.x, p.z);
        if (msg) onMessage(msg);
      }}
    />
  );
}

/** Camera actions the View panel offers (the 3D pane supplies them). */
export interface CameraControls {
  preset: (p: CameraPreset) => void;
  fitSelection: () => void;
  screenshot: (scale: number) => void;
  /** open or shut the cargo doors of every container, or every hosted door (view only) */
  doors?: (which: 'cargo' | 'rooms', open: boolean) => void;
}

const hhmm = (t: number) => `${Math.floor(t)}:${String(Math.round((t % 1) * 60)).padStart(2, '0')}`;

/** changing one of these by hand leaves the light preset */
export const LIGHT_KEYS: ReadonlySet<string> = new Set(['timeOfDay', 'sun', 'sunAzimuthDeg', 'sunElevationDeg', 'sunKelvin', 'sunIntensity', 'ambient', 'envIntensity', 'exposure', 'environment', 'sunLatitudeDeg', 'sunLongitudeDeg', 'sunUtcOffsetH', 'sunDate', 'sunClock']);
/** The named lights of the Lighting menu. */
function LightPresets({ value, onChange }: { value: RenderSettings; onChange: (v: RenderSettings) => void }) {
  return (
    <div className="chips" role="group" aria-label="Light presets">
      {(Object.keys(LIGHT_PRESETS) as LightPresetId[]).map((id) => (
        <button key={id} className="btn small" id={`light-${id}`} aria-pressed={value.preset === id} onClick={() => onChange(withLightPreset(value, id))}>
          {LIGHT_PRESETS[id].label}
        </button>
      ))}
      <button className="btn small" id="light-custom" aria-pressed={value.preset === 'custom'} title="The values below, set by hand" onClick={() => onChange({ ...value, preset: 'custom' })}>
        Custom
      </button>
    </div>
  );
}

/** A number typed in; what is not a number yet, or out of range, is not taken over. */
function Typed({ id, label, value, min, max, step, onChange }: { id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText((t) => (t.trim() !== '' && Number(t) === value ? t : String(value))), [value]);
  const bad = text.trim() === '' || !(Number(text) >= min && Number(text) <= max);
  return (
    <label className="mini">
      <span>{label}</span>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        value={text}
        aria-invalid={bad}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          if (t.trim() !== '' && Number(t) >= min && Number(t) <= max) onChange(Number(t));
        }}
        onBlur={() => bad && setText(String(value))}
      />
    </label>
  );
}
const WINDS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
/** Place and date of the sun, and where it stands then. */
function PlaceSun({ value, set }: { value: RenderSettings; set: (p: Partial<RenderSettings>) => void }) {
  const L = RENDER_LIMITS;
  const at = sunOf(value);
  const day = solarDay(sunPlaceOf(value));
  const clock = (h: number) => {
    const m = ((Math.round(h * 60) % 1440) + 1440) % 1440;
    return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  };
  return (
    <>
      <Typed id="render-lat" label="Latitude, ° (south: minus)" value={value.sunLatitudeDeg} min={L.sunLatitudeDeg[0]} max={L.sunLatitudeDeg[1]} step={0.1} onChange={(v) => set({ sunLatitudeDeg: v })} />
      <Typed id="render-lon" label="Longitude, ° (west: minus)" value={value.sunLongitudeDeg} min={L.sunLongitudeDeg[0]} max={L.sunLongitudeDeg[1]} step={0.1} onChange={(v) => set({ sunLongitudeDeg: v })} />
      <Typed id="render-utc" label="Clock, hours from UTC (Eastern −5, in summer −4)" value={value.sunUtcOffsetH} min={L.sunUtcOffsetH[0]} max={L.sunUtcOffsetH[1]} step={0.25} onChange={(v) => set({ sunUtcOffsetH: v })} />
      <label className="mini">
        <span>Date</span>
        <input id="render-date" type="date" min="1901-01-01" max="2099-12-31" value={value.sunDate} onChange={(e) => isSunDate(e.target.value) && set({ sunDate: e.target.value })} />
      </label>
      <p className="fine" id="render-sun-now">
        {at.elevationDeg > 0 ? `Sun ${Math.round(at.elevationDeg)}° high in the ${WINDS[Math.round(at.azimuthDeg / 45) % 8]} (${Math.round(at.azimuthDeg) % 360}° from true north).` : 'The sun is below the horizon.'}{' '}
        {day.rise !== null && day.set !== null ? `Rises ${clock(day.rise)}, sets ${clock(day.set)}.` : day.always === 'up' ? 'It does not set on this day.' : 'It does not rise on this day.'}
      </p>
    </>
  );
}

/** Quality, sun, environment and exposure. Kept in the browser; rendering only. */
export function LightingPanel({ value, facingDeg, effective, gpu, textures, onChange, onClose }: { value: RenderSettings; /** where the top of the plan faces, as entered under Building site */ facingDeg: number | null; effective: string; gpu: string; textures: { requested: number; loaded: number; failed: number }; onChange: (v: RenderSettings) => void; onClose: () => void }) {
  const set = (p: Partial<RenderSettings>) => onChange({ ...value, ...p, ...(Object.keys(p).some((k) => LIGHT_KEYS.has(k)) ? { preset: 'custom' as const } : {}) });
  const L = RENDER_LIMITS;
  const range = (id: string, label: string, k: keyof typeof RENDER_LIMITS, step: number, fmt: (v: number) => string) => (
    <label className="mini">
      <span>
        {label} {fmt(value[k])}
      </span>
      <input id={id} type="range" min={L[k][0]} max={L[k][1]} step={step} value={value[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} />
    </label>
  );
  return (
    <div className="walk-settings view-panel" id="lighting-panel" role="dialog" aria-label="Lighting and quality">
      <b>Lighting</b>
      <LightPresets value={value} onChange={onChange} />
      <label className="mini">
        <span>Quality</span>
        <select id="render-quality" value={value.quality} onChange={(e) => set({ quality: e.target.value as RenderSettings['quality'] })}>
          <option value="auto">Auto ({effective})</option>
          <option value="low">Low: no textures, hard shadows</option>
          <option value="medium">Medium</option>
          <option value="high">High: soft shadows</option>
          <option value="ultra">Ultra: largest shadow maps</option>
        </select>
      </label>
      <label className="mini">
        <span>Sun position</span>
        <select id="render-sun-from" value={value.sun} onChange={(e) => set({ sun: e.target.value as RenderSettings['sun'], ...(e.target.value === 'place' ? { sunKelvin: 0, environment: 'auto' as const } : {}) })}>
          <option value="manual">Direction and height set by hand</option>
          <option value="time">From the time of day</option>
          <option value="place">From place, date and time</option>
        </select>
      </label>
      {value.sun === 'place' && <PlaceSun value={value} set={set} />}
      {value.sun === 'place'
        ? range('render-clock', 'Time on the clock', 'sunClock', 0.25, hhmm)
        : value.sun === 'time'
        ? range('render-time', 'Time of day', 'timeOfDay', 0.25, hhmm)
        : [range('render-azimuth', 'Sun direction', 'sunAzimuthDeg', 1, (v) => `${Math.round(v)}°`), range('render-elevation', 'Sun height', 'sunElevationDeg', 1, (v) => `${Math.round(v)}°`)]}
      {range('render-kelvin', 'Sun colour', 'sunKelvin', 100, (v) => (v < 1000 ? 'from its height' : `${Math.round(v)} K`))}
      {range('render-north', 'North', 'northDeg', 5, (v) => `${Math.round(v)}°`)}
      {facingDeg !== null && value.northDeg !== northFromFacing(facingDeg) && (
        <button className="btn small" id="render-north-site" title="The top of the plan faces this way, as entered under Quantities → Building site" onClick={() => set({ northDeg: northFromFacing(facingDeg) })}>
          Use the building site: plan faces {Math.round(facingDeg)}°
        </button>
      )}
      {range('render-sun', 'Sun', 'sunIntensity', 0.05, (v) => `×${v.toFixed(2)}`)}
      {range('render-env', 'Sky light', 'envIntensity', 0.05, (v) => `×${v.toFixed(2)}`)}
      {range('render-ambient', 'Fill light', 'ambient', 0.05, (v) => `×${v.toFixed(2)}`)}
      {range('render-exposure', 'Exposure', 'exposure', 0.05, (v) => `×${v.toFixed(2)}`)}
      <label className="mini">
        <span>Sky</span>
        <select id="render-environment" value={value.environment} onChange={(e) => set({ environment: e.target.value as RenderSettings['environment'] })}>
          <option value="auto">From the time of day</option>
          <option value="day">Day</option>
          <option value="dusk">Dusk</option>
        </select>
      </label>
      <label className="row">
        <input type="checkbox" id="render-shadows" checked={value.shadows} onChange={(e) => set({ shadows: e.target.checked })} /> Shadows
      </label>
      <label className="row" title="Soft shading where surfaces meet: Realistic and Presentation at High and Ultra">
        <input type="checkbox" id="render-ao" checked={value.ambientOcclusion} onChange={(e) => set({ ambientOcclusion: e.target.checked })} /> Ambient occlusion
        <span className="fine"> (High and Ultra)</span>
      </label>
      <label className="row" title="Ceiling lights glow and light their own rooms">
        <input type="checkbox" id="render-interior-lights" checked={value.interiorLights} onChange={(e) => set({ interiorLights: e.target.checked })} /> Interior lights
      </label>
      <label className="row" title="Where pictures come slowly, contact shadows and some sharpness are left out until the view rests">
        <input type="checkbox" id="render-lighter" checked={value.lighterMoving} onChange={(e) => set({ lighterMoving: e.target.checked })} /> Fewer effects while the view moves, if it is slow
      </label>
      <p className="fine">
        {value.sun === 'place'
          ? 'The sun stands where it does at that place and time. Hills, neighbours and weather are not known, and the light is an impression: not a daylight or energy calculation. These values stay in this browser.'
          : 'From the time of day the sun follows an equinox path at a mid latitude: an impression of daylight, not a solar study.'}{' '}
        Textures {textures.loaded}/{textures.requested}
        {textures.failed ? `, ${textures.failed} missing (drawn plain)` : ''}. GPU: {gpu || 'unknown'}.
      </p>
      <div className="row">
        <button className="btn small" id="render-reset" onClick={() => onChange({ ...DEFAULT_RENDER, mode: value.mode, style: value.style })}>
          Reset
        </button>
        <button className="btn small" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
