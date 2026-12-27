/**
 * Takeoff settings (T1): per project, choose the construction assembly for each slot, edit any
 * waste factor, ratio or specification (with reset to the default), and create reusable custom
 * assemblies. Custom assemblies are copied into the design (self-contained file) and can be kept
 * in a personal library in this browser.
 */
import { useMemo, useState } from 'react';
import { CONFIDENCES, TAKEOFF_UNITS, assemblySchema, type Assembly, type AssemblyLine, type ParamDef } from '@contain3r/model/v4';
import { deleteCustomAssembly, putCustomAssembly, resetTakeoffParams, setTakeoffAssembly, setTakeoffParam } from '@contain3r/editor-core';
import { NONE, SLOTS, SUBJECT_FACTS, assembliesForSlot, effectiveParams, findAssembly, slotDef, validateAssembly } from '@contain3r/engine';
import { useEditor, useStore } from './hooks';

const LIBRARY_KEY = 'contain3r-assembly-library';

export function loadLibrary(): Assembly[] {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(LIBRARY_KEY) ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((a) => assemblySchema.safeParse(a).success) as Assembly[];
  } catch {
    return [];
  }
}
export function saveToLibrary(a: Assembly) {
  const lib = loadLibrary().filter((x) => x.id !== a.id);
  lib.push(a);
  globalThis.localStorage?.setItem(LIBRARY_KEY, JSON.stringify(lib));
}
function removeFromLibrary(id: string) {
  globalThis.localStorage?.setItem(LIBRARY_KEY, JSON.stringify(loadLibrary().filter((x) => x.id !== id)));
}

const SUBJECT_LABEL: Record<string, string> = {
  container: 'Containers',
  wall: 'Interior walls',
  opening: 'Doors and windows',
  join: 'Wall removals',
  cut: 'Steel cuts (cutting and fabrication)',
  outdoor: 'Outdoor items and floor areas',
  room: 'Rooms',
  furniture: 'Kitchen and bath fixtures',
};

export function TakeoffSettingsContent() {
  const ed = useEditor();
  const s = useStore();
  const settings = s.doc.takeoff;
  const [slot, setSlot] = useState(SLOTS[1]!.slot);
  const [editing, setEditing] = useState<Assembly | null>(null);
  const [lib, setLib] = useState(loadLibrary);
  const chosenId = settings?.slots?.[slot] ?? slotDef(slot)!.default;
  const chosen = chosenId === NONE ? null : (findAssembly(chosenId, settings) ?? findAssembly(slotDef(slot)!.default)!);
  const overridden = (id: string) => Object.keys(settings?.overrides?.[id] ?? {}).length;

  if (editing) return <AssemblyEditor initial={editing} onClose={() => setEditing(null)} onSaved={() => setLib(loadLibrary())} />;

  return (
    <div className="ts-grid" id="takeoff-settings">
      <nav className="ts-slots" aria-label="Assembly slots">
        {Object.entries(SUBJECT_LABEL).map(([subj, label]) => (
          <div key={subj}>
            <div className="ts-group">{label}</div>
            {SLOTS.filter((x) => x.subject === subj).map((x) => {
              const id = settings?.slots?.[x.slot] ?? x.default;
              const a = id === NONE ? null : findAssembly(id, settings);
              return (
                <button key={x.slot} className={`ts-slot${x.slot === slot ? ' on' : ''}`} data-slot={x.slot} onClick={() => setSlot(x.slot)}>
                  {x.label}
                  {id !== x.default && <span className="tag user">changed</span>}
                  {a && overridden(a.id) > 0 && <span className="tag user">{overridden(a.id)} edited</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <section className="ts-main">
        <h3>{slotDef(slot)!.label}</h3>
        <div className="row">
          <label>
            Assembly for this project{' '}
            <select
              id="ts-assembly"
              value={chosenId}
              onChange={(e) => ed.run(setTakeoffAssembly(slot, e.target.value === slotDef(slot)!.default ? null : e.target.value))}
            >
              {assembliesForSlot(slot, settings).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                  {a.custom ? ' (custom)' : ''}
                  {a.id === slotDef(slot)!.default ? ' — default' : ''}
                </option>
              ))}
              <option value={NONE}>None — not taken off</option>
            </select>
          </label>
        </div>
        {chosen && (
          <>
            <p className="fine">
              {chosen.id} · version {chosen.version}
              {chosen.custom ? ' · custom' : ' · built-in'}. Items can use another assembly: select the item and choose it in Properties.
            </p>
            <ParamTable a={chosen} />
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn small" id="ts-reset-assembly" disabled={!overridden(chosen.id)} onClick={() => ed.run(resetTakeoffParams(chosen.id))}>
                Reset all settings of this assembly
              </button>
              <button className="btn small" id="ts-duplicate" onClick={() => setEditing(duplicate(chosen))}>
                Duplicate as custom…
              </button>
              {chosen.custom && (
                <>
                  <button className="btn small" id="ts-edit" onClick={() => setEditing(chosen)}>
                    Edit custom…
                  </button>
                  <button
                    className="btn small"
                    id="ts-save-library"
                    onClick={() => {
                      saveToLibrary(chosen);
                      setLib(loadLibrary());
                      ed.toast('Saved to your assembly library (this browser)');
                    }}
                  >
                    Save to my library
                  </button>
                  <button className="btn small danger" id="ts-delete" onClick={() => ed.run(deleteCustomAssembly(chosen.id))}>
                    Delete from project
                  </button>
                </>
              )}
            </div>
            <LinesTable a={chosen} />
          </>
        )}
        <div className="section" style={{ marginTop: 12 }}>
          <h3>My assembly library (this browser)</h3>
          {lib.filter((a) => a.slot === slot).length === 0 ? (
            <p className="fine">No saved assemblies for this slot. Duplicate one, edit it and choose “Save to my library” to reuse it in other projects.</p>
          ) : (
            <ul id="ts-library">
              {lib
                .filter((a) => a.slot === slot)
                .map((a) => (
                  <li key={a.id}>
                    {a.label} <span className="fine">v{a.version}</span>{' '}
                    <button className="btn small" onClick={() => ed.run(putCustomAssembly(a))}>
                      Add to project
                    </button>{' '}
                    <button
                      className="btn small ghost"
                      onClick={() => {
                        removeFromLibrary(a.id);
                        setLib(loadLibrary());
                      }}
                    >
                      Remove
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function ParamTable({ a }: { a: Assembly }) {
  const ed = useEditor();
  const s = useStore();
  const eff = effectiveParams(a, s.doc.takeoff?.overrides);
  return (
    <table className="qty" id="ts-params">
      <thead>
        <tr>
          <th>Setting</th>
          <th className="n">Value</th>
          <th>Unit</th>
          <th>Source</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {Object.entries(eff).map(([k, p]) => (
          <tr key={k} data-param={k} className={p.value === null ? 'ts-missing' : undefined}>
            <td>
              {p.label}
              <div className="fine">
                <code>{k}</code>
              </div>
            </td>
            <td className="n">
              <ParamInput key={`${a.id}.${k}.${p.value}`} value={p.value} onCommit={(v) => ed.run(setTakeoffParam(a.id, k, v))} label={p.label} />
            </td>
            <td>{p.unit}</td>
            <td className="fine">
              {p.value === null ? <b>Missing specification</b> : p.overridden ? `Project value (default ${p.default ?? 'not set'})` : p.source}
            </td>
            <td>
              {p.overridden && (
                <button className="btn small ghost" data-reset={k} onClick={() => ed.run(setTakeoffParam(a.id, k, null))} title="Return to the default">
                  Reset
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ParamInput({ value, onCommit, label }: { value: number | null; onCommit: (v: number) => void; label: string }) {
  const [v, setV] = useState(value === null ? '' : String(value));
  const commit = () => {
    if (v.trim() === '' || Number(v) === value) return;
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) onCommit(n);
    else setV(value === null ? '' : String(value));
  };
  return (
    <input
      className="ts-num"
      inputMode="decimal"
      aria-label={label}
      value={v}
      placeholder="enter"
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  );
}

function LinesTable({ a }: { a: Assembly }) {
  return (
    <details style={{ marginTop: 10 }}>
      <summary>Lines and formulas ({a.lines.length})</summary>
      <table className="qty">
        <tbody>
          {a.lines.map((l, i) => (
            <tr key={i}>
              <td>
                {l.label}
                <div className="fine">
                  {l.item} · {l.confidence}
                  {l.when ? ` · when ${l.when}` : ''}
                </div>
              </td>
              <td>{l.formula ? <code>{l.formula}</code> : <span className="fine">gap: {l.gap}</span>}</td>
              <td>{l.unit}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

function duplicate(a: Assembly): Assembly {
  const base = a.id.replace(/^custom\./, '');
  return {
    ...structuredClone(a),
    id: `custom.${base}-${Date.now().toString(36)}`,
    version: 1,
    label: `${a.label} (custom)`,
    custom: { createdAt: new Date().toISOString(), basedOn: `${a.id}@${a.version}` },
  };
}

/** Form editor for a custom assembly, validated live with the engine's own checks. */
function AssemblyEditor({ initial, onClose, onSaved }: { initial: Assembly; onClose: () => void; onSaved: () => void }) {
  const ed = useEditor();
  const [a, setA] = useState<Assembly>(() => structuredClone(initial));
  const errors = useMemo(() => validateAssembly(structuredClone(a)), [a]);
  const facts = SUBJECT_FACTS[a.subject];
  const set = (p: Partial<Assembly>) => setA({ ...a, ...p });
  const setParam = (k: string, p: ParamDef | null, rename?: string) => {
    const params = { ...a.params };
    delete params[k];
    if (p) params[rename ?? k] = p;
    set({ params });
  };
  const setLine = (i: number, l: Partial<AssemblyLine> | null) => {
    const lines = [...a.lines];
    if (l === null) lines.splice(i, 1);
    else lines[i] = { ...lines[i]!, ...l };
    set({ lines });
  };
  const save = (lib: boolean) => {
    const r = ed.run(putCustomAssembly(a));
    if (!r.ok) return;
    const saved = ed.store.doc.takeoff?.custom?.[a.id];
    if (lib && saved) saveToLibrary(saved);
    ed.run(setTakeoffAssembly(a.slot, a.id));
    onSaved();
    onClose();
  };
  return (
    <div id="assembly-editor">
      <div className="row">
        <label>
          Name <input value={a.label} onChange={(e) => set({ label: e.target.value })} id="ae-label" style={{ width: 360 }} />
        </label>
        <span className="fine">
          {a.id} · slot {a.slot} · {a.subject}
        </span>
      </div>
      <p className="fine">
        Facts available to formulas: {Object.entries(facts).map(([k, v]) => `${k} (${v})`).join(', ')}. Functions: ceil, floor, round, min, max, sqrt, abs.
        Leave a value empty to make it a missing specification.
      </p>
      <h4>Settings</h4>
      <table className="qty" id="ae-params">
        <tbody>
          {Object.entries(a.params).map(([k, p]) => (
            <tr key={k}>
              <td>
                <input value={k} aria-label="setting name" onChange={(e) => setParam(k, p, e.target.value)} style={{ width: 150 }} />
              </td>
              <td>
                <input
                  value={p.value ?? ''}
                  aria-label="value"
                  placeholder="missing"
                  onChange={(e) => setParam(k, { ...p, value: e.target.value === '' ? null : Number(e.target.value) })}
                  style={{ width: 70 }}
                />
              </td>
              <td>
                <input value={p.unit} aria-label="unit" onChange={(e) => setParam(k, { ...p, unit: e.target.value })} style={{ width: 70 }} />
              </td>
              <td>
                <input value={p.label} aria-label="label" onChange={(e) => setParam(k, { ...p, label: e.target.value })} style={{ width: 220 }} />
              </td>
              <td>
                <input value={p.source} aria-label="source" onChange={(e) => setParam(k, { ...p, source: e.target.value })} style={{ width: 220 }} />
              </td>
              <td>
                <button className="btn small ghost" onClick={() => setParam(k, null)}>
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn small" id="ae-add-param" onClick={() => setParam(`param${Object.keys(a.params).length + 1}`, { value: 0, unit: 'ea', label: 'New setting', source: 'user (custom assembly)' })}>
        Add setting
      </button>
      <h4>Lines</h4>
      <table className="qty" id="ae-lines">
        <tbody>
          {a.lines.map((l, i) => (
            <tr key={i} data-line={i}>
              <td>
                <input value={l.label} aria-label="line label" onChange={(e) => setLine(i, { label: e.target.value })} style={{ width: 180 }} />
                <input value={l.item} aria-label="item key" onChange={(e) => setLine(i, { item: e.target.value })} style={{ width: 180 }} className="fine" />
              </td>
              <td>
                <input
                  value={l.formula ?? ''}
                  aria-label="formula"
                  placeholder={l.gap ? 'gap (no formula)' : 'formula'}
                  onChange={(e) => setLine(i, e.target.value ? { formula: e.target.value, gap: undefined } : { formula: undefined, gap: l.gap ?? 'Missing specification.' })}
                  style={{ width: 240 }}
                />
                <input value={l.when ?? ''} aria-label="only when" placeholder="only when (optional)" onChange={(e) => setLine(i, { when: e.target.value || undefined })} style={{ width: 240 }} className="fine" />
              </td>
              <td>
                <select value={l.unit} aria-label="unit" onChange={(e) => setLine(i, { unit: e.target.value as AssemblyLine['unit'] })}>
                  {TAKEOFF_UNITS.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
                <select value={l.waste ?? ''} aria-label="waste setting" onChange={(e) => setLine(i, { waste: e.target.value || undefined })}>
                  <option value="">no waste</option>
                  {Object.keys(a.params).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </td>
              <td>
                <select value={l.confidence} aria-label="confidence" onChange={(e) => setLine(i, { confidence: e.target.value as AssemblyLine['confidence'] })}>
                  {CONFIDENCES.filter((c) => c !== 'engineer-specified').map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <select value={l.rounding} aria-label="rounding" onChange={(e) => setLine(i, { rounding: e.target.value as 'none' | 'ceil' })}>
                  <option value="ceil">round up</option>
                  <option value="none">no rounding</option>
                </select>
                {l.confidence === 'preliminary-engineering' && (
                  <input
                    value={l.engineering?.reason ?? ''}
                    aria-label="engineering reason"
                    placeholder="why an engineer must size it"
                    onChange={(e) => setLine(i, { engineering: { reason: e.target.value, checklistItem: l.engineering?.checklistItem || 'Engineering review' } })}
                  />
                )}
              </td>
              <td>
                <button className="btn small ghost" onClick={() => setLine(i, null)} aria-label="remove line">
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        className="btn small"
        id="ae-add-line"
        onClick={() => set({ lines: [...a.lines, { item: 'custom.item', label: 'New line', unit: 'ea', formula: '1', rounding: 'ceil', confidence: 'derived', trade: 'general', csi: '' }] })}
      >
        Add line
      </button>
      {errors.length > 0 ? (
        <div className="note warn" id="ae-errors" style={{ marginTop: 8 }}>
          <b>Fix before saving:</b>
          <ul>
            {errors.slice(0, 8).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="fine" id="ae-ok">
          The assembly is valid.
        </p>
      )}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn" id="ae-save" disabled={errors.length > 0} onClick={() => save(false)}>
          Save and use in this project
        </button>
        <button className="btn" id="ae-save-lib" disabled={errors.length > 0} onClick={() => save(true)}>
          Save, use and add to my library
        </button>
        <button className="btn ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Inspector section: which assembly this item uses, per slot. */
export function ItemAssemblies({ entityId, slots, id = 'item-assemblies', title = 'Construction assemblies' }: { entityId: string; slots: string[]; id?: string; title?: string }) {
  const ed = useEditor();
  const s = useStore();
  const t = s.doc.takeoff;
  if (!slots.length) return null;
  return (
    <div className="section" id={id}>
      <h2>{title}</h2>
      {slots.map((slot) => {
        const own = t?.entities?.[entityId]?.[slot];
        const project = t?.slots?.[slot] ?? slotDef(slot)!.default;
        return (
          <div key={slot} className="field">
            <label htmlFor={`ia-${entityId}-${slot}`}>{slotDef(slot)!.label}</label>
            <select id={`ia-${entityId}-${slot}`} data-slot={slot} value={own ?? ''} onChange={(e) => ed.run(setTakeoffAssembly(slot, e.target.value || null, entityId))}>
              <option value="">Project choice ({project === NONE ? 'none' : (findAssembly(project, t)?.label ?? project)})</option>
              {assembliesForSlot(slot, t).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
              <option value={NONE}>None — not taken off</option>
            </select>
          </div>
        );
      })}
    </div>
  );
}
