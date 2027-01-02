/** The rooms in colors by what they cost, on the plan and in 3D (cost directive, section 68). Drawn while this is on screen. */
import { useEffect, useMemo } from 'react';
import { costColors, designFacts, formatMoney, planCost, roomCosts } from '@contain3r/reports';
import { useEditor, useStore, useUi } from './hooks';

const SQFT = 92903.04;
const SQM = 1e6;
export function CostColors() {
  const ed = useEditor();
  const doc = useStore().doc;
  const { derived } = useUi();
  const x = useMemo(() => {
    const f = designFacts(doc);
    const rooms = roomCosts(doc, planCost(doc), f);
    return { ...costColors(rooms, f, (id) => derived.elevationsMm[doc.levels.findIndex((l) => l.id === id)] ?? 0), rest: rooms.restCents };
  }, [doc, derived.elevationsMm]);
  useEffect(() => {
    ed.setUi({ overlay: { parts: x.parts.map((p) => ({ id: p.id, levelId: p.levelId, color: p.color, boxes: p.boxes })), selected: [], opacity: 0.75 } });
  }, [ed, x]);
  useEffect(() => () => ed.setUi({ overlay: null }), [ed]);
  const [unit, mm2] = doc.units === 'metric' ? ['m²', SQM] : ['sq ft', SQFT];
  const say = (v: number) => formatMoney(Math.round((v * mm2) / 100) * 100).replace(/\.00$/, '');
  if (!x.parts.length) return <p className="fine">No room has anything with a price yet.</p>;
  return (
    <div id="cost-colors">
      <ul className="space-legend">
        {x.bands.map((b) => <li key={b.color}><i className="layer-dot" style={{ background: b.color }} /> {say(b.from)} to {say(b.to)} per {unit}</li>)}
      </ul>
      <table className="qty">
        <thead><tr><th>Room</th><th className="n">In the estimate</th><th className="n">Per {unit}</th></tr></thead>
        <tbody>{[...x.parts].sort((a, b) => b.perMm2 - a.perMm2).map((p) => <tr key={p.id} data-cost-room={p.key}><td><i className="layer-dot" style={{ background: p.color }} /> {p.name}</td><td className="n">{formatMoney(p.cents)}</td><td className="n">{say(p.perMm2)}</td></tr>)}</tbody>
      </table>
      <p className="fine">What stands in a room or opens from it, with its share of finishes and wiring. {formatMoney(x.rest)} for shell, steel, foundation, machines and papers belongs to the whole home and is in no room. Work without a price is missing here too.</p>
    </div>
  );
}
