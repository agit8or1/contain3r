/**
 * Material browser (realistic-renderer directive §13): the finishes offered for one surface as
 * swatches, grouped by category, with a search. A swatch is the finish's own vendored colour map
 * (tinted for paintable finishes) or its colour, as the 3D view draws it (`finishSwatch`).
 * Choosing one is one undo step, like the dropdown beside it.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { finishSwatch } from '@contain3r/render3d';
import { inText, FINISHES, FINISH_CATEGORY_LABELS, FINISH_SURFACE_LABELS, finishesFor, type FinishCategory, type FinishChoice, type FinishId, type FinishSurface } from '@contain3r/model/v4';

/** Asset folder beside dist (apps/web/assets/), as the 3D view loads it. */
const assetUrl = (rel: string) => new URL(`../assets/${rel}`, document.baseURI).href;

export function swatchStyle(choice: FinishChoice): React.CSSProperties {
  const sw = finishSwatch(choice);
  const layers: string[] = [];
  if (sw.metallic) layers.push('linear-gradient(135deg, rgba(255,255,255,.45), rgba(255,255,255,0) 45%, rgba(0,0,0,.18))');
  if (sw.image) layers.push(`url("${assetUrl(sw.image)}")`);
  return {
    backgroundColor: sw.glass ? 'rgba(170, 200, 220, .35)' : sw.color,
    backgroundImage: layers.join(', ') || undefined,
    backgroundSize: layers.map(() => 'cover').join(', ') || undefined,
    backgroundBlendMode: sw.tinted ? layers.map((l) => (l.startsWith('url') ? 'multiply' : 'normal')).join(', ') : undefined,
  };
}

export function MaterialBrowser({ surface, current, onPick, onClose }: { surface: FinishSurface; current: FinishChoice | undefined; onPick: (choice: FinishChoice | null) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => search.current?.focus(), []);
  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const m = new Map<FinishCategory, FinishId[]>();
    for (const id of finishesFor(surface)) {
      const d = FINISHES[id];
      if (needle && !inText(d.label).includes(needle) && !FINISH_CATEGORY_LABELS[d.category].toLowerCase().includes(needle)) continue;
      m.set(d.category, [...(m.get(d.category) ?? []), id]);
    }
    return [...m];
  }, [surface, q]);
  const pick = (c: FinishChoice | null) => {
    onPick(c);
    onClose();
  };
  return (
    <div
      className="material-browser"
      id={`finish-${surface}-browser`}
      role="dialog"
      aria-label={`${FINISH_SURFACE_LABELS[surface]} materials`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <input ref={search} type="search" className="mb-search" placeholder="Search materials" aria-label="Search materials" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mb-grid" role="group" aria-label="Default">
        <button type="button" className={`mb-tile${current ? '' : ' on'}`} aria-pressed={!current} data-finish="" onClick={() => pick(null)} title="The finish this item is drawn with by default">
          <span className="mb-swatch mb-default" aria-hidden="true" />
          <span className="mb-name">Default</span>
        </button>
      </div>
      {groups.map(([cat, ids]) => (
        <div key={cat} role="group" aria-label={FINISH_CATEGORY_LABELS[cat]}>
          <div className="mb-cat">{FINISH_CATEGORY_LABELS[cat]}</div>
          <div className="mb-grid">
            {ids.map((id) => {
              const on = current?.id === id;
              // keep the chosen colour when picking the same paintable finish again
              const choice: FinishChoice = on && current ? current : { id };
              return (
                <button key={id} type="button" className={`mb-tile${on ? ' on' : ''}`} aria-pressed={on} data-finish={id} onClick={() => pick(choice)} title={FINISHES[id].paintable ? `${FINISHES[id].label} (paintable: choose a colour after)` : FINISHES[id].label}>
                  <span className="mb-swatch" style={swatchStyle(choice)} aria-hidden="true" />
                  <span className="mb-name">{FINISHES[id].label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {!groups.length && <p className="fine">No material matches “{q}”.</p>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn small" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
