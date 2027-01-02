import { useMemo, useState } from 'react';
import { ALLOWANCE_DISCLAIMER, FINISHES, SPACE_USES, V4_LIMITS, ROOM_AIR, ROOM_SORTS, isRoomAir, isRoomSort, type RoomAir, spaceUseWord, finishesFor, formatArea, formatLength, isFinishId, type SpaceTag, type SpaceUse } from '@contain3r/model/v4';
import { addLevel, deleteLevel, keepRoomTypes, lockRoom, moveLevel, renameLevel, setSpaceTag } from '@contain3r/editor-core';
import { AIR_STATE_LABELS, openingSchedule, printed, servedFloor, renamedCircuits, roomSize, type SnapRoom } from '@contain3r/engine';
import { focusItem } from '../actions';
import { money } from '../export';
import { Icon } from './Icons';
import { MaterialTakeoffSection } from './Takeoff';
import { MaterialMatchingSection } from './Matching';
import { ConstructionPanel } from '../constructionPanelsLoader';
import { AiPriceCheckSection } from './AiPriceCheck';
import { ReportsSection } from './Reports';
import { designCheckActions } from '../buildPlans';
import { DialogPanel } from '../dialogsLoader';
import { useEditor, usePlan, useStore, useUi, useView3D } from './hooks';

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

/** the type picked from the list: a use, or a closer word with the use it belongs to */
function withType(tag: SpaceTag, x: string): SpaceTag {
  if (isRoomSort(x)) return { ...tag, use: ROOM_SORTS[x].use, sort: x };
  const next: SpaceTag = { ...tag, use: x as SpaceUse };
  delete next.sort;
  return next;
}
/** what the furniture says about a room nobody gave a type */
const looksLike = (r: SnapRoom | undefined) => (r && r.basis === 'inferred' ? ` (looks like: ${(r.sort ? ROOM_SORTS[r.sort].label : spaceUseWord(r.use)).toLowerCase()})` : '');

export function SpacesPanel() {
  const ed = useEditor();
  const plan = usePlan();
  const s = useStore();
  const { derived } = useUi();
  const doc = s.doc;
  const u = doc.units;
  const rooms = derived.rooms.filter((r) => r.levelId === s.activeLevelId);
  const spaces = derived.spaces.filter((sp) => sp.levelId === s.activeLevelId);
  const diagonal = derived.diagonalWallIds.filter((id) => doc.entities[id]?.levelId === s.activeLevelId).length;
  const known = derived.snapRooms;
  const guessed = rooms.flatMap((r) => { const k = known.get(r.key); return k && r.tag.use === 'unassigned' && k.use !== 'unassigned' ? [k] : []; });
  const total = rooms.reduce((a, r) => a + (known.get(r.key)?.usableMm2 ?? 0), 0);
  const len = printed(doc);
  const floorChoices = finishesFor('floor').filter((id) => FINISHES[id].category !== 'site');
  return (
    <div className="section" id="spaces-pane">
      <h2>Rooms on {doc.levels.find((l) => l.id === s.activeLevelId)?.name}</h2>
      {!rooms.length && <p className="fine">No containers on this level yet.</p>}
      <table className="qty" id="rooms-table">
        <thead>
          <tr>
            <th>Room</th>
            <th>Use</th>
            <th title="A room's own floor replaces its containers' floor on the room's area (takeoff and pricing)">Floor</th>
            <th className="n">Net area* / size*</th>
          </tr>
        </thead>
        <tbody>
          {rooms.map((r, i) => (
            <tr key={r.key} data-room={r.key}>
              <td>
                <button className="btn ghost small" onClick={() => focusItem(ed, plan.current, r.containerIds)} title="Select the containers of this room">
                  {known.get(r.key)?.name || `Room ${i + 1}`}
                </button>
                <input
                  key={r.tag.name ?? ''}
                  className="input room-name"
                  aria-label={`Name of room ${i + 1}`}
                  size={6} placeholder="Name"
                  maxLength={V4_LIMITS.maxNameLength}
                  defaultValue={r.tag.name ?? ''}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  onBlur={(e) => {
                    const name = e.target.value.trim();
                    const { name: old, ...rest } = r.tag;
                    if (name !== (old ?? '')) ed.run(setSpaceTag(r.key, name ? { ...rest, name } : rest, (after) => renamedCircuits(ed.store.doc, after)));
                  }}
                />
                <label className="room-lock" title="Corrections, savings and a better use of the floor leave this room, its furniture, doors and windows as they are">
                  <input
                    type="checkbox"
                    aria-label={`Lock room ${i + 1}`}
                    checked={!!r.tag.locked}
                    onChange={(e) => ed.run(lockRoom(r.key, r.tag, [...r.wallIds, ...(known.get(r.key)?.furniture ?? []).map((x) => x.id)], e.target.checked))}
                  />{' '}
                  Locked
                </label>
              </td>
              <td>
                <select aria-label={`Use of room ${i + 1}`} value={r.tag.sort ?? r.tag.use} onChange={(e) => ed.run(setSpaceTag(r.key, withType(r.tag, e.target.value), (after) => renamedCircuits(ed.store.doc, after)))} className="input room-use">
                  {SPACE_USES.map((x) => (
                    <option key={x} value={x}>
                      {x === 'unassigned' ? `Not said${looksLike(known.get(r.key))}` : spaceUseWord(x)}
                    </option>
                  ))}
                  {Object.entries(ROOM_SORTS).map(([x, t]) => (
                    <option key={x} value={x}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <select
                  aria-label={`Floor of room ${i + 1}`}
                  value={r.tag.floor?.id ?? ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    const rest = { use: r.tag.use, ...(r.tag.sort ? { sort: r.tag.sort } : {}), ...(r.tag.name ? { name: r.tag.name } : {}), ...(r.tag.locked ? { locked: true } : {}), ...(r.tag.air ? { air: r.tag.air } : {}) };
                    ed.run(setSpaceTag(r.key, isFinishId(v) ? { ...rest, floor: { id: v } } : rest));
                  }}
                  className="input room-floor"
                >
                  <option value="">{r.tag.use === 'bathroom' ? 'Tile (bathroom)' : 'As the container'}</option>
                  {floorChoices.map((id) => (
                    <option key={id} value={id}>
                      {FINISHES[id].label}
                    </option>
                  ))}
                </select>
              </td>
              <td className="n">
                <div>{formatArea(known.get(r.key)?.usableMm2 ?? 0, u)}</div>
                <div className="room-size" title={`Between the finished walls. Inside the bare steel: ${formatArea(r.areaMm2, u)}, ${len(r.widthMm)} × ${len(r.depthMm)}${r.rectangular ? '' : ' around it'}`}>
                  {known.get(r.key) ? roomSize(known.get(r.key)!, len) : ''}
                </div>
                {(known.get(r.key)?.furnishedMm2 ?? 0) > 0 && known.get(r.key)!.usableMm2 > 0 && (
                  <div className="room-size room-taken" title="Floor under furniture, fixtures and appliances">
                    {Math.round((100 * known.get(r.key)!.furnishedMm2) / known.get(r.key)!.usableMm2)}% furnished
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
        {rooms.length > 1 && (
          <tfoot>
            <tr>
              <td colSpan={3}>Total net</td>
              <td className="n">{formatArea(total, u)}</td>
            </tr>
          </tfoot>
        )}
      </table>
      {guessed.length > 0 && (
        <p className="fine">
          {guessed.length === 1 ? 'One room is' : `${guessed.length} rooms are`} named by what stands in {guessed.length === 1 ? 'it' : 'them'} and can change when furniture moves.{' '}
          <button className="btn ghost small" onClick={() => ed.run(keepRoomTypes(new Map(guessed.map((k) => [k.key, { use: k.use, ...(k.sort ? { sort: k.sort } : {}) }]))))}>
            Keep these room types
          </button>
        </p>
      )}
      {diagonal > 0 && (
        <p className="fine warn-text">
          {diagonal} diagonal wall{diagonal > 1 ? 's do' : ' does'} not split rooms yet. Draw walls horizontal or vertical to split rooms.
        </p>
      )}
      <RoomAirList />
      <h3 className="sub">Spaces (gross)</h3>
      <table className="qty" id="spaces-table">
        <tbody>
          {spaces.map((sp) => (
            <tr key={sp.key}>
              <td>
                {sp.containerIds.length} box{sp.containerIds.length > 1 ? 'es' : ''}
              </td>
              <td className="n">{formatArea(sp.grossAreaMm2, u)} gross</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fine">
        A space is a container, or containers combined by removing a shared wall. Horizontal and vertical interior walls split spaces into rooms;
        doors do not join rooms. *Net areas and sizes are between the finished walls, as in the build plans: typical published interior sizes (unverified;
        varies by manufacturer) less {doc.insulation ? 'the build-up of the insulation design' : 'an assumed wall lining of 64 mm (2 1/2 in), until insulation is chosen'}. They exclude interior wall thickness. Wall ends within 100 mm of another wall or a container's inner face are treated as closed.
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
      <ConstructionPanel name="CostDashboardSection" />
      <ConstructionPanel name="AlternativesSection" />
      <ConstructionPanel name="InspectorSection" />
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
          Recalculated on every change ({derived.recalcMs.toFixed(1)} ms). Interior wall total {formatLength(t.totals.wallLengthMm, units)}.
        </p>
      </div>
      <ConstructionPanel name="InsulationSection" />
      <ConstructionPanel name="StructureSection" />
      <ConstructionPanel name="WeatherproofingSection" />
      <ConstructionPanel name="CrossingsSection" />
      <ConstructionPanel name="RoofingSection" />
      <ConstructionPanel name="SiteSection" />
      <ConstructionPanel name="EnergySection" />
      <ConstructionPanel name="SystemsSection" />
      <ConstructionPanel name="FoundationSection" />
      <ConstructionPanel name="TradeRecordsSection" />
      <ConstructionPanel name="ChecklistSection" />
      <MaterialTakeoffSection />
      <MaterialMatchingSection />
      <AiPriceCheckSection />
      <ConstructionPanel name="ContractorsSection" />
      <ConstructionPanel name="RatesSection" />
      <ConstructionPanel name="ContainerSupplySection" />
      <ReportsSection />
      <ScheduleSection />
      <div className="section">
        <h2>Allowances (published averages)</h2>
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
              <td>Allowance total (published averages, not a quote)</td>
              <td className="n" id="allowance-total">
                {money(t.allowances.totalCents)}
              </td>
            </tr>
          </tfoot>
        </table>
        {t.allowances.unpriced.length > 0 && (
          <div className="note" style={{ marginTop: 8 }} id="unpriced">
            <b>No price</b> (no allowance exists — get quotes): {t.allowances.unpriced.map((u) => `${u.label} × ${fmt(u.quantity, u.unit)}`).join('; ')}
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
  const v3 = useView3D();
  return (
    <div className="section" id="checks-pane">
      <DialogPanel name="DesignCheckContent" actions={designCheckActions(ed, plan.current, () => v3.current?.vp ?? null)} />
      <h2>While you draw</h2>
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

const SCHEDULE_ROWS = 200;
const FIT_LABEL = { fits: 'fits', 'opening-larger': 'opening larger', 'too-large': 'too large', unknown: 'size unknown' } as const;

/** Door and window schedule (C2): each opening, its selected product with source, fit and price. */
function ScheduleSection() {
  const ed = useEditor();
  const plan = usePlan();
  const s = useStore();
  const rows = useMemo(() => openingSchedule(s.doc), [s.doc]);
  const units = s.doc.units;
  const chosen = rows.filter((r) => r.product).length;
  return (
    <div className="section" id="schedule-pane">
      <h2>Door and window schedule</h2>
      <p className="fine">
        {rows.length} openings, {chosen} with a product. Products come from the data sheet entered for each opening; prices appear only when a dated supplier price exists.
      </p>
      <table className="qty" id="schedule-table">
        <thead>
          <tr>
            <th>Mark</th>
            <th>Opening</th>
            <th>Product</th>
            <th>Price</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, SCHEDULE_ROWS).map((r) => (
            <tr key={r.entityId} data-entity={r.entityId} onClick={() => focusItem(ed, plan.current, [r.entityId])} style={{ cursor: 'pointer' }}>
              <td>{r.mark}</td>
              <td>
                {r.typeLabel}
                {r.doorSpec && <div className="fine">{r.doorSpec}</div>}
                <div className="fine">
                  {formatLength(r.widthMm, units)} × {formatLength(r.heightMm, units)} · {r.levelName}
                </div>
              </td>
              <td>
                {r.product ? (
                  <>
                    {r.product.manufacturer} {r.product.model ?? ''}
                    <div className="fine">
                      {r.product.level === 'user' ? 'user-entered' : r.product.level} · {r.fit ? FIT_LABEL[r.fit] : ''}
                    </div>
                  </>
                ) : (
                  <span className="fine">none selected</span>
                )}
              </td>
              <td className="fine">{r.product ? 'No price' : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > SCHEDULE_ROWS && <p className="fine">Showing the first {SCHEDULE_ROWS} of {rows.length}. Click a row to select the opening.</p>}
    </div>
  );
}

/** the rooms without a unit or a grille of their own, and how each is meant to get its heating and cooling */
function RoomAirList() {
  const ed = useEditor();
  const doc = useStore().doc;
  const served = useMemo(() => servedFloor(doc), [doc]);
  const rooms = served.rooms.filter((r) => r.room.conditioned && r.state !== 'direct' && r.state !== 'undecided');
  if (!rooms.length) return null;
  return (
    <div id="room-air">
      <h3 className="sub">Rooms without a unit of their own</h3>
      <p className="fine">A door that stands open is not counted. Enter what you or the HVAC contractor have decided; nothing is drawn by it.</p>
      {rooms.map(({ room, state }) => (
        <div className="site-row" key={room.room.key} data-air={state}>
          <label>
            <span>
              {room.name}: {AIR_STATE_LABELS[state].toLowerCase()}
            </span>
            <select
              aria-label={`Heating and cooling of ${room.name}`}
              value={room.room.tag.air ?? ''}
              onChange={(e) => {
                const { air: _old, ...rest } = room.room.tag;
                void _old;
                ed.run(setSpaceTag(room.room.key, isRoomAir(e.target.value) ? { ...rest, air: e.target.value } : rest));
              }}
            >
              <option value="">Not decided</option>
              {(Object.keys(ROOM_AIR) as RoomAir[]).map((k) => (
                <option key={k} value={k} title={ROOM_AIR[k].text}>
                  {ROOM_AIR[k].label}
                </option>
              ))}
            </select>
          </label>
          {room.room.tag.air === 'exhaust' && state !== 'exhaust' && state !== 'indirect' && <p className="fine warn-text">No exhaust fan is drawn in this room.</p>}
        </div>
      ))}
    </div>
  );
}
