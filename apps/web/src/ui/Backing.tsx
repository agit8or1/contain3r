/** What hangs on walls and ceilings, and where its backing is designed (owner's brief 2026-12-30, section 3). */
import { useMemo } from 'react';
import type { Design } from '@contain3r/model/v4';
import { setBacking, type Mutation } from '@contain3r/editor-core';
import { backingPlaces } from '@contain3r/engine';

export function BackingPart({ doc, run }: { doc: Design; run: (m: Mutation) => void }) {
  const list = useMemo(() => backingPlaces(doc), [doc]);
  if (!list.length) return null;
  const needed = list.filter((p) => p.why !== 'grab');
  const open = needed.filter((p) => !p.document).length;
  return (
    <details id="backing" data-open={open}>
      <summary>
        Something solid behind it: {open} of {needed.length} open
      </summary>
      <p className="fine">Gypsum board carries none of these. Write down where the backing is designed. That is a note, not an approval.</p>
      <ul>
        {list.map((p) => (
          <li key={p.id} data-item={p.id}>
            <label>
              <b>{p.label}</b>{' '}
              <input key={p.document ?? ''} defaultValue={p.document ?? ''} maxLength={200} placeholder={p.why === 'grab' ? 'only if grab bars are wanted' : 'drawing or document'} onBlur={(e) => e.target.value.trim() !== (p.document ?? '') && run(setBacking(p.id, e.target.value))} />
            </label>
            <div className="fine">{p.text}</div>
          </li>
        ))}
      </ul>
    </details>
  );
}
