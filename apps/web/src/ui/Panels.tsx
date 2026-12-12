import { useState } from 'react';
import { ALLOWANCE_DISCLAIMER, SPACE_USES, formatArea, formatLength, type SpaceUse } from '@contain3r/model/v4';
import { addLevel, deleteLevel, moveLevel, renameLevel, setSpaceTag } from '@contain3r/editor-core';
import { focusItem } from '../actions';
import { money } from '../export';
import { Icon } from './Icons';
import { useEditor, usePlan, useStore, useUi } from './hooks';

export function LevelsPanel() {
  const ed = useEditor();
  const s = useStore();
  const { derived } = useUi();
  const [editing, setEditing] = useState<string | null>(null);
  const doc = s.doc;
  return (
    <div className="section levels" id="levels-pane">
      <h2>Levels (top to bottom)</h2>
      <ol aria-label="Levels">
        {doc.levels.map((l, i) => {
          const sum = derived.takeoff.levels[i];
          return (
            <li key={l.id} className={l.id === s.activeLevelId ? 'active' : ''} data-level={i}>
              {editing === l.id ? (
                <input
                  className="input"
                  aria-label="Level name"
                  autoFocus
                  defaultValue={l.name}
                  maxLength={120}
                  onBlur={(e) => {
                    ed.run(renameLevel(l.id, e.target.value));
                    setEditing(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') setEditing(null);
                    e.stopPropagation();
                  }}
                />
              ) : (
                <button className="lv-name" aria-current={l.id === s.activeLevelId ? 'true' : undefined} onClick={() => ed.store.setActiveLevel(l.id)} onDoubleClick={() => setEditing(l.id)}>
                  <b>{l.name}</b>
                  <div className="fine">
                    floor at {formatLength(derived.elevationsMm[i] ?? 0, doc.units)} · {sum?.containers ?? 0} containers · {formatArea(sum?.footprintMm2 ?? 0, doc.units)}
                  </div>
                </button>
              )}
              <button className="btn ghost icon small" aria-label={`Rename ${l.name}`} onClick={() => setEditing(l.id)}>
                ✎
              </button>
              <button className="btn ghost icon small" aria-label={`Move ${l.name} up`} disabled={i === doc.levels.length - 1} onClick={() => ed.run(moveLevel(l.id, 1))}>
                <Icon name="up" />
              </button>
              <button className="btn ghost icon small" aria-label={`Move ${l.name} down`} disabled={i === 0} onClick={() => ed.run(moveLevel(l.id, -1))}>
                <Icon name="down" />
              </button>
              <button
                className="btn ghost icon small danger"
                aria-label={`Delete ${l.name}`}
                disabled={doc.levels.length === 1}
                onClick={() => {
                  const n = Object.values(doc.entities).filter((e) => e.levelId === l.id).length;
                  if (!n || window.confirm(`Delete "${l.name}" and its ${n} items? You can undo this.`)) ed.run(deleteLevel(l.id));
                }}
              >
                <Icon name="trash" />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="row" style={{ marginTop: 8 }}>
        <button
          className="btn small"
          id="btn-add-level"
          onClick={() => {
            if (ed.run(addLevel()).ok) ed.store.setActiveLevel(ed.store.doc.levels.at(-1)!.id);
          }}
        >
          <Icon name="plus" /> Add level
        </button>
        <label className="fine" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
          <input type="checkbox" checked={ed.ui.settings.showUnderlay} onChange={(e) => ed.setSettings({ showUnderlay: e.target.checked })} /> Show level below
        </label>
      </div>
      <p className="fine">Each level sits on the tallest container of the level below. Double-click a level to rename it.</p>
    </div>
  );
}

export function SpacesPanel() {
  const ed = useEditor();
  const plan = usePlan();
  const s = useStore();
  const { derived } = useUi();
  const doc = s.doc;
  const spaces = derived.spaces.filter((sp) => sp.levelId === s.activeLevelId);
  return (
    <div className="section" id="spaces-pane">
      <h2>Spaces on {doc.levels.find((l) => l.id === s.activeLevelId)?.name}</h2>
      {!spaces.length && <p className="fine">No containers on this level yet.</p>}
      <table className="qty">
        <thead>
          <tr>
            <th>Space</th>
            <th>Use</th>
            <th className="n">Gross</th>
            <th className="n">Net*</th>
          </tr>
        </thead>
        <tbody>
          {spaces.map((sp) => (
            <tr key={sp.key}>
              <td>
                <button className="btn ghost small" onClick={() => focusItem(ed, plan.current, sp.containerIds)} title="Select on plan">
                  {sp.tag.name || `${sp.containerIds.length} box${sp.containerIds.length > 1 ? 'es' : ''}`}
                </button>
              </td>
              <td>
                <select aria-label="Space use" value={sp.tag.use} onChange={(e) => ed.run(setSpaceTag(sp.key, { ...sp.tag, use: e.target.value as SpaceUse }))} className="input">
                  {SPACE_USES.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </td>
              <td className="n">{formatArea(sp.grossAreaMm2, doc.units)}</td>
              <td className="n">{formatArea(sp.netAreaMm2, doc.units)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fine">
        A space is a container, or containers combined by removing a shared wall. Gross = external footprint. *Net uses typical
        published interior sizes (unverified; varies by manufacturer). Interior walls do not split spaces yet.
      </p>
    </div>
  );
}

export function QuantitiesPanel() {
  const ed = useEditor();
  const { derived } = useUi();
  const s = useStore();
  const t = derived.takeoff;
  const units = s.doc.units;
  const fmt = (q: number, unit: string) => (unit === 'ea' ? String(Math.round(q)) : q.toLocaleString('en-US', { maximumFractionDigits: 1 }));
  return (
    <div id="qty-pane">
      <div className="section">
        <h2>Quantities (from the design)</h2>
        <table className="qty" id="qty-table">
          <thead>
            <tr>
              <th>Item</th>
              <th className="n">Qty</th>
              <th>Unit</th>
            </tr>
          </thead>
          <tbody>
            {t.lines.map((l) => (
              <tr key={l.key} data-key={l.key}>
                <td>
                  {l.label} {l.class === 'preliminary-engineering' && <span className="tag eng">engineering</span>}
                </td>
                <td className="n">{fmt(l.quantity, l.unit)}</td>
                <td>{l.unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="fine">
          Recalculated on every change ({derived.recalcMs.toFixed(1)} ms). Interior wall total {formatLength(t.totals.wallLengthMm, units)}. Full
          material takeoff arrives in Phase 5.
        </p>
      </div>
      <div className="section">
        <h2>Placeholder allowances</h2>
        <div className="note warn" id="allowance-notice">
          <b>Not an estimate or a quote.</b> {ALLOWANCE_DISCLAIMER}
        </div>
        <table className="qty" style={{ marginTop: 8 }} id="allowance-table">
          <tbody>
            {t.allowances.lines.map((a) => (
              <tr key={a.key}>
                <td>
                  {a.label} {a.source === 'user' && <span className="tag user">user</span>}
                </td>
                <td className="n">{money(a.amountCents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Allowance total (unsourced)</td>
              <td className="n" id="allowance-total">
                {money(t.allowances.totalCents)}
              </td>
            </tr>
          </tfoot>
        </table>
        {t.allowances.unpriced.length > 0 && (
          <div className="note" style={{ marginTop: 8 }} id="unpriced">
            <b>No price</b> (no placeholder exists — get quotes): {t.allowances.unpriced.map((u) => `${u.label} × ${fmt(u.quantity, u.unit)}`).join('; ')}
          </div>
        )}
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn small" onClick={() => ed.setUi({ modal: 'allowances' })} id="btn-edit-allowances">
            Edit allowances…
          </button>
        </div>
      </div>
    </div>
  );
}

export function ChecksPanel() {
  const ed = useEditor();
  const plan = usePlan();
  const { derived } = useUi();
  const s = useStore();
  const lv = new Map(s.doc.levels.map((l) => [l.id, l.name]));
  return (
    <div className="section" id="checks-pane">
      <h2>Design checks</h2>
      {!derived.warnings.length && <p className="fine">No overlaps, unsupported corners or wall removals found.</p>}
      <ul className="warn-list">
        {derived.warnings.map((w, i) => (
          <li key={i}>
            <button className={`warn-item ${w.severity}`} onClick={() => focusItem(ed, plan.current, w.ids)}>
              <span className="tag">{lv.get(w.levelId)}</span> {w.message} {w.engineering && <span className="tag eng">engineering</span>}
            </button>
          </li>
        ))}
      </ul>
      <p className="fine">Geometric screening only — not a structural analysis, code review or permit approval.</p>
    </div>
  );
}
