import { ScenePanel } from './ScenePanel';
import { useEffect, useState } from 'react';
import {
  CONTAINER_SPECS,
  DEVICE_DEFS,
  DEVICE_TYPES,
  FURNITURE_DEFS,
  OPENING_DEFS,
  OUTDOOR_DEFS,
  SPEC_IDS,
  WALL_DEFS,
  containerDims,
  containerLabel,
  formatArea,
  formatFtIn,
  formatLength,
  parseLength,
  sideLengthMm,
  stairRisers,
  DOOR_COLORS,
  DOOR_FINISHES,
  DOOR_OPERATION_LABELS,
  DOOR_STYLES,
  bifoldPanelCount,
  resolveDoor,
  type ContainerEntity,
  type Design,
  type Entity,
  type JoinEntity,
  type JoinRemoval,
  type Side,
} from '@contain3r/model/v4';
import { STAIR_SHAPES, containerRect, entityRect, joinCut, openingHost, sharedFace, stairOptions, supportCheck, wallLength } from '@contain3r/geometry';
import { addWallRemoval, clearProductSelection, expandGroups, finishSurfacesOf, lockEntities, moveEntities, moveToLevel, selectProduct, setFinish,
  setFinishOnAll, setProps, setSiteGround, setUnits } from '@contain3r/editor-core';
import { SIDES, selectionStatuses } from '@contain3r/engine';
import { LEVEL_LABEL, categoryPaths } from '@contain3r/catalog';
import { ClearSizes } from './ClearSizes';
import { PackedField } from './PackedField';
import { CatalogPicker } from './CatalogPicker';
import { MaterialBrowser, swatchStyle } from './MaterialBrowser';
import { ItemAssemblies } from './TakeoffSettings';
import { slotsForEntity as slotsFor } from '@contain3r/engine';
import { useApi } from './api';
import { FINISHES, FINISH_SURFACE_LABELS, EXTERIOR_LOOKS,
  PAINT_COLORS, SITE_GROUND_FINISHES, type SiteGroundFinish, finishColor, finishesFor, newId, type FinishChoice, type FinishId, type FinishSurface, type Finishes } from '@contain3r/model/v4';
import {
  alignSelection,
  combineSelection,
  deleteSelection,
  distributeSelection,
  duplicateSelection,
  groupSelection,
  mirrorSelection,
  rotateSelection,
  separateSelection,
  stackSelection,
  ungroupSelection,
} from '../actions';
import { Icon } from './Icons';
import { useEditor, useStore, useUi } from './hooks';
import { goToSection } from './goto';

/** A length field that accepts feet-inches or metric input and commits on Enter/blur. */
export function LengthInput({ id, label, mm, units, onCommit, min, max }: { id: string; label: string; mm: number; units: 'imperial' | 'metric'; onCommit: (mm: number) => boolean; min?: number; max?: number }) {
  const fmt = (v: number) => (units === 'metric' ? String(Math.round(v * 10) / 10) : formatFtIn(v));
  const [text, setText] = useState(fmt(mm));
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setText(fmt(mm));
    setBad(false);
  }, [mm, units]);
  const commit = () => {
    const v = parseLength(text, units === 'metric' ? 'mm' : 'ft');
    if (v === null || (min !== undefined && v < min) || (max !== undefined && v > max)) {
      setBad(true);
      return;
    }
    if (Math.abs(v - mm) < 1e-6) {
      setText(fmt(mm));
      setBad(false);
      return;
    }
    const ok = onCommit(v);
    setBad(!ok);
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={text}
        inputMode="text"
        aria-invalid={bad}
        aria-describedby={bad ? `${id}-err` : undefined}
        onChange={(e) => {
          setText(e.target.value);
          setBad(false);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') {
            setText(fmt(mm));
            setBad(false);
          }
          e.stopPropagation();
        }}
      />
      {bad && (
        <span id={`${id}-err`} className="fine" style={{ gridColumn: 2, color: 'var(--bad)' }}>
          {units === 'metric' ? 'e.g. 2438 or 2.438 m' : `e.g. 12'6" or 3810mm`}
        </span>
      )}
    </div>
  );
}

function Select<T extends string | number>({ id, label, value, options, onChange }: { id: string; label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={String(value)} onChange={(e) => onChange((typeof value === 'number' ? Number(e.target.value) : e.target.value) as T)}>
        {options.map(([v, l]) => (
          <option key={String(v)} value={String(v)}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}

const ROTS: [number, string][] = [
  [0, '0°'],
  [90, '90°'],
  [180, '180°'],
  [270, '270°'],
];

function Actions({ ids, doc }: { ids: string[]; doc: Design }) {
  const ed = useEditor();
  const conts = ids.filter((id) => doc.entities[id]?.kind === 'container');
  const lockable = ids.filter((id) => doc.entities[id] && doc.entities[id]!.kind !== 'join');
  const held = lockable.filter((id) => doc.entities[id]!.locked).length;
  const grouped = ids.some((id) => doc.entities[id]?.groupId);
  const joined = Object.values(doc.entities).some((e) => e.kind === 'join' && (ids.includes(e.a) || ids.includes(e.b)));
  return (
    <div className="section">
      <h2>Actions</h2>
      {lockable.length > 0 && (
        <div className="field" title="A locked item is not moved, turned or deleted, by hand or by Auto-Correct.">
          <label htmlFor="prop-lock">{lockable.length > 1 ? 'All locked' : 'Locked'}</label>
          <input
            id="prop-lock"
            type="checkbox"
            checked={held === lockable.length}
            ref={(el) => {
              if (el) el.indeterminate = held > 0 && held < lockable.length;
            }}
            onChange={(e) => ed.run(lockEntities(lockable, e.target.checked))}
            style={{ width: 'auto' }}
          />
        </div>
      )}
      <div className="row">
        <button className="btn small" onClick={() => rotateSelection(ed)} id="act-rotate">
          <Icon name="rotate" /> Rotate <span className="kbd">R</span>
        </button>
        <button
          className="btn small"
          onClick={(e) => mirrorSelection(ed, e.shiftKey)}
          id="act-mirror"
          title="Mirror left to right, with everything inside (with Shift: top to bottom)"
        >
          <Icon name="mirror" /> Mirror <span className="kbd">M</span>
        </button>
        <button className="btn small" onClick={() => duplicateSelection(ed)} id="act-duplicate">
          <Icon name="copy" /> Duplicate <span className="kbd">D</span>
        </button>
        {conts.length > 0 && (
          <button className="btn small" onClick={() => stackSelection(ed)} id="act-stack">
            <Icon name="stack" /> Stack above
          </button>
        )}
        {conts.length === 2 && (
          <button className="btn small" onClick={() => combineSelection(ed)} id="act-combine">
            <Icon name="combine" /> Combine
          </button>
        )}
        {joined && (
          <button className="btn small" onClick={() => separateSelection(ed)} id="act-separate">
            Separate
          </button>
        )}
        {ids.length > 1 && (
          <button className="btn small" onClick={() => groupSelection(ed)} id="act-group">
            <Icon name="group" /> Group
          </button>
        )}
        {grouped && (
          <button className="btn small" onClick={() => ungroupSelection(ed)} id="act-ungroup">
            Ungroup
          </button>
        )}
        {ids.some((id) => ['furniture', 'container'].includes(doc.entities[id]!.kind)) && (
          <button className="btn small" id="act-redesign" title="Other layouts of the room or rooms this stands in; chosen in the Checks tab" onClick={() => document.getElementById('rtab-checks')?.click()}>
            Redesign this area…
          </button>
        )}
        <button className="btn small danger" onClick={() => deleteSelection(ed)} id="act-delete">
          <Icon name="trash" /> Delete
        </button>
      </div>
      <h2 style={{ marginTop: 10 }}>Move by (offset)</h2>
      <MoveBy ids={ids} />
      {ids.length > 1 && (
        <>
          <h2 style={{ marginTop: 10 }}>Align and distribute</h2>
          <div className="row">
            {(
              [
                ['left', 'Left'],
                ['hcenter', 'Centre'],
                ['right', 'Right'],
                ['top', 'Top'],
                ['vcenter', 'Middle'],
                ['bottom', 'Bottom'],
              ] as const
            ).map(([m, l]) => (
              <button key={m} className="btn small" onClick={() => alignSelection(ed, m)} id={`act-align-${m}`}>
                {l}
              </button>
            ))}
            <button className="btn small" onClick={() => distributeSelection(ed, 'h')} id="act-dist-h">
              Space ↔
            </button>
            <button className="btn small" onClick={() => distributeSelection(ed, 'v')} id="act-dist-v">
              Space ↕
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Edit the left/top edge of an item's footprint (moves it). */
function EdgeFields({ e, doc }: { e: Entity; doc: Design }) {
  const ed = useEditor();
  const r = entityRect(doc, e);
  if (!r) return null;
  const u = doc.units;
  return (
    <>
      <LengthInput id="prop-x" label="X (left edge)" mm={r.minX} units={u} onCommit={(v) => ed.run(moveEntities([e.id], v - r.minX, 0, 'Move')).ok} />
      <LengthInput id="prop-y" label="Y (top edge)" mm={r.minY} units={u} onCommit={(v) => ed.run(moveEntities([e.id], 0, v - r.minY, 'Move')).ok} />
    </>
  );
}

function LevelSelect({ e, doc }: { e: Entity; doc: Design }) {
  const ed = useEditor();
  return (
    <Select
      id="prop-level"
      label="Level"
      value={e.levelId}
      options={doc.levels.map((l) => [l.id, l.name])}
      onChange={(v) => {
        if (ed.run(moveToLevel([e.id], v)).ok) {
          ed.store.setActiveLevel(v);
          ed.store.setSelection([e.id]);
        }
      }}
    />
  );
}

/**
 * Finishes of an item's surfaces (realistic-renderer directive §4, §9): pick a material per
 * surface and, for paintable ones, a colour. The 3D view updates at once; undoable. A finish is a
 * selection for drawing and schedules, not a product or price.
 */
function FinishFields({ e }: { e: Entity }) {
  const ed = useEditor();
  const [browse, setBrowse] = useState<FinishSurface | null>(null);
  useEffect(() => setBrowse(null), [e.id]);
  const surfaces = finishSurfacesOf(e);
  if (!surfaces.length) return null;
  const fin = ('finishes' in e ? e.finishes : undefined) as Finishes | undefined;
  const run = (surface: FinishSurface, choice: FinishChoice | null) => ed.run(setFinish(e.id, surface, choice)).ok;
  return (
    <div className="section" id="finishes">
      <h2>Finishes</h2>
      {surfaces.map((sf) => {
        const cur = fin?.[sf];
        const def = cur ? FINISHES[cur.id] : null;
        return (
          <div className="field" key={sf}>
            <label htmlFor={`finish-${sf}`}>{FINISH_SURFACE_LABELS[sf]}</label>
            <div className="row finish-row" style={{ gap: 4 }}>
              <select id={`finish-${sf}`} value={cur?.id ?? ''} onChange={(ev) => run(sf, ev.target.value ? { id: ev.target.value as FinishId } : null)}>
                <option value="">Default</option>
                {finishesFor(sf).map((id) => (
                  <option key={id} value={id}>
                    {FINISHES[id].label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn small icon mb-open"
                id={`finish-${sf}-browse`}
                aria-expanded={browse === sf}
                aria-controls={`finish-${sf}-browser`}
                title={`Browse ${FINISH_SURFACE_LABELS[sf].toLowerCase()} materials with swatches`}
                onClick={() => setBrowse(browse === sf ? null : sf)}
              >
                <span className={`mb-swatch-sm${cur ? '' : ' mb-default'}`} style={cur ? swatchStyle(cur) : undefined} aria-hidden="true" />
                <span className="sr-only">Browse materials</span>
              </button>
              {cur && def?.paintable && (
                <input
                  type="color"
                  id={`finish-${sf}-color`}
                  aria-label={`${FINISH_SURFACE_LABELS[sf]} colour`}
                  value={finishColor(cur) ?? '#ffffff'}
                  onChange={(ev) => run(sf, { id: cur.id, color: ev.target.value })}
                  style={{ width: 36, padding: 0 }}
                />
              )}
            </div>
            {cur && def?.paintable && (
              <div className="paint-palette" role="group" aria-label={`${FINISH_SURFACE_LABELS[sf]}: quick colours`}>
                {PAINT_COLORS.map(([c, name]) => (
                  <button
                    key={c}
                    type="button"
                    className={`paint-chip${finishColor(cur)?.toLowerCase() === c ? ' on' : ''}`}
                    style={{ background: c }}
                    title={name}
                    aria-label={name}
                    aria-pressed={finishColor(cur)?.toLowerCase() === c}
                    onClick={() => run(sf, { id: cur.id, color: c })}
                  />
                ))}
              </div>
            )}
            {sf === 'exterior' && e.kind === 'container' && (
              <div className="ext-look">
                <select id="finish-look" aria-label="Exterior look" value={EXTERIOR_LOOKS.findIndex(([, l]) => l.id === cur?.id && (l.color ?? '') === (cur?.color ?? ''))} onChange={(ev) => run(sf, EXTERIOR_LOOKS[Number(ev.target.value)]![1])}>
                  <option value={-1} disabled>
                    Ready-made looks…
                  </option>
                  {EXTERIOR_LOOKS.map(([name], i) => (
                    <option key={name} value={i}>
                      {name}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn small" id="finish-all" title="Give every container this exterior (one undo step)" onClick={() => ed.run(setFinishOnAll(sf, cur ?? null))}>
                  Use on all
                </button>
              </div>
            )}
            {browse === sf && (
              <MaterialBrowser
                surface={sf}
                current={cur}
                onPick={(c) => run(sf, c)}
                onClose={() => {
                  setBrowse(null);
                  document.getElementById(`finish-${sf}-browse`)?.focus();
                }}
              />
            )}
          </div>
        );
      })}
      <p className="fine">
        Finishes change how the design is drawn and listed. The floor finish also chooses the floor takeoff (vinyl plank, laminate, hardwood, tile, carpet…), each type its own priced line;
        a room can have its own floor (Rooms panel). Other finishes do not change quantities or prices.
      </p>
    </div>
  );
}

function ContainerProps({ c, doc }: { c: ContainerEntity; doc: Design }) {
  const ed = useEditor();
  const { derived } = useUi();
  const u = doc.units;
  const d = containerDims(c);
  const spec = c.spec === 'custom' ? null : CONTAINER_SPECS[c.spec];
  const support = supportCheck(doc, ed.index).find((x) => x.id === c.id);
  const joins = Object.values(doc.entities).filter((x) => x.kind === 'join' && (x.a === c.id || x.b === c.id));
  const set = (p: Record<string, unknown>, label?: string) => ed.run(setProps(c.id, p, label)).ok;
  const r = containerRect(c);
  return (
    <>
      <div className="section">
        <h2>Container</h2>
        <div className="field">
          <label htmlFor="prop-label">Label</label>
          <input id="prop-label" key={c.id} defaultValue={c.label ?? ''} placeholder={containerLabel({ ...c, label: undefined })} maxLength={120} onBlur={(e) => (e.target.value.trim() !== (c.label ?? '') ? set({ label: e.target.value }, 'Rename container') : undefined)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        </div>
        <Select id="prop-spec" label="Size" value={c.spec} options={[...SPEC_IDS.map((s) => [s, CONTAINER_SPECS[s].label] as [string, string]), ['custom', 'Custom…']]} onChange={(v) => set({ spec: v }, 'Change container size')} />
        {c.spec === 'custom' && (
          <>
            <LengthInput id="prop-len" label="Length" mm={d.lengthMm} units={u} min={1000} max={20000} onCommit={(v) => set({ custom: { ...d, lengthMm: v } }, 'Resize container')} />
            <LengthInput id="prop-wid" label="Width" mm={d.widthMm} units={u} min={1000} max={4000} onCommit={(v) => set({ custom: { ...d, widthMm: v } }, 'Resize container')} />
            <LengthInput id="prop-hgt" label="Height" mm={d.heightMm} units={u} min={1500} max={4000} onCommit={(v) => set({ custom: { ...d, heightMm: v } }, 'Resize container')} />
          </>
        )}
        <EdgeFields e={c} doc={doc} />
        <Select id="prop-rot" label="Rotation" value={c.rot} options={ROTS} onChange={(v) => set({ rot: v }, 'Rotate')} />
        <LevelSelect e={c} doc={doc} />
      </div>
      <div className="section">
        <h2>Dimensions</h2>
        <div className="kv">
          <span>External L × W × H</span>
          <b>
            {formatLength(d.lengthMm, u)} × {formatLength(d.widthMm, u)} × {formatLength(d.heightMm, u)}
          </b>
        </div>
        <div className="kv">
          <span>Footprint</span>
          <b>{formatArea((r.maxX - r.minX) * (r.maxY - r.minY), u)}</b>
        </div>
        {spec && (
          <>
            <div className="kv">
              <span>Interior L × W × H</span>
              <b>
                {formatLength(spec.interior.lengthMm, u)} × {formatLength(spec.interior.widthMm, u)} × {formatLength(spec.interior.heightMm, u)}
              </b>
            </div>
            <p className="fine">
              External: {spec.external.source}. Interior: <span className="tag">typical · unverified</span> {spec.interior.source}.
            </p>
          </>
        )}
        {!spec && <p className="fine">Custom dimensions are user-entered.</p>}
      </div>
      <div className="section">
        <h2>Structure (preliminary screen)</h2>
        {support && (
          <div className={`note ${support.status === 'unsupported' || support.status === 'bearing-needs-engineering' ? 'warn' : ''}`} id="prop-support">
            {support.status === 'ground' && 'On the ground level. Foundation and anchorage need engineering.'}
            {support.status === 'castings' && 'All four corner castings sit on castings of the level below.'}
            {support.status === 'bearing-needs-engineering' && 'Corners bear on the roof of the box below, not on castings. Needs structural engineering.'}
            {support.status === 'unsupported' && 'Some corners have nothing below them (cantilever). Needs structural engineering.'}
          </div>
        )}
        <button className="btn" id="btn-cut-container" onClick={() => ed.setTool({ kind: 'cut' })}>Cut out part of a wall…</button>
        {joins.map((j) => (j.kind === 'join' ? <JoinRemovalEditor key={j.id} j={j} c={c} doc={doc} /> : null))}
        {derived.errorIds.has(c.id) && <div className="note bad" style={{ marginTop: 6 }}>Overlaps another container.</div>}
      </div>
    </>
  );
}

/**
 * A wall removal between two combined containers (construction estimating directive 2026-12-18
 * §2): the whole shared wall, or a partial opening through both walls with its offset along the
 * shared wall, width, sill and head. One undoable edit each; the takeoff, 3D, plan, rooms and
 * walkthrough follow. Always preliminary engineering.
 */
function JoinRemovalEditor({ j, c, doc }: { j: JoinEntity; c: ContainerEntity; doc: Design }) {
  const ed = useEditor();
  const u = doc.units;
  const other = doc.entities[j.a === c.id ? j.b : j.a];
  const a = doc.entities[j.a];
  const b = doc.entities[j.b];
  const cut = a?.kind === 'container' && b?.kind === 'container' ? joinCut(a, b, j) : null;
  const faceLen = a?.kind === 'container' && b?.kind === 'container' ? (sharedFace(containerRect(a), containerRect(b))?.length ?? 0) : 0;
  const H = Math.min(...[a, b].map((x) => (x?.kind === 'container' ? containerDims(x).heightMm - 300 : 2400)));
  const set = (removal: JoinRemoval | null, label: string) => ed.run(setProps(j.id, { removal }, label)).ok;
  const r = j.removal;
  // a new opening is centred on the shared wall, clear of the corner posts (a cut into them is flagged)
  const w0 = Math.min(Math.max(0, faceLen - 400), 3658);
  const patch = (p: Partial<JoinRemoval>) => set({ ...(r ?? { offsetMm: Math.round((faceLen - w0) / 2), widthMm: w0, sillMm: 0, headMm: Math.min(H, 2438) }), ...p }, 'Edit wall removal');
  return (
    <div className={`note ${cut ? 'warn' : 'bad'}`} data-join={j.id} style={{ marginTop: 6 }}>
      Combined with {other?.kind === 'container' ? containerLabel(other) : 'a container'}: {r ? 'part of the shared wall removed' : 'shared wall removed'}. <span className="tag eng">preliminary-engineering</span>
      <div className="row" style={{ marginTop: 4 }} role="radiogroup" aria-label="Wall removal">
        <label className="check">
          <input type="radio" name={`rm-${j.id}`} data-role="removal-full" checked={!r} onChange={() => set(null, 'Remove the whole shared wall')} /> Whole shared wall
        </label>
        <label className="check">
          <input type="radio" name={`rm-${j.id}`} data-role="removal-partial" checked={!!r} onChange={() => patch({})} /> Opening through both walls
        </label>
      </div>
      {r && (
        <div data-role="removal-fields">
          <LengthInput id={`rm-offset-${j.id}`} label="From the start of the shared wall" mm={r.offsetMm} units={u} min={0} onCommit={(v) => patch({ offsetMm: v })} />
          <LengthInput id={`rm-width-${j.id}`} label="Width" mm={r.widthMm} units={u} min={1} onCommit={(v) => patch({ widthMm: v })} />
          <LengthInput id={`rm-sill-${j.id}`} label="Bottom above the floor" mm={r.sillMm} units={u} min={0} onCommit={(v) => patch({ sillMm: v })} />
          <LengthInput id={`rm-head-${j.id}`} label="Top above the floor" mm={r.headMm} units={u} min={1} onCommit={(v) => patch({ headMm: v })} />
          <div className="fine">Shared wall: {formatLength(faceLen, u)} long. The same opening is cut through both steel walls.</div>
          <button className="btn" data-role="removal-add" title="Cut another opening through the same shared wall, in its largest free part (the wall between the openings is kept)" onClick={() => ed.run(addWallRemoval(j.id))}>
            Add another opening in this wall
          </button>
        </div>
      )}
      {!cut && <div className="fine" data-role="removal-problem">The removal does not lie on the shared wall: check its position, or move the containers back together.</div>}
      <ItemAssemblies entityId={j.id} slots={['cut.method']} id={`cut-method-${j.id}`} title="Cutting" />
    </div>
  );
}

/**
 * Product chosen for an opening (C2). With no supplier or catalog server connected, products are
 * entered from the manufacturer's data sheet: saved as user-entered data with that document as
 * the source. Never resizes the opening: the fit check reports mismatches and the user decides.
 */
function ProductSection({ e, doc }: { e: Extract<Entity, { kind: 'opening' }>; doc: Design }) {
  const ed = useEditor();
  const kind = OPENING_DEFS[e.type].kind;
  const sel = Object.values(doc.selections ?? {}).find((x) => x.entityId === e.id);
  const status = sel ? selectionStatuses({ ...doc, selections: { [sel.id]: sel } })[0] : undefined;
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const api = useApi();
  const [share, setShare] = useState(true);
  const [f, setF] = useState({ category: '', manufacturer: '', model: '', name: '', source: '', w: '', h: '' });
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    setOpen(false);
    setPicking(false);
    setErr('');
    setNote('');
  }, [e.id]);
  const cats = categoryPaths().filter((c) => c.startsWith(kind === 'door' ? 'doors/' : 'windows/'));
  const bare = doc.units === 'metric' ? 'mm' : 'in';
  const save = async () => {
    const w = f.w.trim() ? parseLength(f.w, bare) : null;
    const h = f.h.trim() ? parseLength(f.h, bare) : null;
    if (!f.manufacturer.trim() || !f.name.trim() || !f.source.trim()) return setErr('Manufacturer, product name and source document are required.');
    if ((f.w.trim() && !w) || (f.h.trim() && !h) || (!w !== !h)) return setErr('Enter both rough-opening sizes as printed, or leave both empty.');
    // shared catalog first (signed in), so the design links to the catalog record; the values and
    // their source are exactly what was typed, at "user" level
    let productId = `user-${newId()}`;
    let shared = '';
    if (api && share) {
      if (!api.csrf) await api.me();
      const ver = { level: 'user', source: { kind: 'user', ref: f.source.trim() } };
      const record = {
        category: f.category || cats[0]!,
        manufacturer: f.manufacturer.trim(),
        ...(f.model.trim() ? { model: f.model.trim() } : {}),
        name: f.name.trim(),
        specs: w && h ? [{ key: 'rough-opening-width', value: Math.round(w * 10) / 10, unit: 'mm', note: `as entered: ${f.w.trim()} ${bare}`, verification: ver }, { key: 'rough-opening-height', value: Math.round(h * 10) / 10, unit: 'mm', note: `as entered: ${f.h.trim()} ${bare}`, verification: ver }] : [],
        verification: ver,
      };
      const res = await api.req<{ id: string; action: string }>('POST', 'products', { product: record });
      if (res.ok) {
        productId = res.data.id;
        shared = res.data.action === 'inserted' ? ' Added to the shared catalog.' : res.data.action === 'kept-stronger' ? ' The shared catalog already has this product (same manufacturer and model) with better-verified data; the design links to it and that record was not changed.' : ' Updated the matching product in the shared catalog (same manufacturer and model).';
      } else shared = ` Not added to the shared catalog: ${res.status === 401 ? 'sign in under File → Server, suppliers and catalog' : res.error}.`;
    }
    const r = ed.run(
      selectProduct(e.id, {
        productId,
        category: f.category || cats[0]!,
        manufacturer: f.manufacturer.trim(),
        ...(f.model.trim() ? { model: f.model.trim() } : {}),
        name: f.name.trim(),
        level: 'user',
        source: f.source.trim(),
        ...(w && h ? { roughOpening: { widthMm: w, heightMm: h, source: f.source.trim() } } : {}),
      }),
    );
    if (!r.ok) return setErr(r.error ?? 'Could not save the product.');
    setOpen(false);
    setErr('');
    setNote(shared.trim());
    setF({ category: '', manufacturer: '', model: '', name: '', source: '', w: '', h: '' });
  };
  const input = (k: keyof typeof f, label: string, placeholder = '') => (
    <div className="field">
      <label htmlFor={`prod-${k}`}>{label}</label>
      <input id={`prod-${k}`} value={f[k]} placeholder={placeholder} onChange={(ev) => setF({ ...f, [k]: ev.target.value })} onKeyDown={(ev) => ev.stopPropagation()} />
    </div>
  );
  return (
    <div className="section" id="product-section">
      <h2>Product</h2>
      {sel ? (
        <>
          <div className="kv">
            <span>Selected</span>
            <b id="prod-selected">
              {sel.product.manufacturer} {sel.product.model ?? ''} — {sel.product.name}
            </b>
          </div>
          <div className="kv">
            <span>Data</span>
            <b>{LEVEL_LABEL[sel.product.level]}</b>
          </div>
          <p className="fine">Source: {sel.product.source}</p>
          {note && <p className="fine" id="prod-shared">{note}</p>}
          {sel.substitutionOf && <p className="fine">Replaces product {sel.substitutionOf} (approved substitution).</p>}
          {status?.state === 'checked' && (
            <div id="prod-fit" className={`note ${status.fit.status === 'fits' ? '' : status.fit.status === 'too-large' ? 'bad' : 'warn'}`}>
              {status.fit.status === 'fits' ? 'Fits the opening: ' : 'Check fit: '}
              {status.fit.message}. Nothing is resized automatically.
            </div>
          )}
          <div className="kv">
            <span>Price</span>
            <b id="prod-price">No price</b>
          </div>
          <button type="button" className="btn small" id="prod-remove" onClick={() => ed.run(clearProductSelection(sel.id))}>
            Remove product
          </button>
        </>
      ) : picking ? (
        <CatalogPicker
          kind={kind}
          widthMm={e.widthMm}
          heightMm={e.heightMm}
          onCancel={() => setPicking(false)}
          onChoose={(ref) => {
            const r = ed.run(selectProduct(e.id, ref));
            if (r.ok) setPicking(false);
            else setErr(r.error ?? 'Could not select the product.');
          }}
        />
      ) : !open ? (
        <>
          <p className="fine" id="prod-none">No product selected.</p>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {api && (
              <button type="button" className="btn small" id="prod-catalog" onClick={() => setPicking(true)}>
                Choose from catalog…
              </button>
            )}
            <button type="button" className="btn small" id="prod-enter" onClick={() => setOpen(true)}>
              Enter product from data sheet…
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="fine">Type the values exactly as printed in the manufacturer&apos;s data sheet or approval document. They are saved as user-entered data, not verified.</p>
          <Select id="prod-category" label="Category" value={f.category || cats[0]!} options={cats.map((c) => [c, c.split('/')[1]!.replace(/-/g, ' ')] as [string, string])} onChange={(v) => setF({ ...f, category: v })} />
          {input('manufacturer', 'Manufacturer')}
          {input('model', 'Model number')}
          {input('name', 'Product name')}
          {input('source', 'Source document', 'e.g. data sheet title, page, or URL')}
          {input('w', `Rough opening width (${bare})`, doc.units === 'metric' ? '1842' : '72 1/2')}
          {input('h', `Rough opening height (${bare})`, doc.units === 'metric' ? '2045' : '80 1/2')}
          {api && (
            <label className="fine">
              <input type="checkbox" id="prod-share" checked={share} onChange={(ev) => setShare(ev.target.checked)} /> Also add to the shared catalog (as user-entered data with this source)
            </label>
          )}
          {err && <div className="note bad" id="prod-error">{err}</div>}
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn small primary" id="prod-save" onClick={() => void save()}>
              Save product
            </button>
            <button type="button" className="btn small" onClick={() => (setOpen(false), setErr(''))}>
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Door options (2026-12-18): style, finish, colour, hinge or slide side. Unset fields show the type's default. */
function DoorOptionsSection({ e }: { e: Extract<Entity, { kind: 'opening' }> }) {
  const ed = useEditor();
  const d = resolveDoor(e);
  if (!d) return null;
  const set = (patch: Record<string, string | null>, label: string) => ed.run(setProps(e.id, { door: patch }, label)).ok;
  const dflt = (k: 'style' | 'finish' | 'color' | 'hinge') => (d.defaulted.includes(k) ? ' (default)' : '');
  const sliding = d.operation === 'pocket' || d.operation === 'barn';
  const handed = d.operation === 'swing' || sliding || (d.operation === 'bifold' && bifoldPanelCount(e.widthMm) === 2);
  const preset = DOOR_COLORS.find(([c]) => c === d.color);
  return (
    <div className="section" id="door-options">
      <h2>Door style and finish</h2>
      <div className="kv">
        <span>Opens</span>
        <b>{DOOR_OPERATION_LABELS[d.operation]}</b>
      </div>
      <Select id="prop-door-style" label={`Style${dflt('style')}`} value={d.style} options={Object.entries(DOOR_STYLES).map(([k, v]) => [k, v.label] as [string, string])} onChange={(v) => set({ style: v }, 'Change door style')} />
      <Select id="prop-door-finish" label={`Finish${dflt('finish')}`} value={d.finish} options={Object.entries(DOOR_FINISHES).map(([k, v]) => [k, v.label] as [string, string])} onChange={(v) => set({ finish: v }, 'Change door finish')} />
      <div className="field">
        <label htmlFor="prop-door-color">{`Colour${dflt('color')}`}</label>
        <div style={{ display: 'flex', gap: 6 }}>
          <select id="prop-door-color" value={preset ? d.color : 'custom'} onChange={(ev) => ev.target.value !== 'custom' && set({ color: ev.target.value }, 'Change door colour')}>
            {DOOR_COLORS.map(([c, l]) => (
              <option key={c} value={c}>
                {l}
              </option>
            ))}
            {!preset && <option value="custom">Custom ({d.color})</option>}
          </select>
          <input type="color" id="prop-door-color-custom" aria-label="Door colour (custom)" value={d.color} onChange={(ev) => set({ color: ev.target.value }, 'Change door colour')} style={{ width: 36, padding: 0 }} />
        </div>
      </div>
      {handed && (
        <Select
          id="prop-door-hinge"
          label={`${sliding ? 'Slides towards' : d.operation === 'bifold' ? 'Folds towards' : 'Hinge side'}${dflt('hinge')}`}
          value={d.hinge}
          options={[
            ['start', e.hostId !== null ? 'Start of the wall (left as drawn start → end)' : 'Start'],
            ['end', e.hostId !== null ? 'End of the wall' : 'End'],
          ]}
          onChange={(v) => set({ hinge: v }, 'Change door handing')}
        />
      )}
      {d.finish === 'stained' && <p className="fine">Stained leaves show timber grain in the realistic view; the colour shows in the standard view.</p>}
      <p className="fine">A selection, not a product: hardware and on-site finishing are taken off from it (Takeoff → Openings).</p>
    </div>
  );
}

function OpeningProps({ e, doc }: { e: Extract<Entity, { kind: 'opening' }>; doc: Design }) {
  const ed = useEditor();
  const u = doc.units;
  const set = (p: Record<string, unknown>, label?: string) => ed.run(setProps(e.id, p, label)).ok;
  const host = openingHost(doc, e);
  return (
    <div className="section">
      <h2>{e.type === 'cutout' ? 'Cut-out' : OPENING_DEFS[e.type].kind === 'door' ? 'Door' : 'Window'}</h2>
      <Select id="prop-type" label="Type" value={e.type} options={Object.entries(OPENING_DEFS).map(([k, d]) => [k, d.label] as [string, string])} onChange={(v) => set({ type: v }, 'Change opening type')} />
      {host?.kind === 'wall' && e.hostId !== null ? (
        <>
          <div className="kv">
            <span>On</span>
            <b>
              {WALL_DEFS[host.type].label}, {formatLength(wallLength(host), u)}
            </b>
          </div>
          <Select id="prop-side" label="Opens towards" value={e.side === 'S' || e.side === 'W' ? 'S' : 'N'} options={[['N', 'Left of the wall (start → end)'], ['S', 'Right of the wall (start → end)']] as [Side, string][]} onChange={(v) => set({ side: v }, 'Flip opening')} />
          <LengthInput id="prop-offset" label="Centre from wall start" mm={e.offsetMm} units={u} onCommit={(v) => set({ offsetMm: v }, 'Move opening')} />
        </>
      ) : host?.kind === 'container' && e.hostId !== null ? (
        <>
          <div className="kv">
            <span>On</span>
            <b>{containerLabel(host)}</b>
          </div>
          <Select id="prop-side" label="Wall" value={e.side} options={(['N', 'E', 'S', 'W'] as Side[]).map((s) => [s, `${s} — ${s === 'N' || s === 'S' ? 'long side' : 'end'} (${formatLength(sideLengthMm(host, s), u)})`])} onChange={(v) => set({ side: v }, 'Move opening')} />
          <LengthInput id="prop-offset" label="Centre from corner" mm={e.offsetMm} units={u} onCommit={(v) => set({ offsetMm: v }, 'Move opening')} />
        </>
      ) : (
        <>
          <p className="fine">Not attached to a wall. Drag it onto a container side or an interior wall to attach.</p>
          <EdgeFields e={e} doc={doc} />
        </>
      )}
      <LengthInput id="prop-ow" label="Width" mm={e.widthMm} units={u} min={300} max={e.type === 'cutout' ? 16000 : 6000} onCommit={(v) => set({ widthMm: v }, 'Resize opening')} />
      <LengthInput id="prop-oh" label="Height" mm={e.heightMm} units={u} min={300} max={3000} onCommit={(v) => set({ heightMm: v }, 'Resize opening')} />
      <LengthInput id="prop-sill" label="Sill height" mm={e.sillMm} units={u} min={0} max={2500} onCommit={(v) => set({ sillMm: v }, 'Edit sill')} />
      <p className="fine">{host?.kind === 'wall' ? 'Opening in an interior wall: framing and header per the wall system.' : 'Cutting the container wall is engineering-dependent (lintel/frame).'}</p>
    </div>
  );
}

function WallProps({ e, doc }: { e: Extract<Entity, { kind: 'wall' }>; doc: Design }) {
  const ed = useEditor();
  const u = doc.units;
  const set = (p: Record<string, unknown>, label?: string) => ed.run(setProps(e.id, p, label)).ok;
  const len = wallLength(e);
  return (
    <div className="section">
      <h2>Wall</h2>
      <Select id="prop-type" label="Type" value={e.type} options={Object.entries(WALL_DEFS).map(([k, d]) => [k, d.label] as [string, string])} onChange={(v) => set({ type: v }, 'Change wall type')} />
      <LengthInput
        id="prop-wlen"
        label="Length"
        mm={len}
        units={u}
        min={50}
        onCommit={(v) => {
          const k = len > 0 ? v / len : 1;
          return set({ x2: e.x1 + (e.x2 - e.x1) * k, y2: e.y1 + (e.y2 - e.y1) * k }, 'Resize wall');
        }}
      />
      <LengthInput id="prop-x1" label="Start X" mm={e.x1} units={u} onCommit={(v) => set({ x1: v }, 'Edit wall')} />
      <LengthInput id="prop-y1" label="Start Y" mm={e.y1} units={u} onCommit={(v) => set({ y1: v }, 'Edit wall')} />
      <LengthInput id="prop-x2" label="End X" mm={e.x2} units={u} onCommit={(v) => set({ x2: v }, 'Edit wall')} />
      <LengthInput id="prop-y2" label="End Y" mm={e.y2} units={u} onCommit={(v) => set({ y2: v }, 'Edit wall')} />
      <button className="btn" id="btn-cut-this-wall" onClick={() => ed.setTool({ kind: 'cut' })}>Cut out part of this wall…</button>
      <LengthInput id="prop-thick" label="Thickness" mm={e.thicknessMm} units={u} min={10} max={1000} onCommit={(v) => set({ thicknessMm: v }, 'Edit wall')} />
      <LevelSelect e={e} doc={doc} />
    </div>
  );
}

function DeviceProps({ e, doc }: { e: Extract<Entity, { kind: 'device' }>; doc: Design }) {
  const ed = useEditor();
  const set = (p: Record<string, unknown>, label?: string) => ed.run(setProps(e.id, p, label)).ok;
  const def = DEVICE_DEFS[e.type];
  const names = [...new Set(Object.values(doc.entities).flatMap((x) => (x.kind === 'device' && x.circuit ? [x.circuit] : [])))].sort();
  return (
    <div className="section">
      <h2>Electrical</h2>
      <Select id="prop-type" label="Type" value={e.type} options={DEVICE_TYPES.map((k) => [k, DEVICE_DEFS[k].label] as [string, string])} onChange={(v) => set({ type: v }, 'Change device')} />
      {def.mount === 'wall' && <LengthInput id="prop-height" label="Height above floor" mm={e.heightMm} units={doc.units} min={0} max={6000} onCommit={(v) => set({ heightMm: v }, 'Device height')} />}
      <label className="field">
        <span>Circuit</span>
        <input
          key={`${e.id}:${e.circuit ?? ''}`}
          id="prop-circuit"
          className="input"
          list="circuit-names"
          maxLength={60}
          defaultValue={e.circuit ?? ''}
          placeholder="Not assigned"
          onBlur={(ev) => ev.target.value.trim() !== (e.circuit ?? '') && set({ circuit: ev.target.value }, 'Circuit')}
          onKeyDown={(ev) => ev.key === 'Enter' && ev.currentTarget.blur()}
        />
        <datalist id="circuit-names">
          {names.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </label>
      <Select id="prop-rot" label="Rotation" value={e.rot} options={ROTS} onChange={(v) => set({ rot: v }, 'Rotate')} />
      {['exhaustFan', 'rangeHood', 'miniSplit', 'freshAir'].includes(e.type) && (
        <Select id="prop-out" label={e.type === 'miniSplit' ? 'Water leaves through' : 'Air leaves through'} value={String(e.outRot ?? '')} options={[['', 'The nearest outside wall'], ...([0, 90, 180, 270] as const).map((r) => [String(r), `The ${SIDES[r].toLowerCase()} wall`] as [string, string])]} onChange={(v) => set({ outRot: v }, 'Way out')} />
      )}
      <LevelSelect e={e} doc={doc} />
      <p className="fine">Planning only: a licensed electrician designs and approves the wiring.</p>
    </div>
  );
}

function PlacedProps({ e, doc }: { e: Extract<Entity, { kind: 'furniture' | 'outdoor' }>; doc: Design }) {
  const ed = useEditor();
  const u = doc.units;
  const set = (p: Record<string, unknown>, label?: string) => ed.run(setProps(e.id, p, label)).ok;
  return (
    <div className="section">
      <h2>{e.kind === 'furniture' ? 'Furniture' : 'Outdoor'}</h2>
      {e.kind === 'furniture' ? (
        <Select id="prop-type" label="Type" value={e.type} options={Object.entries(FURNITURE_DEFS).map(([k, d]) => [k, d.label] as [string, string])} onChange={(v) => set({ type: v }, 'Change furniture')} />
      ) : (
        <Select
          id="prop-type"
          label="Type"
          value={e.type}
          options={Object.entries(OUTDOOR_DEFS)
            .filter(([, d]) => (d.kind === 'site') === (OUTDOOR_DEFS[e.type].kind === 'site'))
            .map(([k, d]) => [k, d.label] as [string, string])}
          onChange={(v) => set({ type: v }, 'Change type')}
        />
      )}
      {e.kind === 'furniture' && /^(shower|bathtub|tub)/.test(e.type) && (
        <button type="button" className="btn small" id="btn-bigger-shower" onClick={() => ed.setUi({ modal: 'showers' })}>
          {/^shower/.test(e.type) ? 'Bigger shower…' : 'A shower instead…'}
        </button>
      )}
      <EdgeFields e={e} doc={doc} />
      {e.kind === 'outdoor' && (
        <>
          <LengthInput id="prop-w" label={OUTDOOR_DEFS[e.type].site === 'fence' || OUTDOOR_DEFS[e.type].site === 'hedge' ? 'Length' : 'Width'} mm={e.widthMm} units={u} min={OUTDOOR_DEFS[e.type].kind === 'site' ? 100 : 300} max={100000} onCommit={(v) => set({ widthMm: v }, 'Resize')} />
          <LengthInput id="prop-d" label={OUTDOOR_DEFS[e.type].kind === 'stairs' || OUTDOOR_DEFS[e.type].site === 'ramp' ? 'Run (depth)' : OUTDOOR_DEFS[e.type].site === 'fence' ? 'Thickness' : 'Depth'} mm={e.depthMm} units={u} min={OUTDOOR_DEFS[e.type].kind === 'site' ? 100 : 300} max={100000} onCommit={(v) => set({ depthMm: v }, 'Resize')} />
          {OUTDOOR_DEFS[e.type].kind === 'site' && <p className="fine">Landscaping is drawn in plan and 3D only: it is not a takeoff quantity, a foundation or a grading plan.</p>}
          {e.type === 'ramp' && <p className="fine">It rises the way its arrow points. How high it has to climb comes from the finished floor and ground elevations under Building site; Checks compares its length with that when a level of access is chosen. It is not in the material list.</p>}
        </>
      )}
      {e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'stairs' && <StairFields e={e} doc={doc} />}
      {e.kind === 'outdoor' && (OUTDOOR_DEFS[e.type].kind === 'stairs' || (OUTDOOR_DEFS[e.type].kind === 'deck' && e.type !== 'framedFloor')) && <RailField key={e.id} e={e} doc={doc} />}
      <Select id="prop-rot" label="Rotation" value={e.rot} options={ROTS} onChange={(v) => set({ rot: v }, 'Rotate')} />
      <LevelSelect e={e} doc={doc} />
    </div>
  );
}

/** Height of a guard or handrail, empty until someone enters it. */
function RailField({ e, doc }: { e: Extract<Entity, { kind: 'outdoor' }>; doc: Design }) {
  const ed = useEditor();
  const metric = doc.units === 'metric';
  const stairs = OUTDOOR_DEFS[e.type].kind === 'stairs';
  const mm = stairs ? e.railMm : e.guardMm;
  const shown = mm === undefined ? '' : formatLength(mm, doc.units);
  const [text, setText] = useState(shown);
  const [err, setErr] = useState('');
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    if (text.trim() === shown) return setErr('');
    const v = text.trim() ? parseLength(text, metric ? 'mm' : 'in') : undefined;
    if (v === null) return setErr('Enter a height.');
    const r = ed.run(setProps(e.id, { [stairs ? 'railMm' : 'guardMm']: v }, stairs ? 'Handrail height' : 'Guard height'));
    setErr(r.ok ? '' : `Not saved: ${r.error ?? 'check the height'}.`);
  };
  return (
    <>
      <div className="field">
        <label htmlFor="prop-rail">{stairs ? 'Handrail height above the steps' : 'Guard height above the floor'}</label>
        <input id="prop-rail" value={text} placeholder="Not entered" onChange={(ev) => setText(ev.target.value)} onBlur={commit} onKeyDown={(ev) => { ev.stopPropagation(); if (ev.key === 'Enter') commit(); }} />
      </div>
      {err && <div className="note bad" id="prop-rail-error">{err}</div>}
    </>
  );
}

function StairFields({ e, doc }: { e: Extract<Entity, { kind: 'outdoor' }>; doc: Design }) {
  const ed = useEditor();
  const u = doc.units;
  const h = ed.levelHeightMm(e.levelId);
  const g = stairRisers(e, h);
  return (
    <>
      <label className="field">
        <span>Risers</span>
        <input
          id="prop-risers"
          className="input"
          type="number"
          min={2}
          max={40}
          step={1}
          value={g.risers}
          onChange={(ev) => {
            const v = Number(ev.target.value);
            if (Number.isInteger(v) && v >= 2 && v <= 40) ed.run(setProps(e.id, { risers: v }, 'Edit stair'));
          }}
        />
      </label>
      <div className="kv">
        <span>Floor to floor</span>
        <b>{formatLength(h, u)}</b>
      </div>
      <div className="kv">
        <span>Riser height</span>
        <b id="stair-riser">{formatLength(g.riserMm, u)}</b>
      </div>
      <div className="kv">
        <span>Going (as drawn)</span>
        <b id="stair-going">{formatLength(g.goingMm, u)}</b>
      </div>
      <p className="fine">
        {g.userSet ? 'Riser count set by you.' : 'Riser count is a drawing default.'} Design values to check, not code-compliant values: stair
        rules depend on the applicable code (Check design compares them with rules nobody has confirmed yet) and the stair manufacturer.
      </p>
      <details id="stair-shapes">
        <summary>Other shapes for this height</summary>
        <ul className="checks">
          {stairOptions(doc, e, h).map((o) => (
            <li key={o.shape} data-shape={o.shape}>
              <b>{STAIR_SHAPES[o.shape]}</b>: {o.flights.join(' + ')} steps{o.flights.length > 1 ? ' and a landing' : ''}, {formatLength(o.shortMm, u)} × {formatLength(o.longMm, u)} of floor, {formatArea(o.shortMm * o.longMm, u)}
              {o.fits !== null && <span className="fine"> {o.fits ? 'Fits in the width of this container.' : 'Does not fit in one container.'}</span>}
            </li>
          ))}
        </ul>
        <p className="fine">For comparing. The floor above needs an opening of about the same size, and free floor at both ends. The program draws straight flights; a stair maker works out the others.</p>
      </details>
    </>
  );
}

/** Offset command: move the selection by a typed distance. */
function MoveBy({ ids }: { ids: string[] }) {
  const ed = useEditor();
  const u = ed.store.doc.units;
  const [k, setK] = useState(0);
  const move = (dx: number, dy: number) => {
    const d = ed.store.doc;
    const targets = expandGroups(d, ids).filter((id) => {
      const x = d.entities[id];
      return x && !x.locked && x.kind !== 'join' && !(x.kind === 'opening' && x.hostId !== null);
    });
    if (!targets.length) return false;
    const ok = ed.run(moveEntities(targets, dx, dy, 'Move by')).ok;
    if (ok) setK((n) => n + 1);
    return ok;
  };
  return (
    <div className="moveby" key={k}>
      <LengthInput id="moveby-x" label="Move right by" mm={0} units={u} onCommit={(v) => move(v, 0)} />
      <LengthInput id="moveby-y" label="Move down by" mm={0} units={u} onCommit={(v) => move(0, v)} />
    </div>
  );
}

/** What the last check said about the selected items: only while the design is still the one that was checked. */
function Found({ ids, doc }: { ids: string[]; doc: Design }) {
  const ed = useEditor();
  const { found } = useUi().ui;
  if (!found) return null;
  const list = found.doc === doc ? found.list.filter((x) => x.ids.some((id) => ids.includes(id))) : null;
  return (
    <div className="section" id="props-found">
      <h2>What the check found here</h2>
      {!list ? (
        <p className="fine">The design has changed since it was checked.</p>
      ) : list.length ? (
        <ul className="checks">
          {list.map((x, i) => (
            <li key={i}>
              <span className={`chip ${x.tone}`}>{x.word}</span> {x.text}
            </li>
          ))}
        </ul>
      ) : (
        <p className="fine">Nothing about this item.</p>
      )}
      <button className="btn small" onClick={() => goToSection(ed, 'checks')}>
        {list?.length ? 'Correct it in Checks' : 'Open Checks'}
      </button>
    </div>
  );
}

export function PropertiesPanel() {
  const ed = useEditor();
  const s = useStore();
  const { derived } = useUi();
  const doc = s.doc;
  const ids = [...s.selection].filter((id) => doc.entities[id]);
  if (!ids.length) {
    const t = derived.takeoff.totals;
    return (
      <div id="props-pane">
        <div className="section">
          <h2>Design</h2>
          <Select id="prop-units" label="Units" value={doc.units} options={[['imperial', 'Feet and inches'], ['metric', 'Metric (mm, m)']]} onChange={(v) => ed.run(setUnits(v))} />
          <Select id="prop-site-ground" label="Site ground (3D)" value={doc.site?.ground ?? 'grass'} options={SITE_GROUND_FINISHES.map((g) => [g, FINISHES[g].label] as [string, string])} onChange={(v) => ed.run(setSiteGround(v === 'grass' ? null : (v as SiteGroundFinish)))} />
          <div className="kv">
            <span>Containers</span>
            <b id="tot-containers">{t.containers}</b>
          </div>
          <div className="kv">
            <span>Levels</span>
            <b>{doc.levels.length}</b>
          </div>
          <div className="kv">
            <span>Footprint (all levels)</span>
            <b id="tot-footprint">{formatArea(t.footprintMm2, doc.units)}</b>
          </div>
          <div className="kv">
            <span>Doors / windows</span>
            <b>
              {t.doors} / {t.windows}
            </b>
          </div>
        </div>
        <ScenePanel />
        <div className="section">
          <p className="fine">Select an item on the plan to edit it. Shift-click or drag a box to select several. Typed lengths accept 12&apos;6&quot;, 12.5&apos;, 3810mm or 3.81m.</p>
        </div>
      </div>
    );
  }
  if (ids.length > 1)
    return (
      <div id="props-pane">
        <div className="section">
          <h2>{ids.length} items selected</h2>
          <div className="fine">{Object.entries(ids.reduce<Record<string, number>>((a, id) => ({ ...a, [doc.entities[id]!.kind]: (a[doc.entities[id]!.kind] ?? 0) + 1 }), {})).map(([k, n]) => `${n} ${k}`).join(' · ')}</div>
        </div>
        <Found ids={ids} doc={doc} />
        <Actions ids={ids} doc={doc} />
      </div>
    );
  const e = doc.entities[ids[0]!]!;
  return (
    <div id="props-pane">
      {e.kind === 'container' && <ContainerProps c={e} doc={doc} />}
      {(e.kind === 'container' || e.kind === 'wall' || e.kind === 'outdoor') && <FinishFields e={e} />}
      {e.kind === 'opening' && <OpeningProps e={e} doc={doc} />}
      {e.kind === 'opening' && <DoorOptionsSection e={e} />}
      {e.kind === 'opening' && <ProductSection e={e} doc={doc} />}
      {e.kind === 'opening' && <ClearSizes e={e} doc={doc} />}
      {e.kind === 'wall' && <WallProps e={e} doc={doc} />}
      {(e.kind === 'furniture' || e.kind === 'outdoor') && <PlacedProps e={e} doc={doc} />}
      {e.kind === 'furniture' && <PackedField key={e.id} e={e} doc={doc} />}
      {e.kind === 'device' && <DeviceProps e={e} doc={doc} />}
      <Found ids={ids} doc={doc} />
      <ItemAssemblies entityId={e.id} slots={slotsFor(e, doc)} />
      <Actions ids={ids} doc={doc} />
    </div>
  );
}
