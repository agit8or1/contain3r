/**
 * How the floor is used (space-planning directive 2026-12-28, section 19): colours on the plan and in 3D, each kind
 * switched on its own, and for the area clicked its size, the reason and what could be made of it.
 */
import { useEffect, useMemo, useState } from 'react';
import { UseDistancesSection } from './UseDistances';
import { RoomRelationsSection } from './RoomRelations';
import { FLOOR_USES, FLOOR_USE_KINDS, HEAT, HEATS, HEATS_FIRST, RATINGS, STORAGE_USES, scoreBand, spaceOverlay, type Heat, type SpaceMap, type StoragePlan } from '@contain3r/reports';
import { addEntities, setSpaceBrief } from '@contain3r/editor-core';
import { inText, formatArea, formatLength, type Design } from '@contain3r/model/v4';
import { envelope } from '@contain3r/geometry';
import { inBackground } from '../background';
import { useEditor, useStore, useUi } from './hooks';

/** kept while the page is open: the tab closes and opens without losing it */
let last: { doc: Design; map: SpaceMap } | null = null;
let shown: ReadonlySet<Heat> = new Set(HEATS_FIRST);
/** the table of the floor stays open while the design is changed and looked at again */
let opened = false;
/** only this room is coloured */
let only: string | null = null;
/** the figures of the same design as it was, to compare with */
let was: { id: string; account: SpaceMap['account']; score: number | null } | null = null;

export function SpaceUseSection({ disabled, toFinding }: { disabled: boolean; toFinding: (id: string) => void }) {
  const ed = useEditor();
  const s = useStore();
  const { ui } = useUi();
  const [, again] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const doc = s.doc;
  const mine = last && last.doc.id === doc.id ? last : null;
  const map = mine?.map ?? null;
  const on = !!ui.overlay?.parts.some((p) => map?.areas.some((a) => a.id === p.id));
  const stale = !!mine && mine.doc !== doc;
  const paint = (m: SpaceMap, pick: string | null = null) => ed.setUi({ overlay: spaceOverlay(ed.store.doc, m, shown, pick, m.areas.some((a) => a.room?.key === only) ? only : null) });
  const clear = () => ed.setUi({ overlay: null });

  // colours of a design that has changed would lie
  useEffect(() => {
    if (on && stale) clear();
  }, [on, stale]);

  const look = async () => {
    setBusy(true);
    setErr(null);
    try {
      const own = ed.store.doc;
      const m = await inBackground('space', own, []);
      if (m && ed.store.doc === own) {
        last = { doc: own, map: m };
        paint(m);
      } else if (m) setErr('The design changed meanwhile: look again.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  const toggle = (h: Heat, yes: boolean) => {
    const next = new Set(shown);
    if (yes) next.add(h);
    else next.delete(h);
    shown = next;
    if (map) paint(map);
    again((n) => n + 1);
  };
  const area = on && !stale ? map!.areas.find((a) => a.id === ui.overlay!.selected[0]) : undefined;
  const open = new Set(doc.space?.open ?? []);
  const keepOpen = (key: string, yes: boolean) => {
    const rest = [...open].filter((k) => k !== key);
    const list = yes ? [...rest, key] : rest;
    const next = { ...doc.space, open: list };
    if (!list.length) delete (next as { open?: string[] }).open;
    const r = ed.run(setSpaceBrief(Object.keys(next).length ? next : null));
    if (r.ok) void look();
    else setErr(r.error ?? 'That did not work.');
  };
  const u = doc.units;
  const rooms = map ? [...new Map(map.areas.flatMap((a) => (a.room ? [[a.room.key, a.room.name] as const] : [])))] : [];
  const yard = useMemo(() => !!doc.levels[0] && envelope(doc, doc.levels[0].id).courtyards.length > 0, [doc]);
  return (
    <details className="find-group" id="space-use">
      <summary>
        <b>Use of the floor</b> <span className="fine">{map && !stale ? (map.score.value === null ? '' : `${Math.round(map.score.value)} of 100`) : 'not looked at'}</span>
      </summary>
      <p className="fine">Colours every part of the floor by its use, on the plan and in 3D. The sizes are comfort values of this program or your own, not limits of a code.</p>
      <div className="row wrap">
        <button className="btn small" id="btn-space-map" disabled={disabled || busy} onClick={() => (on ? clear() : map && !stale ? paint(map) : void look())}>
          {busy ? 'Looking…' : on ? 'Remove the colours' : 'Colour the plan'}
        </button>
        <button className="btn small" id="btn-space-improve" disabled={disabled || busy} onClick={() => ed.setUi({ modal: 'space', overlay: null, spaceAt: null })}>
          Find a better use of the floor…
        </button>
        {yard && (
          <button className="btn small" id="btn-courtyard" disabled={disabled || busy} onClick={() => ed.setUi({ modal: 'courtyard', overlay: null })}>
            Width of the courtyard…
          </button>
        )}
      </div>
      <StorageSection disabled={disabled} />
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}
      {map && stale && <p className="note warn">The design changed after this. Colour the plan again.</p>}
      {map && !stale && (
        <>
          <ul className="space-legend" id="space-legend">
            {HEATS.map((h) => {
              const n = map.areas.filter((a) => a.heat === h).length;
              return (
                <li key={h} data-heat={h}>
                  <label>
                    <input type="checkbox" checked={shown.has(h)} onChange={(e) => toggle(h, e.target.checked)} />
                    <i style={{ background: HEAT[h].color }}>{HEAT[h].mark}</i> {HEAT[h].label}
                    <span className="fine">{map.sums[h] > 0 ? formatArea(map.sums[h], u) : n ? `${n} ${n === 1 ? 'place' : 'places'}` : 'none'}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <label className="row">
            Room{' '}
            <select
              id="space-room"
              value={rooms.some(([k]) => k === only) ? only! : ''}
              onChange={(e) => {
                only = e.target.value || null;
                paint(map);
                again((n) => n + 1);
              }}
            >
              <option value="">Every room</option>
              {rooms.map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {on && !area && <p className="fine">Click a coloured area on the plan to see why it has its colour.</p>}
          {area && (
            <div className="note" id="space-area" data-heat={area.heat}>
              <b>{area.title}</b>
              {area.room && `, ${area.room.name}`}: {formatArea(area.areaMm2, u)}
              {area.spareMm2 > 0 && area.spareMm2 < area.areaMm2 - 1 && `, ${formatArea(area.spareMm2, u)} of it of no use now`}
              <div>{area.about}</div>
              {area.rects.length === 1 && (
                <div className="fine" id="space-area-size">
                  {formatLength(area.rects[0]!.maxX - area.rects[0]!.minX, u)} × {formatLength(area.rects[0]!.maxY - area.rects[0]!.minY, u)}
                </div>
              )}
              {area.ideas.length > 0 && (
                <ul>
                  {area.ideas.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              )}
              {area.heat !== 'good' && area.heat !== 'bad' && area.counted && map!.centsPerMm2 > 0 && (
                <div className="fine" id="space-area-cost">
                  This floor is about ${Math.round((area.areaMm2 * map!.centsPerMm2) / 100).toLocaleString('en-US')} of the estimate, at the average of the whole design. Leaving it out would save less: most of the cost is not the floor.
                </div>
              )}
              {area.heat !== 'good' && area.heat !== 'use' && !area.findingId && (
                <button className="btn small" id="btn-space-here" disabled={disabled} onClick={() => ed.setUi({ modal: 'space', overlay: null, spaceAt: { name: `${area.title}${area.room ? `, ${area.room.name}` : ''}`, levelId: area.levelId, rects: area.rects } })}>
                  Look for a better use of this part…
                </button>
              )}
              {area.room && area.heat !== 'bad' && area.heat !== 'good' && area.heat !== 'way' && area.heat !== 'use' && (
                <label className="check">
                  <input type="checkbox" id="space-keep-open" checked={open.has(area.room.key)} onChange={(e) => keepOpen(area.room!.key, e.target.checked)} /> Leave the open floor of this room as it is on purpose
                </label>
              )}
              {area.findingId && (
                <button className="btn small" id="btn-space-finding" disabled={disabled} onClick={() => toFinding(area.findingId!)}>
                  Show it in the list, with its correction
                </button>
              )}
            </div>
          )}
          <FloorAccountTable map={map} doc={doc} again={() => again((n) => n + 1)} />
          <details>
            <summary>
              The score by part <span className="fine">{map.score.value === null ? 'nothing to measure' : `${Math.round(map.score.value)} of 100: ${scoreBand(map.score.value)[2].toLowerCase()}`}</span>
            </summary>
            <ul className="checks" id="space-score">
              {map.score.parts.map((p) => (
                <li key={p.part} data-part={p.part}>
                  <b>{p.label}</b> <span className="fine">{p.value === null ? 'not measured here' : `${Math.round(p.value)} of 100, counts ${Math.round(p.share * 100)} %`}</span>
                  {p.why.length > 0 && (
                    <ul className="fine">
                      {[...p.why].sort((a, b) => b.points - a.points).slice(0, 4).map((w) => (
                        <li key={w.text}>{w.text}</li>
                      ))}
                      {p.why.length > 4 && <li>and {p.why.length - 4} more</li>}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            <h4>By storey and room</h4>
            <ul className="checks" id="space-places">
              {map.places.filter((p) => !p.room).map((floor) => (
                <li key={floor.levelId}>
                  <b>{doc.levels.find((l) => l.id === floor.levelId)?.name ?? 'Storey'}</b> <span className="fine">{placeText(floor.value)}</span>
                  <ul className="fine">
                    {map.places.filter((p) => p.room && p.levelId === floor.levelId).sort((a, b) => (a.value ?? 101) - (b.value ?? 101)).map((p) => (
                      <li key={p.room!.key}>
                        {p.room!.name}: {placeText(p.value)}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            <p className="fine">A room is scored by its size, its free floor, its furniture and its daylight; a storey by its halls as well. Neighbours, pipes and steel count for the whole home only.</p>
            <p className="fine">The score says nothing about safety, a code or the structure.{map.score.mustSolve.length > 0 && ` ${map.score.mustSolve.length} ${map.score.mustSolve.length === 1 ? 'point has' : 'points have'} to be solved whatever it is.`}</p>
          </details>
        </>
      )}
      <RoomRelationsSection disabled={disabled || busy} measured={mine && !stale ? mine.map.relations : null} measure={() => void look()} />
      <UseDistancesSection disabled={disabled || busy} />
    </details>
  );
}

const placeText = (v: number | null) => (v === null ? 'nothing to measure' : `${Math.round(v)} of 100, ${scoreBand(v)[2].toLowerCase()}`);

/** What the floor is for, by storey, with the figures of the design as it was beside it. */
function FloorAccountTable({ map, doc, again }: { map: SpaceMap; doc: Design; again: () => void }) {
  const [level, setLevel] = useState('');
  const u = doc.units;
  const now = map.account.find((a) => (a.levelId ?? '') === level) ?? map.account.at(-1);
  if (!now) return null;
  const share = map.shares.find((x) => x.levelId === now.levelId);
  const before = was?.id === doc.id ? was.account.find((a) => a.levelId === now.levelId) : undefined;
  const cell = (mm2: number, of: number) => `${formatArea(mm2, u)}${of > 0 ? `, ${mm2 > 0 && mm2 < 0.005 * of ? 'under 1' : Math.round((100 * mm2) / of)}\u00a0%` : ''}`;
  const rows: [string, string, string, number, number | undefined][] = FLOOR_USE_KINDS.filter((k) => now.uses[k] >= 0.05e6 || (before?.uses[k] ?? 0) >= 0.05e6).map((k) => [k, FLOOR_USES[k].label, FLOOR_USES[k].about, now.uses[k], before?.uses[k]]);
  return (
    <details id="space-account" open={opened} onToggle={(e) => (opened = e.currentTarget.open)}>
      <summary>
        What the floor is for <span className="fine">{formatArea(now.finishedMm2, u)}</span>
      </summary>
      {map.account.length > 2 && (
        <label className="row">
          Floor{' '}
          <select id="space-level" value={now.levelId ?? ''} onChange={(e) => setLevel(e.target.value)}>
            <option value="">Whole home</option>
            {map.account.slice(0, -1).map((a) => (
              <option key={a.levelId} value={a.levelId!}>
                {doc.levels.find((l) => l.id === a.levelId)?.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <table className="qty">
        <thead>
          <tr>
            <th scope="col">Used for</th>
            <th scope="col">Floor</th>
            {before && <th scope="col">Before</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, label, about, a, b]) => (
            <tr key={k} data-use={k} title={about}>
              <th scope="row">{label}</th>
              <td>{cell(a, now.finishedMm2)}</td>
              {before && <td>{cell(b ?? 0, before.finishedMm2)}</td>}
            </tr>
          ))}
          <tr>
            <th scope="row">Finished floor</th>
            <td>{formatArea(now.finishedMm2, u)}</td>
            {before && <td>{formatArea(before.finishedMm2, u)}</td>}
          </tr>
        </tbody>
      </table>
      <p className="fine">
        Each part of the floor once. Over it lie furniture and fixtures, {formatArea(now.furnitureMm2, u)}, and the free floor to use them, {formatArea(now.operatingMm2, u)}. Walls and linings take {formatArea(now.wallsMm2, u)} of the {formatArea(now.grossMm2, u)} the containers cover
        {now.overStairsMm2 > 0 && `, openings over stairs ${formatArea(now.overStairsMm2, u)}`}.
        {now.outdoors.courtyardMm2 + now.outdoors.deckMm2 + now.outdoors.coveredMm2 > 0 && ` Outdoors: ${[[now.outdoors.courtyardMm2, 'courtyard'], [now.outdoors.deckMm2, 'decks and patios'], [now.outdoors.coveredMm2, 'under roofs of their own']].filter(([a]) => (a as number) > 0).map(([a, t]) => `${formatArea(a as number, u)} ${t}`).join(', ')}.`}
      </p>
      {share && (
        <p className="fine" id="space-shares">
          Halls {Math.round(100 * share.hallShare)} %: {RATINGS[share.halls].toLowerCase()}. Floor of no use {Math.round(100 * share.unusedShare)} %: {RATINGS[share.unused].toLowerCase()}. {share.reasons.join(' ')}
        </p>
      )}
      <div className="row wrap">
        <button
          className="btn small"
          id="btn-space-keep"
          onClick={() => {
            was = { id: doc.id, account: map.account, score: map.score.value };
            again();
          }}
        >
          Keep these figures to compare
        </button>
        {before && was!.score !== null && map.score.value !== null && (
          <span className="fine" id="space-was">
            Score before {Math.round(was!.score)}, now {Math.round(map.score.value)}
          </span>
        )}
      </div>
    </details>
  );
}

let kept: { doc: Design; plan: StoragePlan } | null = null;
/** Where things are kept, and where what is missing would fit. */
function StorageSection({ disabled }: { disabled: boolean }) {
  const ed = useEditor();
  const doc = useStore().doc;
  const [, again] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const plan = kept?.doc === doc ? kept.plan : null;
  const u = doc.units;
  const look = async () => {
    setBusy(true);
    setErr(null);
    try {
      const own = ed.store.doc;
      const p = await inBackground('storage', own, []);
      if (p) kept = { doc: own, plan: p };
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
    again((n) => n + 1);
  };
  const add = (which: StoragePlan['places']) => {
    const r = ed.run(addEntities(which.map((p) => p.item), which.length === 1 ? 'Add storage' : `Add storage in ${which.length} places`));
    if (r.ok) void look();
    else setErr(r.error ?? 'That did not work.');
  };
  const cuft = (mm3: number) => (u === 'metric' ? `${(mm3 / 1e9).toFixed(1)} m³` : `${Math.round(mm3 / 28_316_847)} cu ft`);
  return (
    <details id="storage-plan">
      <summary>
        Storage <span className="fine">{plan ? `${formatArea(plan.areaMm2, u)} of floor` : 'not looked at'}</span>
      </summary>
      <button className="btn small" id="btn-storage" disabled={disabled || busy} onClick={() => void look()}>
        {busy ? 'Looking…' : plan ? 'Look again' : 'Look at the storage'}
      </button>
      {err && (
        <div className="note bad" role="alert">
          {err}
        </div>
      )}
      {plan && (
        <>
          <p>
            Closets, cabinets and shelves people can stand at: {formatArea(plan.areaMm2, u)} of floor, {cuft(plan.volumeMm3)} outside size.
            {plan.people > 0 && ` Comfortable for ${plan.people} ${plan.people === 1 ? 'person' : 'people'}: about ${formatArea(plan.wantMm2, u)} (a value of this program, not a rule).`}
          </p>
          {plan.items.length > 0 && (
            <p className="fine" id="storage-inside">
              Inside, as is usual for pieces of this size: {formatLength(plan.inside.railMm, u)} of rail to hang clothes, {formatLength(plan.inside.shelfMm, u)} of shelf, {plan.inside.drawers} drawers. The product decides.
            </p>
          )}
          {plan.items.length > 0 && (
            <ul className="fine" id="storage-items">
              {plan.items.map((x) => (
                <li key={x.id}>
                  {STORAGE_USES[x.use].label}: {inText(x.label)} in {x.room}, {formatArea(x.areaMm2, u)}
                  {x.railMm > 0 && `, ${formatLength(x.railMm, u)} of rail`}
                  {x.shelfMm > 0 && `, ${formatLength(x.shelfMm, u)} of shelf`}
                  {x.drawers > 0 && `, ${x.drawers} drawers`}
                  {!x.reached && ', nobody can stand before it: not counted'}
                </li>
              ))}
            </ul>
          )}
          {plan.places.length > 0 && (
            <>
              <b>Would fit, as drawn</b>
              <ul className="checks" id="storage-places">
                {plan.places.map((p) => (
                  <li key={p.id}>
                    {p.label} <span className="fine">{p.why}</span>{' '}
                    <button className="btn small" disabled={disabled || busy} onClick={() => add([p])}>
                      Add
                    </button>
                  </li>
                ))}
              </ul>
              {plan.places.length > 1 && (
                <button className="btn small" id="btn-storage-all" disabled={disabled || busy} onClick={() => add(plan.places)}>
                  Add all {plan.places.length}
                </button>
              )}
            </>
          )}
          {plan.nowhere.length > 0 && <p className="fine">No free place found with the furniture as it stands: {plan.nowhere.map((x) => x.toLowerCase()).join(', ')}. “Find a better use of the floor” also moves things.</p>}
          {plan.underStairs.map((q, i) => (
            <p className="fine" key={i}>
              Under the stairs about {formatArea(q.areaMm2, u)} is {u === 'metric' ? '1.2 m' : '4 ft'} high or more: room for shelves or a closet. Fire protection of that space is a question for the building department.
            </p>
          ))}
          {plan.remarks.map((x) => (
            <p className="fine" key={x}>
              {x}
            </p>
          ))}
        </>
      )}
    </details>
  );
}
