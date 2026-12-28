import { useEffect, useState, useSyncExternalStore } from 'react';
import { formatLength } from '@contain3r/model/v4';
import type { LiveStats } from '../plan/interaction';
import { versionLabel } from '../version';
import { useEditor, usePlan, useStore, useUi } from './hooks';

const net = {
  sub: (f: () => void) => {
    window.addEventListener('online', f);
    window.addEventListener('offline', f);
    return () => {
      window.removeEventListener('online', f);
      window.removeEventListener('offline', f);
    };
  },
  on: () => navigator.onLine,
};
/** Status bar. Cursor/zoom update through a direct subscription so pointer moves never re-render the app. */
export function StatusBar() {
  const ed = useEditor();
  const plan = usePlan();
  const s = useStore();
  const { ui, derived } = useUi();
  const [live, setLive] = useState<LiveStats | null>(null);
  useEffect(() => {
    const p = plan.current;
    if (!p) return;
    let raf = 0;
    p.onLive = (l) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setLive({ ...l });
      });
    };
    return () => {
      p.onLive = () => {};
      cancelAnimationFrame(raf);
    };
  }, [plan, ui.view]);
  const online = useSyncExternalStore(net.sub, net.on);
  const u = s.doc.units;
  const save = { saved: 'All changes saved', pending: 'Unsaved changes…', saving: 'Saving…', error: `Not saved: ${ui.saveError ?? 'storage error'} (retrying)` }[ui.saveStatus];
  const level = s.doc.levels.find((l) => l.id === s.activeLevelId);
  return (
    <footer className="status" aria-label="Status">
      <span>
        Level <b id="status-level">{level?.name}</b>
      </span>
      <span className="desktop-only">
        Cursor <b id="status-cursor">{live?.cursor ? `${formatLength(live.cursor.x, u)}, ${formatLength(live.cursor.y, u)}` : '—'}</b>
      </span>
      <span>
        Zoom <b id="status-zoom">{live?.zoomPct ?? 100}%</b>
      </span>
      <label className="desktop-only">
        <input type="checkbox" checked={ui.settings.snapObjects} onChange={(e) => ed.setSettings({ snapObjects: e.target.checked })} id="snap-objects" /> Snap to containers
      </label>
      <label className="desktop-only">
        <input type="checkbox" checked={ui.settings.snapGrid} onChange={(e) => ed.setSettings({ snapGrid: e.target.checked })} id="snap-grid" /> Grid snap
      </label>
      <label className="desktop-only">
        <input type="checkbox" checked={ui.settings.grid} onChange={(e) => ed.setSettings({ grid: e.target.checked })} /> Grid
      </label>
      <span id="place-state" role="status" aria-live="polite" data-state={ui.placing?.state} style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {ui.placing && `${{ valid: '✓', concern: '!', conflict: '✕' }[ui.placing.state]} ${ui.placing.text}`}
      </span>
      {!online && (
        <span id="net-state" title="No network: designs are still saved in this browser; the server, prices and updates wait">
          Offline
        </span>
      )}
      <span className="desktop-only" id="status-counts">
        {plural(derived.takeoff.totals.containers, 'container')} · {plural(s.doc.levels.length, 'level')}
      </span>
      <span className={`save ${s.trialBase ? 'pending' : ui.saveStatus}`} id="save-state" role="status" aria-live="polite">
        <i className="dot" aria-hidden="true" />
        {s.trialBase ? 'Trying changes: not saved until applied' : ui.persistent ? save : 'Not stored in this browser — save to file'}
      </span>
      <button className="version-chip" id="app-version" title="About this version: changes, development status and updates" onClick={() => ed.setUi({ modal: 'about', aboutTab: 'about' })}>
        {versionLabel(ui.deployment)}
        {ui.update && <span className="update-dot" aria-label="update available" />}
      </button>
    </footer>
  );
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
