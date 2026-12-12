import { useEffect, useRef, useState } from 'react';
import { PlanInteraction } from '../plan/interaction';
import { Preview3D, webglAvailable } from '../view3d/Preview3D';
import { Icon } from './Icons';
import { useEditor, usePlan, useStore, useUi } from './hooks';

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

export function PlanCanvas() {
  const ed = useEditor();
  const plan = usePlan();
  const { ui } = useUi();
  const s = useStore();
  const ref = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const fitted = useRef(false);
  useEffect(() => {
    const p = new PlanInteraction(ref.current!, ed);
    plan.current = p;
    (window as unknown as { __contain3r?: unknown }).__contain3r = { editor: ed, plan: p };
    return () => {
      p.dispose();
      plan.current = null;
    };
  }, [ed, plan]);
  useResize(wrap, (w, h) => {
    const p = plan.current;
    if (!p) return;
    p.resize(w, h, window.devicePixelRatio || 1);
    if (!fitted.current) {
      fitted.current = true;
      p.fit();
    }
  });
  useEffect(() => plan.current?.setTheme(ui.settings.theme), [plan, ui.settings.theme]);
  // re-fit when a different project is loaded
  useEffect(() => {
    if (fitted.current) requestAnimationFrame(() => plan.current?.fit());
  }, [plan, s.doc.id]);
  const tool = ui.tool;
  const hint =
    tool.kind === 'place'
      ? 'Click the plan to place · Shift+click to place several · Esc to cancel'
      : tool.kind === 'wall'
        ? 'Click to start a wall, click to end it (Shift: any angle) · Esc to stop'
        : null;
  const describe = `Plan of ${s.doc.levels.find((l) => l.id === s.activeLevelId)?.name}. ${s.selection.size} selected. Use [ and ] to select items, arrows to move, R to rotate.`;
  return (
    <div ref={wrap} style={{ position: 'absolute', inset: 0 }}>
      <canvas ref={ref} className="plan-canvas" tabIndex={0} role="application" aria-label="Floor plan editor" aria-describedby="plan-desc" id="plan" style={{ cursor: tool.kind === 'select' ? 'default' : 'crosshair' }} />
      <span id="plan-desc" className="sr-only" aria-live="polite">
        {describe}
      </span>
      {hint && <div className="canvas-hint">{hint}</div>}
      <div className="canvas-tools">
        <button className="btn icon" aria-label="Zoom in" onClick={() => plan.current?.zoomBy(1.25)} id="btn-zoom-in">
          <Icon name="plus" />
        </button>
        <button className="btn icon" aria-label="Zoom out" onClick={() => plan.current?.zoomBy(0.8)} id="btn-zoom-out">
          <Icon name="minus" />
        </button>
        <button className="btn icon" aria-label="Zoom to fit" onClick={() => plan.current?.fit()} id="btn-fit">
          <Icon name="fit" />
        </button>
      </div>
    </div>
  );
}

export function View3D({ canvasRef }: { canvasRef: React.RefObject<HTMLCanvasElement | null> }) {
  const ed = useEditor();
  const { ui } = useUi();
  const wrap = useRef<HTMLDivElement>(null);
  const prev = useRef<Preview3D | null>(null);
  const [error, setError] = useState<string | null>(webglAvailable() ? null : 'WebGL is not available in this browser, so the 3D view cannot be shown. The 2D plan and all other features still work.');
  useEffect(() => {
    if (error || !canvasRef.current) return;
    let p: Preview3D;
    try {
      p = new Preview3D(canvasRef.current, ed.ui.settings.theme === 'dark');
    } catch (e) {
      setError(`3D view failed to start: ${(e as Error).message}`);
      return;
    }
    prev.current = p;
    (window as unknown as { __contain3r3d?: unknown }).__contain3r3d = p;
    p.sync(ed.store.doc, undefined, ed.store.selection);
    const off = ed.store.onChange((e) => {
      if (e.source === 'preview') return; // follow committed changes only
      p.sync(e.doc, e.source === 'load' ? undefined : e.dirty, ed.store.selection);
    });
    let lastSel = ed.store.selection;
    const unsub = ed.store.subscribe(() => {
      if (ed.store.selection !== lastSel) {
        lastSel = ed.store.selection;
        p.sync(ed.store.doc, [], lastSel);
      }
    });
    return () => {
      off();
      unsub();
      p.dispose();
      prev.current = null;
    };
  }, [ed, error, canvasRef]);
  useEffect(() => prev.current?.setTheme(ui.settings.theme === 'dark'), [ui.settings.theme]);
  useResize(wrap, (w, h) => prev.current?.resize(w, h, Math.min(2, window.devicePixelRatio || 1)));
  return (
    <div className="view3d" ref={wrap}>
      {error ? (
        <div className="view3d-msg" role="alert">
          {error}
        </div>
      ) : (
        <canvas ref={canvasRef} aria-label="3D view of the design (drag to orbit, wheel to zoom, right-drag to pan)" id="view3d-canvas" tabIndex={0} />
      )}
      <div className="canvas-hint">3D preview — read-only. Edit in the 2D plan. Drag to orbit, wheel to zoom.</div>
      {!error && (
        <div className="canvas-tools">
          <button className="btn icon" aria-label="Frame the whole design" onClick={() => prev.current?.fit()} id="btn-fit-3d">
            <Icon name="fit" />
          </button>
        </div>
      )}
    </div>
  );
}
