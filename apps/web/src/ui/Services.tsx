/** Cables, boxes and drains in the walls (owner's brief 2026-12-30, section 4): what fits, what is open, and a raceway where a wall is too shallow. */
import { useState } from 'react';
import type { Design } from '@contain3r/model/v4';
import { setRaceways, type Mutation } from '@contain3r/editor-core';
import { loadReports } from '../reportsLoader';

interface Looked {
  doc: Design;
  notes: string[];
  boxes: { failed: number; open: number };
  drains: { failed: number; open: number };
  sides: Parameters<typeof setRaceways>[0];
}
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function ServicesPart({ doc, run }: { doc: Design; run: (m: Mutation) => void }) {
  const [seen, setSeen] = useState<Looked | null>(null);
  const [said, setSaid] = useState('');
  const look = async () => {
    try {
      const r = await loadReports();
      const fits = r.serviceFits(doc);
      const of = (what: string, status: string) => fits.filter((f) => f.what === what && f.status === status).length;
      setSaid('');
      setSeen({ doc, notes: r.serviceNotes(doc), sides: r.racewaySides(doc), boxes: { failed: of('box', 'failed'), open: of('box', 'unverified') }, drains: { failed: of('drain', 'failed'), open: of('drain', 'unverified') } });
    } catch (e) {
      setSaid((e as Error).message);
    }
  };
  const has = Object.values(doc.insulation?.raceways ?? {}).some((x) => x.length > 0);
  // what was looked at is about another state of the design now
  const now = seen?.doc === doc ? seen : null;
  return (
    <div id="services">
      <h3>Cables, boxes and drains in the walls</h3>
      {!now && (
        <button className="btn small" id="btn-services" onClick={() => void look()}>
          {seen ? 'Look again' : 'Look whether they fit'}
        </button>
      )}
      {said && <p role="alert">{said}</p>}
      {now && (
        <>
          <p id="services-sum">
            Boxes: {now.boxes.failed} do not fit, {now.boxes.open} not verified. Drains: {now.drains.failed} do not fit, {now.drains.open} not verified.
          </p>
          <ul>
            {now.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          {now.sides.length > 0 && (
            <button className="btn small" id="btn-raceway" onClick={() => run(setRaceways([...Object.entries(doc.insulation?.raceways ?? {}).flatMap(([containerId, sides]) => sides.map((side) => ({ containerId, side }))), ...now.sides]))}>
              Raceway on the {count(now.sides.length, 'wall')} where boxes do not fit
            </button>
          )}
        </>
      )}
      {has && (
        <button className="btn small" id="btn-raceway-off" onClick={() => run(setRaceways([]))}>
          Put all boxes back into the walls
        </button>
      )}
      <p className="fine">Wires in a box are counted the way the US electrical code usually does. The edition adopted at your place decides, and an electrician confirms it.</p>
    </div>
  );
}
