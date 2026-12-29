/**
 * An upper floor in parts: the ways to join it side by side (space-planning directive 2026-12-28, section 11). Worked
 * out in the background; the design stays as it is until a way is tried and the trial applied.
 */
import { useEffect, useRef, useState } from 'react';
import { saveSnapshot } from '@contain3r/editor-core';
import { formatArea, formatLength, type Design } from '@contain3r/model/v4';
import { FLOOR_WAYS_NOTICE, applyCorrection, changedIds, type FloorWay, type FloorWays } from '@contain3r/reports';
import { inBackground } from '../background';
import { useEditor, useStore } from './hooks';
import { FloorSketch } from './WizardSketch';

const STATE: Readonly<Record<FloorWay['state'], readonly [string, string]>> = { now: ['met', 'Now'], drawn: ['met', 'Can be tried'], figures: ['partial', 'Figures only'], 'not-drawn': ['partial', 'Not drawn'] };
const OPEN = 'not worked out';
const dollars = (cents: number) => `$${(Math.round(cents / 10_000) * 100).toLocaleString('en-US')}`;

export function FloorWaysContent() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [got, setGot] = useState<{ of: Design; floors: FloorWays[] } | null>(null);
  const [step, setStep] = useState('Starting…');
  const [bad, setBad] = useState<string | null>(null);
  const asked = useRef<Design | null>(null);
  useEffect(() => {
    let live = true;
    asked.current = doc;
    setGot(null);
    setBad(null);
    inBackground('floorWays', doc, [], (t) => live && setStep(`Looking at ${t}…`), () => !live).then(
      (floors) => live && floors && setGot({ of: doc, floors }),
      (e: Error) => live && setBad(e.message),
    );
    return () => {
      live = false;
    };
  }, [doc]);
  const len = (mm: number) => formatLength(Math.round(mm / 304.8) * 304.8, doc.units);
  const tryIt = (w: FloorWay) => {
    if (!w.next || got?.of !== ed.store.doc || !ed.store.startTrial()) return setBad('The design has changed since, or another trial is open.');
    const own = ed.store.doc;
    const r = ed.store.execute(applyCorrection(own, w.next, w.label, []));
    if (!r.ok) {
      ed.store.cancelTrial();
      return setBad(r.error ?? 'That did not work.');
    }
    ed.run(saveSnapshot(`Before joining the upper floor, ${new Date().toLocaleString()}`, own, new Date(), 'optimize'));
    ed.setUi({ modal: null });
  };
  if (bad) return <div className="note bad" role="alert">{bad}</div>;
  if (!got) return <p className="fine" role="status">{step}</p>;
  if (!got.floors.length) return <p id="floor-ways-none">Every upper floor is in one piece, or its parts are homes of their own.</p>;
  return (
    <div id="floor-ways">
      <p className="note">{FLOOR_WAYS_NOTICE}</p>
      {got.floors.map((f) => (
        <section key={f.levelId} aria-label={f.level}>
          <h3>{f.level} floor</h3>
          <div className="cost-scroll">
            <table className="tbl" id={`floor-ways-${f.levelId}`}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Way</th>
                  <th>Estimate</th>
                  <th>Floor indoors</th>
                  <th>From stair to stair</th>
                  <th>Of it outdoors</th>
                  <th>Farthest room to a stair</th>
                </tr>
              </thead>
              <tbody>
                {f.ways.map((w) => (
                  <tr key={w.id} data-way={w.id}>
                    <th scope="row">
                      {w.label} <span className={`chip ${STATE[w.state][0]}`}>{STATE[w.state][1]}</span>
                    </th>
                    <td data-role="cost">{!w.cents ? OPEN : w.state === 'now' ? 'nothing more' : <>about {dollars(w.cents.is)} more ({dollars(w.cents.low)} to {dollars(w.cents.high)})</>}</td>
                    <td data-role="floor">{w.floorMm2 === null ? OPEN : w.state === 'now' || Math.abs(w.floorMm2) < 50_000 ? 'no change' : `${w.floorMm2 > 0 ? '+' : '−'}${formatArea(Math.abs(w.floorMm2), doc.units)}`}</td>
                    <td data-role="walk">{w.walkMm !== null ? len(w.walkMm) : w.id === 'one-stair' ? 'one stair only' : OPEN}</td>
                    <td data-role="outdoors">{w.state === 'not-drawn' ? OPEN : w.outdoorsMm ? len(w.outdoorsMm) : 'none'}</td>
                    <td data-role="farthest">{w.farthestMm === null ? OPEN : len(w.farthestMm)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {f.ways.map((w) => (
            <details key={w.id} data-way={w.id} open={w.state === 'drawn'}>
              <summary>{w.label}</summary>
              <ul className="fine">
                <li>Weather: {w.weather}</li>
                <li>Structure: {w.structure}</li>
                {w.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
                {w.without.length > 0 && <li>Not in the estimate: {w.without.join(', ')}.</li>}
              </ul>
              {w.next && (
                <>
                  <FloorSketch design={w.next} furnished marks={changedIds(got.of, w.next)} id={`floor-way-${w.id}`} />
                  <button className="btn small primary" data-do="try-way" onClick={() => tryIt(w)}>
                    Try it
                  </button>
                </>
              )}
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
