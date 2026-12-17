/**
 * 3D viewing modes (directive §7): a View panel (presets such as no roof and dollhouse, element
 * categories, wall transparency, perspective or orthographic, exploded levels) and the walk
 * mini-map drawn from the walker's own collision world. View state only: nothing here changes
 * the design or its quantities.
 */
import { useEffect, useRef } from 'react';
import { VIEW_CATEGORIES, VIEW_PRESETS, WALL_OPACITY_MIN, minimapProject, minimapUnproject, presetOf, type MinimapKind, type View3DSettings, type ViewPreset } from '@contain3r/render3d';
import type { Viewport3D } from '../view3d/Viewport3D';

const PRESET_TEXT: Record<ViewPreset, string> = { full: 'Everything', roofOff: 'No roof', dollhouse: 'Dollhouse (no roof or ceilings)' };

export function ViewPanel({ value, onChange, onClose }: { value: View3DSettings; onChange: (v: View3DSettings) => void; onClose: () => void }) {
  const set = (p: Partial<View3DSettings>) => onChange({ ...value, ...p });
  const preset = presetOf(value.hidden);
  return (
    <div className="walk-settings view-panel" id="view-panel" role="dialog" aria-label="View options">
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
        <button className="btn small" onClick={() => onChange({ hidden: [], wallOpacity: 1, projection: 'perspective', explode: false, minimap: value.minimap })}>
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
