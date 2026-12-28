/**
 * The cost bar (live design change cost preview): while changes are tried, the estimate of the
 * design as it was against the design on screen, followed during a drag, with Apply, Cancel and
 * Save as alternative. Nothing tried is saved until it is applied. Without a trial it shows the
 * total and what the last edit changed.
 */
import { useMemo, useState } from 'react';
import { compareEstimates } from '@contain3r/engine';
import { ESTIMATE_LIMITS } from '@contain3r/model/v4';
import { saveAlternative } from '@contain3r/editor-core';
import { estimateOf, useEstimate, useLastChange } from '../estimates';
import { ChangeDetails, Completeness, pct, signed, unpricedAll, usd } from './CostParts';
import { useEditor, useStore, useUi } from './hooks';

export function CostBar() {
  const ed = useEditor();
  const s = useStore();
  const { est, prices, doc } = useEstimate();
  const last = useLastChange(est, doc.id);
  const [open, setOpen] = useState(false);
  const { ui } = useUi();
  const base = s.trialBase;
  const bare = base ? [unpricedAll(estimateOf(base, prices)), unpricedAll(est)] : [];
  const change = useMemo(() => (base ? compareEstimates(estimateOf(base, prices), est) : null), [base, prices, est]);

  const keep = () => {
    const all = Object.values(s.doc.alternatives ?? {});
    const name = window.prompt('Name of the alternative (an existing name replaces that alternative)', `Alternative ${all.length + 1}`)?.trim();
    if (!name) return;
    const same = all.find((a) => a.name === name);
    // checked before the trial is given up, so nothing tried can be lost
    if (!same && all.length >= ESTIMATE_LIMITS.maxAlternatives) return ed.toast(`At most ${ESTIMATE_LIMITS.maxAlternatives} alternatives: remove one, or use the name of one to replace it`);
    const tried = ed.store.doc;
    if (!ed.store.cancelTrial()) return;
    if (ed.run(saveAlternative(name, tried, same ? { id: same.id } : {})).ok) ed.toast(`Kept as “${name}”; your design is as it was`);
  };

  // a correction on trial has its Apply and Cancel in the Checks tab; on a phone that is a closed drawer
  if (ui.correcting)
    return (
      <div className="cost-strip trying mobile-only" id="correct-strip" role="region" aria-label="Correction on trial">
        <span>
          <b>Correction on trial</b> <span className="fine">not saved until applied</span>
        </span>
        <button className="btn sm primary" id="btn-correct-back" onClick={() => ed.setUi({ panelAsked: ui.panelAsked + 1 })}>
          Apply or cancel…
        </button>
      </div>
    );
  if (!change)
    return (
      <div className="cost-strip" id="cost-strip" role="status">
        <span>
          Estimate <b data-role="total">{unpricedAll(est) ? 'no prices yet' : usd(est.totals.totalCents)}</b> <Completeness e={est} />
        </span>
        {last && (
          <span data-role="last">
            Last change <b>{signed(last.deltaCents)}</b>
            {last.unpricedChanges > 0 && <span className="fine"> ({last.unpricedChanges} without a price)</span>}
          </span>
        )}
      </div>
    );
  return (
    <div className="cost-strip trying" id="cost-strip" role="region" aria-label="Trying changes">
      <span>
        <b>Trying changes</b> <span className="fine">not saved until applied</span>
      </span>
      <span>
        <span data-role="before">{bare[0] ? 'no prices yet' : usd(change.beforeCents)}</span> → <b data-role="after">{bare[1] ? 'no prices yet' : usd(change.afterCents)}</b>
      </span>
      {!bare.includes(true) && <span>
        {change.deltaCents > 0 ? 'Additional cost' : change.deltaCents < 0 ? 'Savings' : 'No cost change'} <b data-role="delta">{signed(change.deltaCents)}</b>
        {pct(change.percent)}
      </span>}
      {!change.complete && <span className="chip partial" title="Items without a price are not in these figures">incomplete</span>}
      <span className="row">
        <button className="btn small" id="btn-trial-details" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide details' : 'Details'}
        </button>
        <button className="btn small primary" id="btn-trial-apply" disabled={s.inTransaction} onClick={() => ed.store.applyTrial()}>
          Apply
        </button>
        <button className="btn small" id="btn-trial-cancel" onClick={() => ed.store.cancelTrial()}>
          Cancel
        </button>
        <button className="btn small" id="btn-trial-keep" disabled={s.inTransaction} onClick={keep}>
          Save as alternative…
        </button>
      </span>
      {open && <ChangeDetails c={change} id="trial-details" />}
    </div>
  );
}
