/** What the owner asked for, beside what the design has (directive R2 2026-12-27, section 20). */
import { setNeed } from '@contain3r/editor-core';
import { MAX_NEED, NEEDS, isNumberNeed, type NeedKey } from '@contain3r/model/v4';
import type { AskedState } from '@contain3r/reports';
import { useEditor, useStore } from './hooks';

export function AskedFor({ states, disabled }: { states: readonly AskedState[] | null; disabled: boolean }) {
  const ed = useEditor();
  const needs = useStore().doc.intent?.needs ?? {};
  const has = (k: NeedKey) => states?.find((s) => s.key === k)?.has ?? null;
  const asked = Object.keys(needs).length;
  return (
    <details id="asked-for">
      <summary>
        <b>What you asked for</b> <span className="fine">{asked || 'nothing written down'}</span>
      </summary>
      <p className="fine">Kept with the project. A design that no longer has it is told so, and no correction gives it up by itself. The wizard fills this in; change it when your plans change.</p>
      <table className="tbl">
        <thead>
          <tr>
            <th />
            <th>Asked for</th>
            <th>How firm</th>
            <th>In the design</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(NEEDS) as NeedKey[]).map((k) => {
            const n = needs[k];
            const there = has(k);
            return (
              <tr key={k} data-need={k}>
                <th scope="row">{NEEDS[k]}</th>
                <td>
                  {isNumberNeed(k) ? (
                    <input
                      type="number"
                      min={0}
                      max={MAX_NEED}
                      style={{ width: 56 }}
                      aria-label={`${NEEDS[k]} asked for`}
                      value={n?.want ?? ''}
                      disabled={disabled}
                      onChange={(e) => {
                        const want = Math.round(Number(e.target.value));
                        ed.run(setNeed(k, want >= 1 ? { want: Math.min(want, MAX_NEED), must: n?.must ?? true } : null));
                      }}
                    />
                  ) : (
                    <input type="checkbox" aria-label={`${NEEDS[k]} asked for`} checked={!!n} disabled={disabled} onChange={(e) => ed.run(setNeed(k, e.target.checked ? { want: 1, must: true } : null))} />
                  )}
                </td>
                <td>
                  {n && (
                    <select aria-label={`${NEEDS[k]}: how firm`} value={n.must ? 'must' : 'wish'} disabled={disabled} onChange={(e) => ed.run(setNeed(k, { ...n, must: e.target.value === 'must' }))}>
                      <option value="must">has to be</option>
                      <option value="wish">would be nice</option>
                    </select>
                  )}
                </td>
                <td data-role="has">{!states ? '–' : there === null ? 'cannot be told' : isNumberNeed(k) ? there : there ? 'yes' : 'no'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!asked && states && (
        <button
          className="btn small"
          id="btn-asked-from-design"
          disabled={disabled}
          onClick={() => {
            for (const s of states) if (s.has) ed.run(setNeed(s.key, { want: s.has, must: true }));
          }}
        >
          Take it from the design as it is
        </button>
      )}
    </details>
  );
}
