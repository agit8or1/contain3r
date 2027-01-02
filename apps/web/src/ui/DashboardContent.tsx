/** The project at a glance; every figure leads to where it is worked out (cost directive, section 62). */
import { useEffect, useState } from 'react';
import { dashboard, type Dashboard, type DashPlace } from '@contain3r/reports';
import type { Design } from '@contain3r/model/v4';
import { useEditor, useStore } from './hooks';
import { openDesignCheck } from './DesignCheckContent';

const TONES = { good: 'var(--ok, #22c55e)', watch: 'var(--warn, #f59e0b)', bad: 'var(--bad, #ef4444)', plain: 'var(--accent, #3b82f6)', unknown: 'var(--muted, #94a3b8)' } as const;
/** open part of a dialog after it has been drawn */
const unfold = (id: string) => { let n = 0; const look = () => { const e = document.getElementById(id); if (e) { if (e instanceof HTMLDetailsElement) e.open = true; e.scrollIntoView({ block: 'start' }); } else if (n++ < 60) requestAnimationFrame(look); }; requestAnimationFrame(look); };

export function DashboardContent() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [made, setMade] = useState<{ doc: Design; x: Dashboard } | null>(null);
  useEffect(() => {
    // drawn first, worked out after: a large home takes a moment
    const t = setTimeout(() => setMade({ doc, x: dashboard(doc) }), 30);
    return () => clearTimeout(t);
  }, [doc]);
  const go = (p: DashPlace) => {
    if (p === 'rates' || p === 'energy' || p === 'life') { ed.setUi({ modal: 'allowances' }); if (p === 'life') unfold('life'); return; }
    if (p === 'cost') return ed.setUi({ modal: 'explorer' });
    if (p === 'schedule') return ed.setUi({ modal: 'schedule' });
    if (p === 'versions') return ed.setUi({ modal: 'versions' });
    ed.setUi({ modal: null });
    if (p === 'checks' || p === 'reviews') { openDesignCheck(ed, 'check'); if (p === 'reviews') unfold('design-reviews'); return; }
    // the panel on the right may be folded away
    ed.setSettings({ rightOff: false });
    ed.setUi({ panelAsked: ed.ui.panelAsked + 1 });
    requestAnimationFrame(() => document.getElementById(p === 'rooms' ? 'rtab-spaces' : 'rtab-qty')?.click());
    if (p === 'site' || p === 'steel') unfold(p === 'site' ? 'site-conditions' : 'structure');
  };
  if (!made) return <p role="status">Adding it up…</p>;
  const { x } = made;
  return (
    <div id="dashboard" data-current={made.doc === doc}>
      <p><b>{doc.name}</b>. <b id="dash-status">{x.status.word}.</b> {x.status.text} <span className="fine">Last changed {doc.updatedAt.slice(0, 10)}. <button className="btn small" onClick={() => go('versions')}>Versions</button></span></p>
      {x.first.length > 0 && (
        <section aria-label="Look at these first">
          <h3>Look at these first</h3>
          <ol id="dash-first">{x.first.map((f) => <li key={f.id}>{f.text} <span className="fine">{f.why}</span></li>)}</ol>
          <button className="btn small" id="dash-checks" onClick={() => go('checks')}>{x.more ? `Open the checks, ${x.more} more` : 'Open the checks'}</button>
        </section>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginTop: 12 }}>
        {x.groups.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h3>{g.title}</h3>
            {g.items.map((i) => (
              <button key={i.id} className="dash-item" data-dash={i.id} data-tone={i.tone} onClick={() => go(i.place)} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 0, borderBottom: '1px solid var(--line, #33415555)', padding: '8px 2px', color: 'inherit', cursor: 'pointer', font: 'inherit' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{i.label}</span><b style={{ textAlign: 'right', ...(i.tone === 'plain' ? {} : { color: TONES[i.tone] }) }}>{i.value}</b></span>
                {i.share !== undefined && <span aria-hidden="true" style={{ display: 'block', height: 4, marginTop: 4, borderRadius: 2, background: 'var(--line, #33415555)' }}><span style={{ display: 'block', height: 4, width: `${Math.round(i.share * 100)}%`, borderRadius: 2, background: TONES[i.tone] }} /></span>}
                {i.note && <span className="fine" style={{ display: 'block' }}>{i.note}</span>}
              </button>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
