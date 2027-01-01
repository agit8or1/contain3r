/** Which rooms the owner wants near each other, joined or apart (directive of 2026-12-31, section 5). */
import { useState } from 'react';
import { MAX_RELATIONS, RELATION_ROOMS, RELATION_ROOM_IDS, RELATION_WANTS, USUAL_RELATIONS, relationKey, relationText, type RelationRoom, type RelationWant, type RoomRelation } from '@contain3r/model/v4';
import { setRoomRelations } from '@contain3r/editor-core';
import type { SpaceMap } from '@contain3r/reports';
import { useEditor, useStore } from './hooks';

const STATES = { met: 'As you want it', 'not-met': 'Not so', 'no-room': 'No such room' } as const;
const WANTS = Object.keys(RELATION_WANTS) as RelationWant[];

export function RoomRelationsSection({ disabled, measured, measure }: { disabled: boolean; measured: SpaceMap['relations'] | null; measure: () => void }) {
  const ed = useEditor();
  const list = useStore().doc.roomRelations ?? [];
  const [next, setNext] = useState<Omit<RoomRelation, 'must'>>({ a: 'bedrooms', want: 'apart', b: 'theater' });
  const [err, setErr] = useState<string | null>(null);
  const save = (all: readonly RoomRelation[]) => {
    const r = ed.run(setRoomRelations(all));
    setErr(r.ok ? null : `Not changed: ${r.error}`);
  };
  const usual = USUAL_RELATIONS.filter((u) => !list.some((r) => relationKey(r) === relationKey(u))).slice(0, MAX_RELATIONS - list.length);
  const room = (k: 'a' | 'b', label: string) => (
    <select aria-label={label} value={next[k]} disabled={disabled} onChange={(e) => setNext({ ...next, [k]: e.target.value as RelationRoom })}>
      {RELATION_ROOM_IDS.map((id) => (
        <option key={id} value={id}>
          {RELATION_ROOMS[id]}
        </option>
      ))}
    </select>
  );
  return (
    <details id="room-relations">
      <summary>
        Rooms beside each other <span className="fine">{list.length ? `${list.length} of your own` : 'nothing asked for'}</span>
      </summary>
      {list.length > 0 && (
        <ul>
          {list.map((r, i) => (
            <li key={relationKey(r)} data-relation={relationKey(r)} data-state={measured?.[i]?.state ?? 'unknown'}>
              {relationText(r)}.{' '}
              <label>
                <input type="checkbox" checked={r.must} disabled={disabled} onChange={(e) => save(list.map((x) => (x === r ? { ...r, must: e.target.checked } : x)))} /> required
              </label>{' '}
              <button className="btn small" aria-label={`Remove: ${relationText(r)}`} disabled={disabled} onClick={() => save(list.filter((x) => x !== r))}>
                Remove
              </button>
              {measured?.[i] && (
                <div className="fine">
                  <b>{STATES[measured[i].state]}.</b> {measured[i].text}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div style={{ display: 'grid', gap: 4, margin: '6px 0' }}>
        {room('a', 'First room')}
        <select aria-label="How they should be" value={next.want} disabled={disabled} onChange={(e) => setNext({ ...next, want: e.target.value as RelationWant })}>
          {WANTS.map((w) => (
            <option key={w} value={w}>
              {RELATION_WANTS[w]}
            </option>
          ))}
        </select>
        {room('b', 'Second room')}
      </div>
      <button className="btn small" id="btn-relation-add" disabled={disabled} onClick={() => save([...list, { ...next, must: false }])}>
        Add
      </button>{' '}
      {usual.length > 0 && (
        <button className="btn small" id="btn-relations-usual" disabled={disabled} onClick={() => save([...list, ...usual])}>
          Add what many homes want
        </button>
      )}{' '}
      {list.length > 0 && !measured && (
        <button className="btn small" id="btn-relations-measure" disabled={disabled} onClick={measure}>
          Measure on this plan
        </button>
      )}
      {err && <p role="alert">{err}</p>}
      <p className="fine">The checks report what is not so: a requirement as a warning, a preference as a note. Nothing moves by itself. Apart means no wall in common; it does not say how much is heard.</p>
    </details>
  );
}
