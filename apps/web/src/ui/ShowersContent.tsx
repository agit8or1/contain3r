/**
 * Larger showers for the open home (owner request 2026-12-29). Worked out in the background; the design stays as it is
 * until a size is tried and the trial applied.
 */
import { useEffect, useState } from 'react';
import type { Design } from '@contain3r/model/v4';
import type { ShowerSizes } from '@contain3r/reports';
import { inBackground } from '../background';
import { useEditor, useStore } from './hooks';
import { tryDesign } from './tryDesign';

export function ShowersContent() {
  const ed = useEditor();
  const { doc, selection: picked } = useStore();
  const [got, setGot] = useState<{ of: Design; list: ShowerSizes[] } | null>(null);
  const [step, setStep] = useState<string | null>('Starting…');
  const [bad, setBad] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setBad(null);
    setStep('Starting…');
    inBackground('showers', doc, [], (t) => live && setStep(`Looking at ${t}…`), () => !live).then(
      (list) => {
        if (!live || !list) return;
        setStep(null);
        setGot({ of: doc, list });
      },
      (e: Error) => {
        if (!live) return;
        setStep(null);
        setBad(e.message);
      },
    );
    return () => {
      live = false;
    };
  }, [doc]);
  // the one that is selected first
  const list = got?.of === doc ? [...got.list].sort((a, b) => Number(picked.has(b.id)) - Number(picked.has(a.id))) : null;
  return (
    <div id="showers">
      {bad && (
        <div className="note bad" role="alert">
          {bad}
        </div>
      )}
      {step && (
        <p className="fine" role="status">
          {step}
        </p>
      )}
      {list && !list.length && <p id="showers-none">There is no shower or bathtub in a bathroom of this design.</p>}
      {list && list.length > 0 && <p className="note">Only sizes that fit without moving anything else and without a new problem in the checks can be tried. The drain and pipes move with the shower: a plumber has to plan them, and a tiled shower costs more than a tray.</p>}
      {list?.map((s) => (
        <section key={s.id} data-shower={s.id} aria-label={s.room}>
          <h3>{s.room}</h3>
          <p>Now: {s.now}</p>
          {!s.choices.length && <p>This is the largest shower there is.</p>}
          <ul>
            {s.choices.map((c) => (
              <li key={c.type} data-size={c.type}>
                {c.label}{' '}
                {c.next ? (
                  <button className="btn small primary" data-do="try-shower" onClick={() => setBad(tryDesign(ed, doc, c.next!, `${c.label} in ${s.room}`, 'Before another shower'))}>
                    {s.tub ? 'Try it in place of the bathtub' : 'Try it'}
                  </button>
                ) : (
                  <span className="fine">{c.why}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
