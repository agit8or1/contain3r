/**
 * What do I need to finish? (blueprint directive §19): how complete each part of the design's
 * information is, and a way straight to every open point. In the on-demand dialogs script.
 */
import { useEffect, useState } from 'react';
import { NEED_STATES, READINESS_NOTICE, type Need, type NeedState, type Readiness, type ReadyArea, type RuleReview } from '@contain3r/reports';
import { loadReviews } from './BuildPlansContent';
import { useEditor, useStore } from './hooks';

export interface ReadinessActions {
  load(reviews: Record<string, RuleReview>): Promise<Readiness>;
}
const CHIP: Readonly<Record<NeedState, string>> = { error: 'bad', missing: 'open', warning: 'partial', assumed: 'partial', review: 'partial', met: 'met' };
const STATES = Object.keys(NEED_STATES) as NeedState[];
const FIRST = 12;

export function ReadinessContent({ load }: ReadinessActions) {
  const ed = useEditor();
  const doc = useStore().doc;
  const [r, setR] = useState<Readiness | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    load(loadReviews()).then((x) => live && setR(x), (e: Error) => live && setErr(e.message));
    return () => {
      live = false;
    };
    // the dialog is modal: the design cannot change under it
  }, [doc]);
  if (err) return <div className="note bad" role="alert">{err}</div>;
  if (!r) return <p className="fine" role="status">Looking through the design…</p>;

  const show = (n: Need) => {
    const ids = (n.ids ?? []).filter((id) => doc.entities[id]);
    const first = ids[0] ? doc.entities[ids[0]] : undefined;
    if (!first) return;
    ed.store.setActiveLevel(first.levelId);
    ed.store.setSelection(ids.filter((id) => doc.entities[id]!.levelId === first.levelId));
    ed.setUi({ modal: null });
  };
  const go = (where: string) => {
    ed.setSettings({ rightOff: false });
    ed.setUi({ panelAsked: ed.ui.panelAsked + 1 });
    ed.setUi({ modal: null });
    // the tab opens first, then its section exists
    requestAnimationFrame(() => {
      document.getElementById('rtab-qty')?.click();
      let tries = 0;
      const look = () => {
        const el = document.getElementById(where);
        if (el) el.scrollIntoView({ block: 'start' });
        else if (tries++ < 30) requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
  };
  const information = r.areas.filter((a) => a.id !== 'professional');
  const people = r.areas.filter((a) => a.id === 'professional');
  const row = (a: ReadyArea) => <Area key={a.id} a={a} open={open === a.id} toggle={() => setOpen(open === a.id ? null : a.id)} show={show} go={go} has={(id) => !!doc.entities[id]} />;
  return (
    <div id="readiness">
      <p className="fine">{READINESS_NOTICE}</p>
      <p role="status" id="readiness-counts">
        {STATES.filter((s) => r.counts[s]).map((s) => `${NEED_STATES[s]}: ${r.counts[s]}`).join(' · ')}
      </p>
      <ul className="ready">{information.map(row)}</ul>
      <h3>Approval by people</h3>
      <ul className="ready">{people.map(row)}</ul>
      <div className="actions">
        <button className="btn" onClick={() => ed.setUi({ modal: 'build-plans' })}>
          Build plans
        </button>
        <button className="btn primary" onClick={() => ed.setUi({ modal: null })}>
          Close
        </button>
      </div>
    </div>
  );
}

function Area({ a, open, toggle, show, go, has }: { a: ReadyArea; open: boolean; toggle(): void; show(n: Need): void; go(where: string): void; has(id: string): boolean }) {
  const [all, setAll] = useState(false);
  const left = a.needs.filter((n) => n.state !== 'met');
  const listed = all ? left : left.slice(0, FIRST);
  return (
    <li data-area={a.id}>
      <button className="ready-row" aria-expanded={open} onClick={toggle}>
        <span className="ready-name">{a.label}</span>
        <span className="ready-bar" aria-hidden="true">
          <i style={{ width: `${a.percent}%` }} />
        </span>
        <span className="ready-pct">{a.percent}%</span>
        <span className="fine">
          {a.met} of {a.total}
        </span>
      </button>
      {open && (
        <ul className="checks">
          {listed.map((n, k) => (
            <li key={k} data-status={n.state}>
              <span className={`chip ${CHIP[n.state]}`}>{NEED_STATES[n.state]}</span> {n.text}{' '}
              {n.ids?.some(has) && (
                <button className="btn small" onClick={() => show(n)}>
                  Show
                </button>
              )}{' '}
              {n.where && (
                <button className="btn small" onClick={() => go(n.where!)}>
                  Open
                </button>
              )}
            </li>
          ))}
          {left.length > listed.length && (
            <li>
              <button className="btn small" onClick={() => setAll(true)}>
                {left.length - listed.length} more
              </button>
            </li>
          )}
          {!left.length && <li>Nothing open here.</li>}
        </ul>
      )}
    </li>
  );
}
