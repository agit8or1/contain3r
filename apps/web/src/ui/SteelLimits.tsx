/** Where the steel has to stay whole, as an engineer or the maker wrote it down. The program has no limit of its own. */
import { useMemo, useState } from 'react';
import { STEEL_LIMITS, STEEL_LIMIT_IDS, STEEL_LIMIT_MAX_MM, STEEL_LIMIT_TEXT, containerLabel, formatLength, parseLength, type Design, type SteelLimits } from '@contain3r/model/v4';
import { steelLimitBreaks } from '@contain3r/engine';
import { setSteelLimits } from '@contain3r/editor-core';

/** empty: no such limit */
function LimitField({ label, mm, doc, onCommit }: { label: string; mm: number | undefined; doc: Design; onCommit: (mm: number | undefined) => void }) {
  const [bad, setBad] = useState(false);
  const shown = mm === undefined ? '' : formatLength(mm, doc.units);
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '4px 0' }}>
      <span style={{ flex: 1 }}>{label}</span>
      <input
        style={{ width: 90 }}
        aria-label={label}
        aria-invalid={bad}
        placeholder="no limit"
        key={shown}
        defaultValue={shown}
        onBlur={(e) => {
          const text = e.target.value.trim();
          if (text === shown) return setBad(false);
          const v = text ? parseLength(text, doc.units === 'metric' ? 'mm' : 'ft') : undefined;
          const wrong = v === null || (v !== undefined && (v <= 0 || v > STEEL_LIMIT_MAX_MM));
          setBad(wrong);
          if (!wrong) onCommit(v ?? undefined);
        }}
      />
    </label>
  );
}

export function SteelLimitsPart({ doc, run }: { doc: Design; run: (m: ReturnType<typeof setSteelLimits>) => void }) {
  const lim = doc.steelLimits;
  const [source, setSource] = useState('');
  const breaks = useMemo(() => steelLimitBreaks(doc), [doc]);
  const boxes = Object.values(doc.entities).filter((e) => e.kind === 'container');
  if (!boxes.length) return null;
  const save = (next: SteelLimits) => run(setSteelLimits(next));
  const without = (k: keyof SteelLimits): SteelLimits => {
    const { [k]: _old, ...rest } = lim!;
    void _old;
    return rest as SteelLimits;
  };
  return (
    <div id="steel-limits">
      <h3>Where the steel must stay whole</h3>
      <p className="fine">Enter what the engineer or the maker of the containers has written down. The program has no limits of its own. Keeping to them does not say that a container is strong enough.</p>
      {!lim ? (
        <>
          <label>
            Set by, and in which document{' '}
            <input aria-label="Limits set by, and in which document" maxLength={STEEL_LIMIT_TEXT} value={source} onChange={(e) => setSource(e.target.value)} />
          </label>{' '}
          <button className="btn small" id="btn-steel-limits" disabled={!source.trim()} onClick={() => save({ source: source.trim() })}>
            Enter limits
          </button>
        </>
      ) : (
        <>
          <p>From: {lim.source}</p>
          {STEEL_LIMIT_IDS.map((k) => (
            <LimitField key={k} label={STEEL_LIMITS[k]} mm={lim[k]} doc={doc} onCommit={(v) => save(v === undefined ? without(k) : { ...lim, [k]: v })} />
          ))}
          <details>
            <summary>
              Containers not to cut at all <span className="fine">{lim.uncut?.length ?? 0}</span>
            </summary>
            {boxes.map((c) => (
              <label className="line" key={c.id}>
                <input
                  type="checkbox"
                  checked={!!lim.uncut?.includes(c.id)}
                  onChange={(e) => {
                    const next = e.target.checked ? [...(lim.uncut ?? []), c.id] : (lim.uncut ?? []).filter((x) => x !== c.id);
                    save(next.length ? { ...lim, uncut: next } : without('uncut'));
                  }}
                />{' '}
                {c.kind === 'container' ? c.label || containerLabel(c) : c.id}
              </label>
            ))}
          </details>
          <p data-role="limit-count">{breaks.length ? `${breaks.length} ${breaks.length === 1 ? 'place goes' : 'places go'} beyond the limits:` : 'Nothing drawn goes beyond the limits entered.'}</p>
          {breaks.length > 0 && (
            <ul>
              {breaks.map((b) => (
                <li key={b.text}>{b.text}</li>
              ))}
            </ul>
          )}
          <button className="btn small" id="btn-steel-limits-clear" onClick={() => run(setSteelLimits(null))}>
            Take the limits out
          </button>
        </>
      )}
    </div>
  );
}
