import { useEffect, useRef, useState } from 'react';
import type { Editor } from '../editor';
import {
  cycleSelection,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  nudgeSelection,
  mirrorSelection,
  rotateSelection,
  saveFile,
  selectAll,
  ungroupSelection,
} from '../actions';
import { presetForKey } from '@contain3r/render3d';
import { PlanCanvas } from './Canvases';
import { View3D } from '../view3dLoader';
import { EditorContext, PlanContext, View3DContext, useEditor, usePlan, useStore, useUi, useView3D, type PlanApi, type View3DApi } from './hooks';
import { PropertiesPanel } from './Inspector';
import { Library } from './Library';
import { Modals } from './Modals';
import { ConstructionPanel } from '../constructionPanelsLoader';
import { Guard } from './Guard';
import { ChecksPanel, LevelsPanel, QuantitiesPanel, SpacesPanel } from './Panels';
import { Icon } from './Icons';
import { StatusBar } from './StatusBar';
import { TopBar } from './TopBar';

type RightTab = 'props' | 'levels' | 'spaces' | 'qty' | 'checks';

function RightPanel() {
  const { derived } = useUi();
  const s = useStore();
  const [tab, setTab] = useState<RightTab>('props');
  // jump to properties when the selection changes from empty to something
  const had = useRef(false);
  useEffect(() => {
    const has = s.selection.size > 0;
    // “Show” in the Checks tab selects what it shows: the list stays open
    if (has && !had.current) setTab((t) => (t === 'checks' ? t : 'props'));
    had.current = has;
  }, [s.selection]);
  // count problems only; per-join "engineer must design the opening" notices are informational
  const n = derived.warnings.filter((w) => w.severity !== 'info').length;
  const tabs: [RightTab, string][] = [
    ['props', 'Properties'],
    ['levels', 'Levels'],
    ['spaces', 'Spaces'],
    ['qty', 'Quantities'],
    ['checks', n ? `Checks (${n})` : 'Checks'],
  ];
  return (
    <aside className="right" aria-label="Inspector" id="right-panel">
      <div className="tabs" role="tablist" aria-label="Inspector sections">
        {tabs.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} id={`rtab-${k}`} aria-controls={`rpanel-${k}`} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`rpanel-${tab}`} aria-labelledby={`rtab-${tab}`}>
        <Guard name="This panel" again={tab}>
          {tab === 'props' && <PropertiesPanel />}
          {tab === 'levels' && <LevelsPanel />}
          {tab === 'spaces' && <SpacesPanel />}
          {tab === 'qty' && <QuantitiesPanel />}
          {tab === 'checks' && <ChecksPanel />}
        </Guard>
      </div>
    </aside>
  );
}

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function useShortcuts() {
  const ed = useEditor();
  const plan = usePlan();
  const v3 = useView3D();
  useEffect(() => {
    const abortAll = () => {
      plan.current?.abort();
      v3.current?.ia.abort();
    };
    const onKey = (e: KeyboardEvent) => {
      if (ed.ui.modal || ed.ui.notice) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key;
      if (mod && k.toLowerCase() === 's') {
        e.preventDefault();
        saveFile(ed);
        return;
      }
      if (mod && k.toLowerCase() === 'k') {
        e.preventDefault();
        ed.setUi({ modal: 'find' });
        return;
      }
      if (mod && k.toLowerCase() === 'o') {
        e.preventDefault();
        void ed.refreshProjects();
        ed.setUi({ modal: 'projects' });
        return;
      }
      if (isTyping(e.target)) return;
      const st = ed.store;
      // navigating: walking or flying, or the 3D Lock on while the 3D view has the focus, never
      // moves, rotates, mirrors, duplicates or deletes anything from the keyboard
      const vp3 = v3.current?.vp;
      const navLocked = !!vp3 && (vp3.walking || (vp3.editLocked && (ed.ui.view === '3d' || document.activeElement === vp3.canvas)));
      const lockedKey =
        navLocked && (mod ? k.toLowerCase() === 'd' : !e.altKey && (k === 'Delete' || k === 'Backspace' || k.toLowerCase() === 'r' || k.toLowerCase() === 'm' || k.toLowerCase() === 'd' || k.startsWith('Arrow')));
      if (lockedKey) {
        e.preventDefault();
        return;
      }
      if (mod && k.toLowerCase() === 'z') {
        e.preventDefault();
        abortAll();
        if (e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (mod && k.toLowerCase() === 'y') {
        e.preventDefault();
        abortAll();
        st.redo();
        return;
      }
      if (mod && k.toLowerCase() === 'a') {
        e.preventDefault();
        selectAll(ed);
        return;
      }
      if (mod && k.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) ungroupSelection(ed);
        else groupSelection(ed);
        return;
      }
      if (mod && k.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelection(ed);
        return;
      }
      if (mod || e.altKey) return;
      if (k === 'Escape') {
        abortAll();
        plan.current?.clearTransient();
        v3.current?.ia.clearGhost();
        if (v3.current?.vp.pointerLocked) {
          v3.current.vp.unlockPointer(); // first Esc releases the mouse, the next leaves walk mode
          return;
        }
        if (v3.current?.vp.walking) {
          v3.current.vp.canvas.dispatchEvent(new CustomEvent('contain3r:walk-off'));
          return;
        }
        if (ed.ui.tool.kind !== 'select') ed.setTool({ kind: 'select' });
        else st.setSelection([]);
        return;
      }
      if (k === '1') return ed.setUi({ view: '2d' });
      if (k === '2') return ed.setUi({ view: '3d' });
      if (k === '3') return ed.setUi({ view: 'split' });
      if (k === '?') return ed.setUi({ modal: 'help' });
      const preset = presetForKey(k);
      if (preset) {
        // camera views (§11): only where a 3D view is shown; leaves walk mode like the buttons
        if (ed.ui.view === '2d' || !v3.current) return;
        e.preventDefault();
        v3.current.vp.viewPreset(preset);
        return;
      }
      if (st.inTransaction) return;
      // plan-only keys (zoom, wall tool, level paging) need the plan; fit works in either view
      const planOn = ed.ui.view !== '3d';
      const metric = st.doc.units === 'metric';
      const step = e.shiftKey ? (metric ? 100 : 304.8) : metric ? 10 : 25.4;
      switch (k) {
        case 'Delete':
        case 'Backspace':
          e.preventDefault();
          deleteSelection(ed);
          break;
        case 'r':
        case 'R':
          rotateSelection(ed, e.shiftKey);
          break;
        case 'm':
        case 'M':
          mirrorSelection(ed, e.shiftKey);
          break;
        case 'd':
        case 'D':
          duplicateSelection(ed);
          break;
        case 'w':
        case 'W':
          if (planOn) ed.setTool(ed.ui.tool.kind === 'wall' ? { kind: 'select' } : { kind: 'wall' });
          break;
        case 'x':
        case 'X':
          if (planOn) ed.setTool({ kind: ed.ui.tool.kind === 'cut' ? 'select' : 'cut' });
          break;
        case 'f':
        case 'F':
          // Shift+F frames the selection in 3D (the plan has no selection fit: it fits all)
          if (e.shiftKey && ed.ui.view !== '2d') {
            v3.current?.vp.fitSelection([...st.selection]);
            if (planOn) plan.current?.fit();
            break;
          }
        // falls through
        case '0':
          plan.current?.fit();
          v3.current?.vp.fit();
          break;
        case '+':
        case '=':
          plan.current?.zoomBy(1.25);
          break;
        case '-':
        case '_':
          plan.current?.zoomBy(0.8);
          break;
        case '[':
          cycleSelection(ed, -1);
          break;
        case ']':
          cycleSelection(ed, 1);
          break;
        case 'PageUp':
        case 'PageDown': {
          e.preventDefault();
          const ls = st.doc.levels;
          const i = ls.findIndex((l) => l.id === st.activeLevelId) + (k === 'PageUp' ? 1 : -1);
          if (ls[i]) st.setActiveLevel(ls[i]!.id);
          break;
        }
        case 'ArrowLeft':
        case 'ArrowRight':
        case 'ArrowUp':
        case 'ArrowDown': {
          if (!st.selection.size) return;
          e.preventDefault();
          const dx = k === 'ArrowLeft' ? -step : k === 'ArrowRight' ? step : 0;
          const dy = k === 'ArrowUp' ? -step : k === 'ArrowDown' ? step : 0;
          nudgeSelection(ed, dx, dy);
          break;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ed, plan, v3]);
}

/** The edge of a side panel: drag to resize, arrow keys too; the button folds the panel away. */
function PanelEdge({ side }: { side: 'left' | 'right' }) {
  const ed = useEditor();
  const { ui } = useUi();
  const [wKey, offKey] = side === 'left' ? (['leftW', 'leftOff'] as const) : (['rightW', 'rightOff'] as const);
  const [min, max] = side === 'left' ? [240, 480] : [300, 620];
  const off = ui.settings[offKey];
  const w = ui.settings[wKey];
  const set = (v: number) => ed.setSettings({ [wKey]: Math.round(Math.min(max, Math.max(min, v))) });
  const name = side === 'left' ? 'library' : 'inspector';
  return (
    <div className={`panel-edge edge-${side} desktop-only`}>
      {!off && (
        <div
          className="grip"
          role="separator"
          aria-orientation="vertical"
          aria-label={`Width of the ${name}`}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={w}
          tabIndex={0}
          id={`grip-${side}`}
          onDoubleClick={() => set(side === 'left' ? 287 : 352)}
          onKeyDown={(e) => {
            const d = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0;
            if (!d) return;
            e.preventDefault();
            e.stopPropagation();
            set(w + (side === 'left' ? d : -d));
          }}
          onPointerDown={(e) => {
            e.preventDefault();
            const g = e.currentTarget;
            g.setPointerCapture(e.pointerId);
            const x0 = e.clientX;
            const move = (ev: PointerEvent) => set(w + (side === 'left' ? ev.clientX - x0 : x0 - ev.clientX));
            const up = () => {
              g.removeEventListener('pointermove', move);
              g.removeEventListener('pointerup', up);
              g.removeEventListener('pointercancel', up);
            };
            g.addEventListener('pointermove', move);
            g.addEventListener('pointerup', up);
            g.addEventListener('pointercancel', up);
          }}
        />
      )}
      <button className="fold" id={`fold-${side}`} aria-label={`${off ? 'Show' : 'Hide'} the ${name}`} title={`${off ? 'Show' : 'Hide'} the ${name}`} aria-expanded={!off} onClick={() => ed.setSettings({ [offKey]: !off })}>
        <Icon name={(side === 'left') === off ? 'chevR' : 'chevL'} />
      </button>
    </div>
  );
}

function Shell() {
  const ed = useEditor();
  const { ui } = useUi();
  const trying = useStore().trialBase !== null;
  const [left, setLeft] = useState(false);
  const [right, setRight] = useState(false);
  const canvas3d = useRef<HTMLCanvasElement | null>(null);
  useShortcuts();
  useEffect(() => {
    document.documentElement.dataset.theme = ui.settings.theme;
  }, [ui.settings.theme]);
  // on phones, close the library drawer once placement starts
  useEffect(() => {
    if (ui.tool.kind !== 'select') setLeft(false);
  }, [ui.tool]);
  useEffect(() => {
    if (ui.panelAsked) setRight(true);
  }, [ui.panelAsked]);
  useEffect(() => {
    const h = () => {
      void ed.saver.flush();
    };
    const ask = (e: BeforeUnloadEvent) => {
      if (ed.store.inTrial) e.preventDefault();
    };
    window.addEventListener('beforeunload', ask);
    window.addEventListener('pagehide', h);
    document.addEventListener('visibilitychange', h);
    return () => {
      window.removeEventListener('beforeunload', ask);
      window.removeEventListener('pagehide', h);
      document.removeEventListener('visibilitychange', h);
    };
  }, [ed]);
  return (
    <div className={`app${left ? ' show-left' : ''}${right ? ' show-right' : ''}${ui.settings.leftOff ? ' left-collapsed' : ''}${ui.settings.rightOff ? ' right-collapsed' : ''}`} style={{ '--left-set': `${ui.settings.leftW}px`, '--right-set': `${ui.settings.rightW}px` } as React.CSSProperties}>
      <TopBar onToggleLeft={() => setLeft((v) => !v)} onToggleRight={() => setRight((v) => !v)} canvas3d={() => canvas3d.current} />
      <Library />
      <main className="main" id="main">
        <h1 className="sr-only">Contain3r editor</h1>
        <PanelEdge side="left" />
        <PanelEdge side="right" />
        <Guard name="The drawing area" again={ui.view}>
          {ui.view === 'split' ? (
            <div className="split">
              <div className="split-pane">
                <PlanCanvas />
              </div>
              <div className="split-pane">
                <View3D canvasRef={canvas3d} />
              </div>
            </div>
          ) : ui.view === '2d' ? (
            <PlanCanvas />
          ) : (
            <View3D canvasRef={canvas3d} />
          )}
        </Guard>
        {ui.update && !ui.updateDismissed && (
          <div className="update-banner" role="status" id="update-banner">
            <span>
              Version {ui.update.version} build {ui.update.build} is available.
            </span>
            <button className="btn primary" disabled={ui.updating} onClick={() => void ed.applyUpdate()} id="update-reload">
              {ui.updating ? 'Saving…' : 'Save and reload'}
            </button>
            <button className="btn" onClick={() => ed.setUi({ modal: 'about', aboutTab: 'updates' })}>
              What's new
            </button>
            <button className="btn" aria-label="Later" title="Later (the version button keeps a dot)" onClick={() => ed.setUi({ updateDismissed: true })}>
              ×
            </button>
          </div>
        )}
        {(trying || ui.settings.costBar) && (
          <Guard name="The cost bar">
            <ConstructionPanel name="CostBar" />
          </Guard>
        )}
        {ui.toast && (
          <div className="toast" role="status" id="toast">
            {ui.toast}
          </div>
        )}
      </main>
      <Guard name="The side panel">
        <RightPanel />
      </Guard>
      <StatusBar />
      {(left || right) && (
        <div
          className="scrim mobile-only"
          onClick={() => {
            setLeft(false);
            setRight(false);
          }}
        />
      )}
      <Guard name="This dialog" again={ui.modal}>
        <Modals />
      </Guard>
    </div>
  );
}

export function App({ editor }: { editor: Editor }) {
  const plan = useRef<PlanApi>({ current: null });
  const v3 = useRef<View3DApi>({ current: null });
  return (
    <EditorContext.Provider value={editor}>
      <PlanContext.Provider value={plan.current}>
        <View3DContext.Provider value={v3.current}>
          <Guard name="The editor">
            <Shell />
          </Guard>
        </View3DContext.Provider>
      </PlanContext.Provider>
    </EditorContext.Provider>
  );
}
