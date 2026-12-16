import { useEffect, useRef } from 'react';
import { PlanInteraction } from '../plan/interaction';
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
        ? 'Click to start a wall, click to end it · Shift: 15° steps, Ctrl+Shift: any angle · ends snap to walls and inner faces · Esc to stop'
        : tool.kind === 'walk-start'
          ? 'Click where the walk should start on this level · Esc to cancel'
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
