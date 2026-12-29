/**
 * Other widths for the courtyard of the open home (space-planning directive 2026-12-28, section 12). Worked out in the
 * background; the design stays as it is until a width is tried and the trial applied.
 */
import { useEffect, useState } from 'react';
import { formatArea, formatLength, type Design } from '@contain3r/model/v4';
import { COURTYARD_NOTICE, changedIds, type CourtyardSizes } from '@contain3r/reports';
import { inBackground } from '../background';
import { useEditor, useStore } from './hooks';
import { tryDesign } from './tryDesign';
import { FloorSketch } from './WizardSketch';

const money = (c: number) => (Math.abs(c) < 5000 ? 'no change' : `about $${(Math.round(Math.abs(c) / 10_000) * 100).toLocaleString('en-US')} ${c > 0 ? 'more' : 'less'}`);

export function CourtyardContent() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [got, setGot] = useState<{ of: Design; yard: CourtyardSizes | null } | null>(null);
  const [step, setStep] = useState<string | null>('Starting…');
  const [bad, setBad] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [wish, setWish] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    setBad(null);
    setStep('Starting…');
    inBackground('courtyard', doc, [wish], (t) => live && setStep(`Looking at ${t}…`), () => !live).then(
      (yard) => {
        if (!live) return;
        setStep(null);
        setGot({ of: doc, yard });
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
  }, [doc, wish]);
  const metric = doc.units === 'metric';
  // the widths are whole feet; metres are turned into the nearest
  const inFeet = (n: number) => (metric ? Math.round(n / 0.3048) : Math.round(n));
  const yard = got?.of === doc ? got.yard : null;
  const asked = typed.trim() === '' ? NaN : Number(typed);
  const fits = !!yard && Number.isFinite(asked) && inFeet(asked) >= yard.leastFt && inFeet(asked) <= yard.mostFt;
  return (
    <div id="courtyard">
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
      {!step && !bad && !yard && (
        <p id="courtyard-none">
          No courtyard here has wings that can slide: it has to be closed, a rectangle, with two whole wings standing between two rows. In a pinwheel every wing runs past the next one, so its courtyard is as wide as the containers make it.
        </p>
      )}
      {yard && (
        <>
          <p className="note">{COURTYARD_NOTICE}</p>
          <form
            className="row wrap"
            onSubmit={(e) => {
              e.preventDefault();
              if (fits) setWish(inFeet(asked));
            }}
          >
            <label htmlFor="courtyard-width">
              Your own width, {formatLength(yard.leastFt * 304.8, doc.units)} to {formatLength(yard.mostFt * 304.8, doc.units)}, in {metric ? 'metres' : 'whole feet'}
            </label>
            <input id="courtyard-width" type="number" step={metric ? 0.1 : 1} value={typed} onChange={(e) => setTyped(e.target.value)} />
            <button className="btn small" id="btn-courtyard-width" disabled={!fits || !!step}>
              Work it out
            </button>
          </form>
          <div className="cost-scroll">
            <table className="tbl" id="courtyard-table">
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Courtyard</th>
                  <th>Width</th>
                  <th>Courtyard area</th>
                  <th>Ground taken up, courtyard included</th>
                  <th>Floor indoors</th>
                  <th>Estimate</th>
                </tr>
              </thead>
              <tbody>
                {yard.sizes.map((x) => (
                  <tr key={x.id} data-size={x.id}>
                    <th scope="row">{x.label}</th>
                    <td data-role="width">{formatLength(x.widthMm, doc.units)}</td>
                    <td data-role="area">{formatArea(x.courtyardMm2, doc.units)}</td>
                    <td data-role="ground">{formatArea(x.groundMm2, doc.units)}</td>
                    <td data-role="floor">{x.floorMm2 === null ? 'not worked out' : Math.abs(x.floorMm2) < 100_000 ? 'no change' : `${x.floorMm2 > 0 ? '+' : '−'}${formatArea(Math.abs(x.floorMm2), doc.units)}`}</td>
                    <td data-role="cost">{x.cents ? money(x.cents.is) : 'not worked out'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {yard.sizes.length === 1 && <p id="courtyard-only">No other width works as the home is furnished now.</p>}
          {yard.sizes
            .filter((x) => x.next || x.why)
            .map((x) => (
              <section key={x.id} data-size={x.id} aria-label={x.label}>
                <h3>{x.label}</h3>
                {x.why && <p>Does not work: {x.why}</p>}
                {x.next && (
                  <>
                    <ul className="fine">
                      {x.moves.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                      {x.without.length > 0 && <li>Not in the estimate: {x.without.join(', ')}.</li>}
                    </ul>
                    <FloorSketch design={x.next} furnished marks={changedIds(doc, x.next)} id={`courtyard-${x.id}`} />
                    <button className="btn small primary" data-do="try-size" onClick={() => setBad(tryDesign(ed, doc, x.next!, `Courtyard ${formatLength(x.widthMm, doc.units)} wide`, 'Before another width of the courtyard'))}>
                      Try it
                    </button>
                  </>
                )}
              </section>
            ))}
        </>
      )}
    </div>
  );
}
