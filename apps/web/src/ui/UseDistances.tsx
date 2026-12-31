/** The owner's own distances to use furniture and appliances (directive 2026-12-29, section 15). */
import { setUseDistances } from '@contain3r/editor-core';
import { USE_DISTANCES, formatLength, useDistanceLimits, type UseDistance, type UseDistances } from '@contain3r/model/v4';
import { LengthInput } from './Inspector';
import { useEditor, useStore } from './hooks';

const KEYS = Object.keys(USE_DISTANCES) as UseDistance[];

export function UseDistancesSection({ disabled }: { disabled: boolean }) {
  const ed = useEditor();
  const { useDistances: own, units } = useStore().doc;
  const n = own ? Object.keys(own).length : 0;
  const len = (mm: number) => formatLength(mm, units);
  const put = (k: UseDistance, v: number | undefined): UseDistances => {
    const next = { ...own };
    if (v === undefined) delete next[k];
    else next[k] = v;
    return next;
  };
  return (
    <details id="use-distances">
      <summary>
        Room you want to use things <span className="fine">{n ? `${n} of your own` : 'values of the program'}</span>
      </summary>
      {KEYS.map((k) => {
        const { usual, label } = USE_DISTANCES[k];
        const hint = k === 'storageMm' ? `${len(usual)}, closets ${len(USE_DISTANCES.storageMm.other)}` : len(usual);
        return (
          <div key={k} data-distance={k}>
            <label className="line">
              <input id={`distance-${k}-on`} type="checkbox" checked={own?.[k] !== undefined} disabled={disabled} onChange={(e) => ed.run(setUseDistances(put(k, e.target.checked ? usual : undefined)))} /> {label} <span className="fine">{hint}</span>
            </label>
            {own?.[k] !== undefined && <LengthInput id={`distance-${k}`} label="Your own" mm={own[k]!} units={units} min={useDistanceLimits(k)[0]} max={useDistanceLimits(k)[1]} onCommit={(v) => ed.run(setUseDistances(put(k, v))).ok} />}
          </div>
        );
      })}
      {n > 0 && (
        <button className="btn small" id="btn-distances-usual" disabled={disabled} onClick={() => ed.run(setUseDistances(null))}>
          Use the values of the program
        </button>
      )}
      <p className="fine">Tick one to enter your own. The colours, the score, the search for a better use and the advice go by it. These are comfort values, not limits of a code. Equipment such as a water heater needs what its manual says.</p>
    </details>
  );
}
