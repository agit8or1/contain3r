/** Find a function, a room or a container by typing (cost directive, section 75). Ctrl+K. */
import { useMemo, useState } from 'react';
import { designSnapshot } from '@contain3r/engine';
import { PLACES, findIn, type Place } from '../places';
import { goToSection } from './goto';
import { useEditor, useStore } from './hooks';

interface Row { key: string; label: string; words: string; kind: string; go(): void }
export function FindContent() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [ask, setAsk] = useState('');
  const [at, setAt] = useState(0);
  const rows = useMemo((): Row[] => {
    const open = (p: Place) => () => {
      if ('modal' in p.to) { if (p.to.modal === 'projects') void ed.refreshProjects(); return ed.setUi({ modal: p.to.modal }); }
      if ('section' in p.to) return goToSection(ed, 'qty', p.to.section);
      if ('view' in p.to) return ed.setUi({ modal: null, view: p.to.view });
      const tab = p.to.tab;
      ed.setSettings({ rightOff: false });
      ed.setUi({ modal: null, panelAsked: ed.ui.panelAsked + 1 });
      requestAnimationFrame(() => document.getElementById(`rtab-${tab}`)?.click());
    };
    const show = (levelId: string, ids: string[]) => () => { ed.store.setActiveLevel(levelId); ed.store.setSelection(ids); ed.setUi({ modal: null }); };
    const snap = designSnapshot(doc);
    const level = new Map(doc.levels.map((l) => [l.id, l.name]));
    return [
      ...PLACES.map((p): Row => ({ key: p.label, label: p.label, words: p.words, kind: 'modal' in p.to ? 'Window' : 'section' in p.to ? 'Section' : 'View', go: open(p) })),
      ...snap.rooms.map((r): Row => ({ key: `room ${r.key}`, label: `${r.mark} ${r.name}`, words: `room ${level.get(r.levelId) ?? ''}`, kind: 'Room', go: show(r.levelId, r.furniture.map((f) => f.id)) })),
      ...snap.containers.map((c): Row => ({ key: c.id, label: `${c.mark} ${c.label}`, words: `container ${level.get(c.levelId) ?? ''}`, kind: 'Container', go: show(c.levelId, [c.id]) })),
    ];
  }, [doc, ed]);
  const found = findIn(rows, ask);
  const shown = found.slice(0, 40);
  const on = Math.min(at, shown.length - 1);
  return (
    <div id="find">
      <label className="sr-only" htmlFor="find-ask">What are you looking for?</label>
      <input
        className="input" id="find-ask" type="search" autoFocus autoComplete="off" placeholder="What are you looking for? For example: roof, budget, bathroom" value={ask}
        role="combobox" aria-expanded="true" aria-controls="find-list" aria-activedescendant={shown.length ? `find-${on}` : undefined}
        onChange={(e) => { setAsk(e.target.value); setAt(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((on + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % Math.max(1, shown.length)); }
          if (e.key === 'Enter' && shown[on]) { e.preventDefault(); shown[on].go(); }
        }}
      />
      {!shown.length && <p role="status" id="find-none">Nothing has that name. Try another word, or look in the File menu.</p>}
      <ul role="listbox" id="find-list" aria-label="Found" style={{ listStyle: 'none', padding: 0, margin: '8px 0' }}>
        {shown.map((r, i) => (
          <li key={r.key} id={`find-${i}`} role="option" aria-selected={i === on} onMouseEnter={() => setAt(i)} onClick={r.go} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 10px', borderRadius: 6, cursor: 'pointer', ...(i === on ? { background: 'var(--accent-soft, rgba(59,130,246,.25))' } : {}) }}>
            <span>{r.label}</span> <span className="fine">{r.kind}</span>
          </li>
        ))}
      </ul>
      {found.length > shown.length && <p className="fine">{found.length - shown.length} more: type another letter.</p>}
    </div>
  );
}
