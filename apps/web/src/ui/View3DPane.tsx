import { useEffect, useRef, useState } from 'react';
import { formatLength } from '@contain3r/model/v4';
import { supportCheck } from '@contain3r/geometry';
import type { StructureSummary } from '@contain3r/render3d';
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

  useEffect(() => {
    if (error || !canvasRef.current) return;
    let vp: Viewport3D;
    try {
      vp = new Viewport3D(canvasRef.current, ed.ui.settings.theme === 'dark');
    } catch (e) {
      setError(`3D view failed to start: ${(e as Error).message}`);
      return;
    }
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
      ? 'Walk: W A S D or arrows to move, drag to look, Shift faster, E or click to open and close doors. Walls, closed doors, windows and furniture stop you; stairs take you up. Esc leaves.'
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
          {nav === 'walk' && (
            <button className="btn" id="btn-walk-outside" onClick={() => v3.current?.vp.returnOutside()} title="Go back outside to the entrance">
              Outside
            </button>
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
