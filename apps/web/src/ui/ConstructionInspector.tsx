/**
 * Construction inspector (construction estimating directive §16): layers of the construction drawn
 * over the plan and the 3D view, with presets, transparency, and the materials, details and cost
 * share of the part clicked. The layers are drawn only while this panel is on screen.
 */
import { useEffect, useMemo, useState } from 'react';
import { CONSTRUCTION_LAYERS, CONSTRUCTION_LAYER_IDS, LAYER_PRESETS, constructionLayers, partCost, type ConstructionLayer, type LayerPart } from '@contain3r/engine';
import { useEstimate } from '../estimates';
import { usd } from './CostParts';
import { CostColors } from './CostColors';
import { useEditor, useUi } from './hooks';

const NONE: LayerPart[] = [];
const qty = (q: number | null) => (q === null ? '—' : q.toLocaleString('en-US', { maximumFractionDigits: 1 }));

export function InspectorSection() {
  const ed = useEditor();
  const { ui, derived } = useUi();
  const [on, setOn] = useState(false);
  const [cost, setCost] = useState(false);
  const [layers, setLayers] = useState<ReadonlySet<ConstructionLayer>>(new Set(LAYER_PRESETS.structure!.layers));
  const [opacity, setOpacity] = useState(0.5);
  const active = on || ui.inspectItem !== null;
  // the takeoff is new after every change that is not a drag in progress
  const parts = useMemo(() => (active ? constructionLayers(ed.store.doc, derived.takeoff2, derived.elevationsMm) : NONE), [active, ed, derived.takeoff2, derived.elevationsMm]);
  const shown = useMemo(() => parts.filter((p) => layers.has(p.layer)), [parts, layers]);

  useEffect(() => {
    if (!on) return;
    const live = new Set(shown.map((p) => p.id));
    ed.setUi({
      overlay: {
        parts: shown.filter((p) => p.boxes.length).map((p) => ({ id: p.id, levelId: p.levelId, color: CONSTRUCTION_LAYERS[p.layer].color, boxes: p.boxes })),
        selected: (ed.ui.overlay?.selected ?? []).filter((id) => live.has(id)),
        opacity,
      },
    });
  }, [ed, on, shown, opacity]);
  useEffect(() => {
    if (!on) return;
    return () => ed.setUi({ overlay: null });
  }, [ed, on]);

  // “Show in model” on an item of the materials list
  const item = ui.inspectItem;
  useEffect(() => {
    if (item === null) return;
    ed.setUi({ inspectItem: null });
    const records = derived.takeoff2.records.filter((r) => r.itemKey === item);
    const ids = new Set(records.map((r) => r.id));
    const mine = parts.filter((p) => p.boxes.length && p.recordIds.some((r) => ids.has(r)));
    if (!mine.length) {
      const src = [...new Set(records.flatMap((r) => r.sources.map((s) => s.entityId)))].filter((id) => ed.store.doc.entities[id]);
      if (src.length) ed.store.setSelection(src);
      else ed.toast('This item belongs to the whole project: it has no place in the model');
      return;
    }
    setLayers(new Set(mine.map((p) => p.layer)));
    setCost(false);
    setOn(true);
    ed.setUi({ overlay: { parts: [], opacity, ...ed.ui.overlay, selected: mine.map((p) => p.id) } });
    document.getElementById('construction-inspector')?.scrollIntoView({ block: 'start' });
  }, [item, ed, parts, derived.takeoff2, opacity]);

  const select = (ids: string[]) => ui.overlay && ed.setUi({ overlay: { ...ui.overlay, selected: ids } });
  const chosen = shown.filter((p) => ui.overlay?.selected.includes(p.id));
  const unplaced = shown.filter((p) => !p.boxes.length);
  const count = new Map<ConstructionLayer, number>();
  for (const p of parts) count.set(p.layer, (count.get(p.layer) ?? 0) + 1);
  const same = (l: readonly ConstructionLayer[]) => l.length === layers.size && l.every((x) => layers.has(x));

  return (
    <div className="section" id="construction-inspector">
      <h2>Construction inspector</h2>
      <label className="check">
        <input type="checkbox" id="inspect-on" checked={on} onChange={(e) => { setCost(false); setOn(e.target.checked); }} /> Show construction layers on the plan and in 3D
      </label>
      <label className="check">
        <input type="checkbox" id="cost-colors-on" checked={cost} onChange={(e) => { setOn(false); setCost(e.target.checked); }} /> Color the rooms by what they cost
      </label>
      {cost && !on && <CostColors />}
      {on && (
        <>
          <div className="layer-presets" role="group" aria-label="Presets">
            {Object.entries(LAYER_PRESETS).map(([k, p]) => (
              <button key={k} className="btn" data-preset={k} aria-pressed={same(p.layers)} onClick={() => setLayers(new Set(p.layers))}>
                {p.label}
              </button>
            ))}
          </div>
          <details id="layer-options">
            <summary>Layers and transparency</summary>
            {CONSTRUCTION_LAYER_IDS.map((l) => (
              <label key={l} className="check" data-layer={l}>
                <input
                  type="checkbox"
                  checked={layers.has(l)}
                  onChange={(e) => {
                    const n = new Set(layers);
                    if (e.target.checked) n.add(l);
                    else n.delete(l);
                    setLayers(n);
                  }}
                />
                <i className="layer-dot" style={{ background: CONSTRUCTION_LAYERS[l].color }} /> {CONSTRUCTION_LAYERS[l].label} <span className="fine">{count.get(l) ?? 0}</span>
              </label>
            ))}
            <label>
              Opacity{' '}
              <input type="range" id="layer-opacity" min={0.1} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
            </label>
            <label className="check">
              <input type="checkbox" id="layer-explode" checked={ui.settings.view3d.explode} onChange={(e) => ed.setSettings({ view3d: { ...ui.settings.view3d, explode: e.target.checked } })} /> Pull the floors apart in 3D
            </label>
            <p className="fine">For a cross-section use Section in the 3D view: it cuts the layers too.</p>
          </details>
          {!shown.length && <p className="fine">Nothing in these layers yet.</p>}
          {!chosen.length && shown.length > 0 && <p className="fine">Click a coloured part to see its materials, details and cost. The shapes mark places; they are not member sizes.</p>}
          {chosen.length > 1 && (
            <p data-role="many">
              {chosen.length} parts selected.{' '}
              <button className="linklike" onClick={() => select([])}>
                Clear
              </button>
            </p>
          )}
          {chosen.slice(0, 1).map((p) => (
            <Part key={p.id} p={p} />
          ))}
          {unplaced.length > 0 && (
            <>
              <h3>Without a place on the drawing</h3>
              <ul className="checklist">
                {unplaced.map((p) => (
                  <li key={p.id}>
                    <button className="linklike" onClick={() => select([p.id])}>
                      {p.label}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Part({ p }: { p: LayerPart }) {
  const { derived } = useUi();
  const { est } = useEstimate();
  const c = useMemo(() => partCost(p, derived.takeoff2, est), [p, derived.takeoff2, est]);
  return (
    <div className="layer-part" data-part={p.id}>
      <h3>{p.label}</h3>
      <p className="fine">
        <i className="layer-dot" style={{ background: CONSTRUCTION_LAYERS[p.layer].color }} /> {CONSTRUCTION_LAYERS[p.layer].label}
      </p>
      {p.details.map((d) => (
        <p key={d}>{d}</p>
      ))}
      {c.items.length ? (
        <>
          <table className="qty">
            <thead>
              <tr>
                <th>Material or work</th>
                <th className="n">Qty</th>
                <th>Unit</th>
                <th className="n">Cost</th>
              </tr>
            </thead>
            <tbody>
              {c.items.map((i) => (
                <tr key={i.itemKey} data-item={i.itemKey}>
                  <td>{i.label}</td>
                  <td className="n">{qty(i.quantity)}</td>
                  <td>{i.unit}</td>
                  <td className="n">{i.cents === null ? '—' : usd(i.cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p data-role="part-cost">
            Estimated installed cost: <b>{c.cents ? usd(c.cents) : 'no price yet'}</b>
            {c.cents > 0 && c.unpriced > 0 && <span className="fine"> without {c.unpriced} unpriced item{c.unpriced === 1 ? '' : 's'}</span>}
          </p>
          <p className="fine">Quantities before waste. The cost is this part’s share of each item’s cost in the estimate.</p>
        </>
      ) : (
        <p className="fine">No quantity is measured for this part.</p>
      )}
    </div>
  );
}
