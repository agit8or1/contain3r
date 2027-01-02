/**
 * Sound (owner's brief 2026-12-30, section 5): the ways of noise into the bedrooms, what is chosen against each, and the
 * test report behind it. Below it a mat for ringing steel panels, worked out beside the quantities and never in them.
 */
import { useMemo } from 'react';
import {
  formatArea, formatLength, FACE_SIDES, PANEL_REVIEWS, PANEL_REVIEW_LABELS, SOUND_MEASURES, SOUND_MEASURE_DEFS, SOUND_TOPIC_LABELS, containerLabel, examplePanel,
  type AcousticsDesign, type Design, type PanelTreatment, type SoundChoice, type SoundEvidence,
} from '@contain3r/model/v4';
import { editAcoustics, type Mutation } from '@contain3r/editor-core';
import { money } from '../format';
import { noiseSources, panelEstimate, soundSurvey, type SoundPath } from '@contain3r/engine';
import { quietWays } from '@contain3r/reports';

const WORDS = { failed: 'Defeated', unverified: 'Not verified', documented: 'Report named' } as const;

export function SoundPart({ doc, run }: { doc: Design; run: (m: Mutation) => void }) {
  const s = useMemo(() => soundSurvey(doc), [doc]);
  const near = useMemo(() => noiseSources(doc), [doc]);
  const ways = useMemo(() => quietWays(doc), [doc]);
  if (s.state === 'not-applicable' && !doc.acoustics) return null;
  return (
    <div id="sound" data-state={s.state}>
      <h3>Sound</h3>
      <p>{s.text}</p>
      {s.paths.map((p) => (
        <Way key={p.id} p={p} choices={doc.acoustics?.choices} run={run} />
      ))}
      {near.length > 0 && (
        <div id="sound-sources">
          <h4>Machines and pipes near bedrooms</h4>
          <ul>{near.map((n) => <li key={`${n.what}|${n.id}|${n.roomKey}`}>{n.text}{n.what === 'outdoor-unit' ? ` It is ${formatLength(n.distanceMm, doc.units)} away.` : ''} <span className="fine">{n.help}</span></li>)}</ul>
        </div>
      )}
      {ways.length > 0 && (
        <details id="sound-costs">
          <summary>What quieter walls cost</summary>
          <p className="fine">Ideas with a published average price, not tested assemblies. Only a test report of the same build-up gives a rating. Without a price on record: {ways[0]!.open.join(', ')}.</p>
          <table className="qty">
            <thead><tr><th>Between</th><th>{ways[0]!.ways[0]!.label}</th><th>{ways[0]!.ways[1]!.label}</th><th>Floor lost by the board</th></tr></thead>
            <tbody>{ways.map((w) => <tr key={w.id}><th scope="row">{w.loud} and {w.quiet}</th>{w.ways.map((x) => <td key={x.id}>{money(x.midCents)}</td>)}<td>{formatArea(w.ways[1]!.lostMm2, doc.units)}</td></tr>)}</tbody>
          </table>
        </details>
      )}
      {s.rain && <p className="fine">Rain on the steel roof can be heard in: {s.rain.rooms.join(', ')}. How loud it gets depends on the whole roof and is not known here.</p>}
      <p className="fine">Sound absorbing panels make a room echo less. They do not keep noise out of the next one. Warmth is a matter of the insulation layers above.</p>
      <Mat doc={doc} run={run} />
    </div>
  );
}

function Way({ p, choices, run }: { p: SoundPath; choices: AcousticsDesign['choices']; run: (m: Mutation) => void }) {
  const first = choices?.[p.hosts[0]!];
  // what is chosen counts for every wall or floor between the two rooms
  const change = (label: string, fn: (c: SoundChoice) => void) =>
    run(
      editAcoustics(label, (a) => {
        a.choices ??= {};
        for (const h of p.hosts) fn((a.choices[h] ??= { measures: [] }));
      }),
    );
  const evidence = (more: Partial<SoundEvidence>) =>
    change('test report', (c) => {
      const e = { report: '', ...c.evidence, ...more };
      if (!e.report.trim()) delete c.evidence;
      else c.evidence = { report: e.report.trim(), ...(e.rating?.trim() ? { rating: e.rating.trim() } : {}), ...(e.matches ? { matches: true } : {}) };
    });
  return (
    <details data-path={p.id} data-state={p.state}>
      <summary>
        <b>{WORDS[p.state]}:</b> {p.loud.name} to {p.quiet.name}
        {p.first ? ' (look at this first)' : ''}
      </summary>
      <p className="fine">{SOUND_TOPIC_LABELS[p.topic]}</p>
      {p.bridges.length > 0 && (
        <ul>
          {p.bridges.map((b) => (
            <li key={b.text}>{b.text}</li>
          ))}
        </ul>
      )}
      {SOUND_MEASURES.filter((m) => SOUND_MEASURE_DEFS[m].topics.includes(p.topic)).map((m) => (
        <label key={m} style={{ display: 'block' }}>
          <input
            type="checkbox"
            data-measure={m}
            checked={p.hosts.every((h) => choices?.[h]?.measures.includes(m))}
            onChange={(e) => {
              const on = e.target.checked;
              change(SOUND_MEASURE_DEFS[m].label, (c) => {
                c.measures = on ? [...new Set([...c.measures, m])] : c.measures.filter((x) => x !== m);
              });
            }}
          />{' '}
          {SOUND_MEASURE_DEFS[m].label} <span className="fine">needs {SOUND_MEASURE_DEFS[m].needs}</span>
        </label>
      ))}
      <Text label="Test report" role="report" value={first?.evidence?.report} onSave={(report) => evidence({ report })} />
      {first?.evidence && (
        <>
          <Text label="Result as printed in it" role="rating" value={first.evidence.rating} onSave={(rating) => evidence({ rating })} />
          <label>
            <input type="checkbox" data-role="matches" checked={!!first.evidence.matches} onChange={(e) => evidence({ matches: e.target.checked })} /> I compared it: same layers, framing, fixings and spacing
          </label>
        </>
      )}
      {p.reports.length > 0 && <p>Tested, not measured here: {[...new Set(p.reports)].join('; ')}</p>}
      {p.open.length > 0 && <p className="fine">Not known: {p.open.join('; ')}.</p>}
    </details>
  );
}

function Text({ label, role, value, onSave }: { label: string; role: string; value: string | undefined; onSave: (v: string) => void }) {
  return (
    <div className="row">
      <label>
        {label} <input key={value ?? ''} data-role={role} defaultValue={value ?? ''} maxLength={200} onBlur={(e) => e.target.value !== (value ?? '') && onSave(e.target.value)} />
      </label>
    </div>
  );
}

function Mat({ doc, run }: { doc: Design; run: (m: Mutation) => void }) {
  const p = doc.acoustics?.panel;
  const e = useMemo(() => panelEstimate(doc), [doc]);
  const change = (label: string, fn: (p: PanelTreatment) => void) => run(editAcoustics(label, (a) => a.panel && fn(a.panel)));
  if (!p || !e)
    return (
      <button className="btn small" id="btn-mat" onClick={() => run(editAcoustics('compare a mat', (a) => void (a.panel = examplePanel())))}>
        Compare a mat for ringing steel
      </button>
    );
  const number = (label: string, role: string, value: number | undefined, save: (p: PanelTreatment, v: number | undefined) => void) => (
    <label key={role} style={{ display: 'block' }}>
      {label}{' '}
      <input
        key={value ?? ''}
        type="number"
        min={0}
        step="any"
        data-role={role}
        defaultValue={value ?? ''}
        onBlur={(x) => {
          const v = x.target.value === '' ? undefined : Number(x.target.value);
          if (v !== value && !Number.isNaN(v)) change(label.toLowerCase(), (n) => save(n, v));
        }}
      />
    </label>
  );
  const optional = (k: 'wastePct' | 'lbPerSf' | 'hoursPer100Sf') => (n: PanelTreatment, v: number | undefined) => {
    if (v === undefined) delete n[k];
    else n[k] = v;
  };
  const boxes = Object.values(doc.entities).flatMap((c) => (c.kind === 'container' ? [c] : []));
  return (
    <div id="mat" className="note">
      <h4>{p.label}</h4>
      <p>
        For comparison only. It is not in the quantities, the estimate or the plans. It is meant for steel that rings. It does not insulate, and no effect or rating is claimed for it.
      </p>
      {number('Price of a pack, $', 'pack-price', p.packCents / 100, (n, v) => v !== undefined && (n.packCents = Math.round(v * 100)))}
      {number('Sq ft in a pack', 'pack-sf', p.packSf, (n, v) => v && (n.packSf = v))}
      <label style={{ display: 'block' }}>
        Price seen on <input type="date" data-role="price-date" value={p.priceDate} onChange={(x) => x.target.value && change('date of the price', (n) => void (n.priceDate = x.target.value))} /> {p.priceNote}
      </label>
      {number('Waste, %', 'waste', p.wastePct, optional('wastePct'))}
      {number('Weight, lb per sq ft', 'weight', p.lbPerSf, optional('lbPerSf'))}
      {number('Hours for 100 sq ft', 'hours', p.hoursPer100Sf, optional('hoursPer100Sf'))}
      {number('Hourly rate, $', 'rate', p.hourCents === undefined ? undefined : p.hourCents / 100, (n, v) => {
        if (v === undefined) delete n.hourCents;
        else n.hourCents = Math.round(v * 100);
      })}
      <label style={{ display: 'block' }}>
        Add a surface{' '}
        <select
          id="mat-add"
          value=""
          onChange={(x) => {
            const [containerId, at] = JSON.parse(x.target.value) as [string, PanelTreatment['spots'][number]['at']];
            change('surface', (n) => void n.spots.push({ containerId, at, sharePct: 25 }));
          }}
        >
          <option value="">choose</option>
          {boxes.flatMap((c) =>
            ([...FACE_SIDES, 'roof'] as const)
              .filter((at) => !p.spots.some((x) => x.containerId === c.id && x.at === at))
              .map((at) => (
                <option key={`${c.id}${at}`} value={JSON.stringify([c.id, at])}>
                  {containerLabel(c)}, {at === 'roof' ? 'roof' : `side ${at}`}
                </option>
              )),
          )}
        </select>
      </label>
      {p.spots.map((x, i) => {
        const c = doc.entities[x.containerId];
        return (
          <div key={`${x.containerId}${x.at}`} data-spot={`${x.containerId}|${x.at}`}>
            {number(`${c?.kind === 'container' ? containerLabel(c) : 'Removed container'}, ${x.at === 'roof' ? 'roof' : `side ${x.at}`}: part covered, %`, `share-${i}`, x.sharePct, (n, v) => void (v ? (n.spots[i]!.sharePct = v) : n.spots.splice(i, 1)))}
          </div>
        );
      })}
      <p id="mat-sum">
        {e.areaSf.toFixed(1)} sq ft covered, {e.withWasteSf.toFixed(1)} with waste: {e.packs} {e.packs === 1 ? 'pack' : 'packs'}, {money(e.materialCents)}
        {e.weightLb !== null && `, ${e.weightLb.toFixed(0)} lb`}
        {e.labourCents !== null && `, work ${money(e.labourCents)}`}.
      </p>
      <p className="fine">Not included: {e.open.join('; ')}.</p>
      <p id="mat-refused">{e.refused.length ? `Not to be used here as it stands: ${e.refused.join('; ')}.` : 'All documents are named. Whether they allow it is for the professionals who read them.'}</p>
      <details>
        <summary>Documents and trial</summary>
        {PANEL_REVIEWS.map((r) => (
          <Text
            key={r}
            label={PANEL_REVIEW_LABELS[r]}
            role={`doc-${r}`}
            value={p.documents?.[r]}
            onSave={(v) =>
              change('document', (n) => {
                const docs = { ...n.documents };
                if (v.trim()) docs[r] = v.trim();
                else delete docs[r];
                if (Object.keys(docs).length) n.documents = docs;
                else delete n.documents;
              })
            }
          />
        ))}
        <Text
          label="Trial on one panel"
          role="trial"
          value={p.trial}
          onSave={(v) =>
            change('trial', (n) => {
              if (v.trim()) n.trial = v.trim();
              else delete n.trial;
            })
          }
        />
      </details>
      <button className="btn small" id="btn-mat-remove" onClick={() => run(editAcoustics('remove the mat', (a) => void delete a.panel))}>
        Remove the comparison
      </button>
    </div>
  );
}
