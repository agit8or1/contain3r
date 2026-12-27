import { useEffect, useRef, useState } from 'react';
import { SAMPLES, preloadSamples } from '../samples';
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

/** Samples offered directly on an empty plan (the rest are under "All samples…"). */
const QUICK_SAMPLES = ['garden-studio', 'two-bedroom', 'demonstration-home'];

/**
 * Shown on the plan while the design is empty: open a sample in one click, or close it and
 * start from scratch. Hidden while a tool other than Select is active, so it never covers a
 * placement click; closing it lasts until the next design is opened.
 */
function StartCard() {
  const ed = useEditor();
  const s = useStore();
  const { ui } = useUi();
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const empty = Object.keys(s.doc.entities).length === 0;
  useEffect(() => {
    if (empty) preloadSamples();
  }, [empty]);
  if (!empty || ui.tool.kind !== 'select' || closedFor === s.doc.id) return null;
  const quick = QUICK_SAMPLES.map((id) => SAMPLES.find((x) => x.id === id)).filter((x) => x !== undefined);
  return (
    <section className="start-card" id="start-card" aria-label="Start from a sample">
      <button className="btn ghost icon start-close" aria-label="Close: start from scratch" title="Start from scratch" onClick={() => setClosedFor(s.doc.id)} id="start-card-close">
        <Icon name="x" />
      </button>
      <strong>Start from a sample</strong>
      <p className="fine">Open a furnished layout as a new project, let the design wizard build one from the rooms you need, or drag containers from the library to start your own.</p>
      <div className="start-samples">
        {quick.map((x) => (
          <button key={x.id} className="btn small" title={x.description} onClick={() => void ed.openSample(x.id)} id={`start-sample-${x.id}`}>
            {x.name}
          </button>
        ))}
        <button className="btn small" onClick={() => ed.setUi({ modal: 'samples' })} id="start-all-samples">
          All samples…
        </button>
        <button className="btn small primary" onClick={() => ed.setUi({ modal: 'wizard' })} id="start-wizard" title="Build a furnished home from the rooms you need">
          Design wizard…
        </button>
      </div>
    </section>
  );
}

/** On a design of several floors: a button for each, the highest at the top as they stand. */
function FloorButtons() {
  const ed = useEditor();
  const s = useStore();
  const levels = s.doc.levels;
  if (levels.length < 2) return null;
  return (
    <div className="floor-buttons" id="floor-buttons" role="group" aria-label="Floor shown in the plan">
      {levels
        .map((l, i) => (
          <button key={l.id} className={`btn small${l.id === s.activeLevelId ? ' on' : ''}`} aria-pressed={l.id === s.activeLevelId} title={`Show and edit ${l.name}`} data-level={i + 1} onClick={() => ed.store.setActiveLevel(l.id)}>
            {l.name}
          </button>
        ))
        .reverse()}
    </div>
  );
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
        ? 'Drag to draw a wall, or click its start and its end · Shift: 15° steps, Ctrl+Shift: any angle · ends snap to walls and inner faces · Esc to stop'
        : tool.kind === 'cut'
          ? 'Drag along any wall to cut that section out: steel walls, shared walls and interior walls · Esc to stop'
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
      <StartCard />
      <FloorButtons />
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
