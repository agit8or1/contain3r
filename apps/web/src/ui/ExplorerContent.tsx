/** Where the money goes: a plan to click, the estimate cut five ways, and choices counted at once (cost directive, section 64). */
import { useDeferredValue, useMemo, useState } from 'react';
import { applyWhatIf, costByWork, costOf, costStages, designFacts, planCost, roomCosts, unpricedWork, whatIf, whatIfChoices, withAdded, type CostShift, type WhatIf } from '@contain3r/reports';
import { BUILD_WAYS, FINISHES, FINISH_LEVELS, FURNITURE_DEFS, OPENING_DEFS, SUPPLY_KINDS, formatArea, type Design, type Entity } from '@contain3r/model/v4';
import { designSnapshot } from '@contain3r/engine';
import { entityRect } from '@contain3r/geometry';
import { takeSavings } from '@contain3r/editor-core';
import { BarTable } from './CostParts';
import { useEditor, useStore } from './hooks';

const usd = (c: number) => `${c < 0 ? '−' : ''}$${(Math.round(Math.abs(c) / 100)).toLocaleString('en-US')}`;
const more = (c: number) => (c === 0 ? 'no change' : c > 0 ? `${usd(c)} more` : `${usd(-c)} less`);
const SF = 92_903.04;
type Cut = 'rooms' | 'work' | 'groups' | 'stages' | 'containers';
const CUTS: Readonly<Record<Cut, string>> = { rooms: 'room', containers: 'container', work: 'trade', groups: 'part of the home', stages: 'stage' };

const nameOf = (e: Entity, marks: ReadonlyMap<string, string>): string | null =>
  e.kind === 'container' ? `Container ${marks.get(e.id) ?? ''}`.trim() : e.kind === 'opening' ? OPENING_DEFS[e.type].label : e.kind === 'furniture' ? FURNITURE_DEFS[e.type].label : e.kind === 'wall' ? 'Interior wall' : e.kind === 'join' ? 'Opening between two containers' : null;

export function ExplorerContent() {
  const doc = useStore().doc;
  const c = useMemo(() => planCost(doc), [doc]);
  const facts = useMemo(() => designFacts(doc), [doc]);
  const rooms = useMemo(() => roomCosts(doc, c, facts), [doc, c, facts]);
  const marks = useMemo(() => designSnapshot(doc).marks.containers, [doc]);
  const [pick, setPick] = useState<string | null>(null);
  const [cut, setCut] = useState<Cut>('rooms');
  const [level, setLevel] = useState(doc.levels[0]?.id ?? '');
  if (!c.containers) return <p id="explorer-none">There is no container yet, so there is nothing to price.</p>;
  const open = unpricedWork(c);
  const rate = new Map(rooms.rooms.map((r) => [r.key, r.cents / Math.max(1, r.areaMm2 / SF)]));
  const top = Math.max(1, ...rate.values());
  const here = facts.rooms.filter((r) => r.room.levelId === level);
  const things = Object.values(doc.entities).filter((e) => e.levelId === level && nameOf(e, marks));
  const boxes = things.filter((e) => e.kind === 'container').flatMap((e) => entityRect(doc, e) ?? []);
  const [x0, y0, x1, y1] = [Math.min(...boxes.map((b) => b.minX)), Math.min(...boxes.map((b) => b.minY)), Math.max(...boxes.map((b) => b.maxX)), Math.max(...boxes.map((b) => b.maxY))];
  const order = { container: 0, join: 1, wall: 2, furniture: 3, opening: 4 } as Readonly<Record<string, number>>;
  return (
    <div id="explorer">
      <p><b>{usd(c.totalCents)}</b> is priced so far, between {usd(c.lowCents)} and {usd(c.highCents)}.{c.added.length > 0 && ` With your percentages it is ${usd(withAdded(c))}.`}{open.length > 0 && <> <b>{open.length} kinds of work have no price</b> and are in none of these figures.</>}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <section aria-label="Plan by cost">
          {doc.levels.length > 1 && <label>Floor <select value={level} onChange={(e) => { setLevel(e.target.value); setPick(null); }}>{doc.levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
          {boxes.length > 0 && (
            <svg id="explorer-plan" viewBox={`${x0 - 300} ${y0 - 300} ${x1 - x0 + 600} ${y1 - y0 + 600}`} style={{ width: '100%', maxHeight: 420 }} role="img" aria-label="Plan of the floor; the rooms are more strongly colored the more they cost for each square foot. The list beside it has the same things.">
              {here.flatMap((r) => r.room.rects.map((q, i) => <rect key={`${r.room.key}-${i}`} data-room={r.room.key} x={q.minX} y={q.minY} width={q.maxX - q.minX} height={q.maxY - q.minY} fill="var(--accent, #3b82f6)" fillOpacity={0.08 + 0.72 * ((rate.get(r.room.key) ?? 0) / top)} onClick={() => setPick(`room:${r.room.key}`)} style={{ cursor: 'pointer' }} />))}
              {[...things].sort((a, b) => order[a.kind]! - order[b.kind]!).map((e) => {
                const q = entityRect(doc, e);
                if (!q || e.kind === 'join') return null;
                const line = e.kind === 'container';
                return <rect key={e.id} data-thing={e.id} x={q.minX} y={q.minY} width={Math.max(60, q.maxX - q.minX)} height={Math.max(60, q.maxY - q.minY)} fill={pick === e.id ? 'var(--warn, #f59e0b)' : line ? 'none' : e.kind === 'wall' ? 'currentColor' : 'transparent'} fillOpacity={pick === e.id ? 0.5 : 0.6} stroke={pick === e.id ? 'var(--warn, #f59e0b)' : 'currentColor'} strokeWidth={line ? 50 : 18} {...(line ? { pointerEvents: 'stroke' as const } : {})} onClick={() => setPick(e.id)} style={{ cursor: 'pointer' }}><title>{nameOf(e, marks)}</title></rect>;
              })}
            </svg>
          )}
          <p className="fine">More strongly colored rooms cost more for each square foot, up to {usd(top)}. Finishes and wiring are shared out by floor area; shell, steel and foundation belong to no room.</p>
          <label>Look at <select id="explorer-pick" value={pick ?? ''} onChange={(e) => setPick(e.target.value || null)}>
            <option value="">choose, or click the plan</option>
            <optgroup label="Rooms">{here.map((r) => <option key={r.room.key} value={`room:${r.room.key}`}>{r.name}</option>)}</optgroup>
            <optgroup label="Parts">{numbered(things, marks).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</optgroup>
          </select></label>
          {pick && <Picked doc={doc} pick={pick} c={c} rooms={rooms} name={doc.entities[pick] ? nameOf(doc.entities[pick], marks)! : ''} />}
        </section>
        <section aria-label="Cost by part">
          <label>Cost by <select id="explorer-by" value={cut} onChange={(e) => setCut(e.target.value as Cut)}>{Object.entries(CUTS).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
          <Breakdown cut={cut} doc={doc} c={c} rooms={rooms} marks={marks} />
          {open.length > 0 && <details id="explorer-open"><summary>{open.length} kinds of work without a price</summary><ul>{open.map((o) => <li key={o.label}>{o.label}</li>)}</ul></details>}
        </section>
      </div>
      <Try doc={doc} c={c} />
    </div>
  );
}
/** two toilets are two entries in a list */
function numbered(things: readonly Entity[], marks: ReadonlyMap<string, string>): [string, string][] {
  const all = new Map<string, number>();
  for (const e of things) { const n = nameOf(e, marks)!; all.set(n, (all.get(n) ?? 0) + 1); }
  const at = new Map<string, number>();
  return things.map((e): [string, string] => { const n = nameOf(e, marks)!; at.set(n, (at.get(n) ?? 0) + 1); return [e.id, all.get(n)! > 1 ? `${n} ${at.get(n)}` : n]; }).sort((a, b) => a[1].localeCompare(b[1], 'en', { numeric: true }));
}
function Lines({ rows, signed = false }: { rows: readonly CostShift[]; signed?: boolean }) {
  return (
    <ul className="fine">
      {rows.slice(0, 14).map((r) => (
        <li key={`${r.key}${r.unit}`}>
          <details><summary>{r.label}: <b>{signed ? more(r.cents) : usd(r.cents)}</b></summary>{r.quantity !== 0 && `${Math.round(Math.abs(r.quantity) * 10) / 10} ${r.unit}${signed ? (r.quantity > 0 ? ' more' : ' less') : ''}. `}Published or entered range {usd(Math.min(r.lowCents, r.highCents))} to {usd(Math.max(r.lowCents, r.highCents))}. {r.source}</details>
        </li>
      ))}
      {rows.length > 14 && <li>and {rows.length - 14} smaller lines</li>}
    </ul>
  );
}
function Picked({ doc, pick, c, rooms, name }: { doc: Design; pick: string; c: ReturnType<typeof planCost>; rooms: ReturnType<typeof roomCosts>; name: string }) {
  const ed = useEditor();
  const thing = useMemo(() => (pick.startsWith('room:') || !doc.entities[pick] ? null : costOf(doc, pick, c)), [doc, pick, c]);
  const room = pick.startsWith('room:') ? rooms.rooms.find((r) => r.key === pick.slice(5)) : undefined;
  if (room) return (
    <div className="note" id="explorer-picked" data-cents={room.cents}>
      <b>{room.name}: {usd(room.cents)}</b>, {usd(room.cents / Math.max(1, room.areaMm2 / SF))} for each square foot of {formatArea(room.areaMm2, doc.units)}.
      <ul className="fine">{room.lines.slice(0, 14).map((l) => <li key={l.label}>{l.label}: {usd(l.cents)}{l.shared ? ', by its share of the floor' : ''}</li>)}</ul>
    </div>
  );
  if (!thing) return null;
  return (
    <div className="note" id="explorer-picked" data-cents={thing.cents}>
      <b>{name}: {thing.rows.length ? usd(thing.cents) : 'nothing in the estimate changes without it'}</b>{thing.rows.length > 0 && <>, between {usd(Math.min(thing.lowCents, thing.highCents))} and {usd(Math.max(thing.lowCents, thing.highCents))}</>}.
      <p className="fine">This is how much the estimate would fall without it{thing.with ? `, and without the ${thing.with} things that stand in it or belong to it` : ''}. What would take its place is set against it.</p>
      <Lines rows={thing.rows} />
      {thing.unpriced.length > 0 && <p>Goes with it, without a price: {thing.unpriced.join(', ')}.</p>}
      <button className="btn small" onClick={() => { ed.store.setSelection([pick]); ed.setUi({ modal: null }); }}>Show it in the plan</button>
    </div>
  );
}
function Breakdown({ cut, doc, c, rooms, marks }: { cut: Cut; doc: Design; c: ReturnType<typeof planCost>; rooms: ReturnType<typeof roomCosts>; marks: ReadonlyMap<string, string> }) {
  const rows = useMemo(() => {
    const added = c.added.reduce((t, a) => t + a.cents, 0);
    if (cut === 'rooms') return [...rooms.rooms.map((r) => ({ key: r.key, label: r.name, cents: r.cents })), { key: 'rest', label: 'The whole home: shell, steel, foundation, machines', cents: rooms.restCents }];
    if (cut === 'work') return [...costByWork(c).flatMap((w) => (w.cents ? [{ key: w.label, label: w.label, cents: w.cents }] : [])), ...(added ? [{ key: 'added', label: 'Your percentages', cents: added }] : [])];
    if (cut === 'stages') { const s = costStages(c); return [...s.stages.map((x) => ({ key: x.stage as string, label: x.label, cents: x.cents, ...(x.open.length ? { note: `${x.open.length} without a price` } : {}) })), { key: 'whole', label: 'Over the whole job', cents: s.whole.cents }]; }
    if (cut === 'containers') return Object.values(doc.entities).filter((e) => e.kind === 'container').map((e) => ({ key: e.id, label: `${marks.get(e.id) ?? ''} with what stands in it`, cents: costOf(doc, e.id, c).cents })).sort((a, b) => b.cents - a.cents);
    const m = new Map<string, number>();
    for (const r of c.rows) m.set(r.group, (m.get(r.group) ?? 0) + r.cents);
    return [...[...m].map(([label, cents]) => ({ key: label, label, cents })).sort((a, b) => b.cents - a.cents), ...(added ? [{ key: 'added', label: 'Your percentages', cents: added }] : [])];
  }, [cut, doc, c, rooms, marks]);
  const total = rows.reduce((t, r) => t + r.cents, 0);
  return (
    <>
      <BarTable id="explorer-rows" head={CUTS[cut][0]!.toUpperCase() + CUTS[cut].slice(1)} rows={rows.filter((r) => r.cents !== 0 || 'note' in r)} total={total} />
      <p className="fine">{cut === 'containers' ? 'Each is what the estimate would fall by without that container. They do not add up to the total: what two share is in both, or in neither.' : `Together ${usd(total)}.`}</p>
    </>
  );
}
function Try({ doc, c }: { doc: Design; c: ReturnType<typeof planCost> }) {
  const ed = useEditor();
  const [now, setW] = useState<WhatIf>({});
  const w = useDeferredValue(now);
  const can = useMemo(() => whatIfChoices(doc), [doc]);
  const any = Object.keys(w).length > 0;
  const r = useMemo(() => (any ? whatIf(doc, w, c) : null), [any, doc, w, c]);
  const set = (k: keyof WhatIf, v: string | number | undefined) => setW((x) => { const { [k]: _was, ...rest } = x; void _was; return (v === undefined || v === '' ? rest : { ...rest, [k]: v }) as WhatIf; });
  const choose = (k: keyof WhatIf, label: string, options: readonly (readonly [string, string])[]) => options.length > 0 && <label style={{ display: 'block' }}>{label} <select data-try={k} value={String(now[k] ?? '')} onChange={(e) => set(k, e.target.value)}><option value="">as it is</option>{options.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>;
  return (
    <section id="explorer-try" aria-label="What if">
      <h3>What if</h3>
      {choose('containers', 'Containers', can.containers.map((k) => [k, SUPPLY_KINDS[k]] as const))}
      {choose('level', 'Level of finish', can.levels.map((k) => [k, FINISH_LEVELS[k].label] as const))}
      {choose('way', 'Who does the work', can.ways.map((k) => [k, BUILD_WAYS[k].label] as const))}
      {choose('floor', 'Floor in every container', can.floors.map((k) => [k, FINISHES[k].label] as const))}
      {can.upgrades > 0 && choose('upgrades', 'Upgrades', [['none', `without the ${can.upgrades} chosen`]])}
      <label style={{ display: 'block' }}>Electricity, $ per kWh <input className="input" data-try="priceKwh" type="number" min={0.01} max={2} step={0.01} style={{ width: 90 }} value={now.priceKwh ?? ''} onChange={(e) => set('priceKwh', e.target.value === '' || !(Number(e.target.value) > 0) ? undefined : Number(e.target.value))} /></label>
      {r && (
        <div className="note" id="explorer-result" role="status" data-cents={r.cents}>
          <b>{r.cents === 0 ? 'The price of the home stays the same.' : `${more(r.cents)}: ${usd(r.thenCents)} in place of ${usd(r.wasCents)}.`}</b>
          {(r.billWas !== r.billThen) && <p>Electricity in a year: {r.billThen === null ? 'not known' : usd(r.billThen * 100)}{r.billWas === null ? '' : ` in place of ${usd(r.billWas * 100)}`}.</p>}
          {w.priceKwh !== undefined && r.billThen === null && <p>What electricity costs in a year is not known yet: its use is not entered.</p>}
          {r.reserveCents !== 0 && <p>To lay aside each year: {more(r.reserveCents)}.</p>}
          {r.opens.length > 0 && <p><b>Comes with it, without a price:</b> {r.opens.join(', ')}.</p>}
          {r.problems.length > 0 && <><p><b>New in the checks:</b></p><ul>{r.problems.map((p) => <li key={p}>{p}</li>)}</ul></>}
          <Lines rows={r.rows} signed />
          <button className="btn" id="explorer-keep" onClick={() => { if (!ed.store.startTrial()) return ed.toast('Another trial is open: apply or cancel it first.'); const ok = ed.run(takeSavings(applyWhatIf(doc, now), 'What if')); if (ok.ok) ed.setUi({ modal: null }); else ed.store.cancelTrial(); }}>Try it on the design</button>
        </div>
      )}
      <p className="fine">Roof, hinged doors, windows and openings in the steel change the layout: they are worked out and checked under <button className="linklike" onClick={() => ed.setUi({ modal: 'allowances' })}>Save money</button>.</p>
    </section>
  );
}
