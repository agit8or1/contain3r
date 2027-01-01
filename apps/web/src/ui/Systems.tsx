/** Network and security, and solar, battery and backup: what a person knows about them, and what the plan says. */
import { useMemo, useState } from 'react';
import { READING_RANGE, SOLAR_MOUNTS, SYSTEM_RANGES, formatLength, parseLength, readingOk, systemFigureOk, wattsOk, type Design, type SolarMount, type SystemFigure } from '@contain3r/model/v4';
import { circuits, loadEstimate, networkSurvey, powerSurvey } from '@contain3r/engine';
import { setNetwork, setPower } from '@contain3r/editor-core';
import { useEditor, useStore } from './hooks';

function Figure({ id, label, k, value, doc, length, unit, onSave }: { id: string; label: string; k: SystemFigure; value: number | undefined; doc: Design; length?: boolean; unit?: string; onSave: (v: number | undefined) => void }) {
  const [bad, setBad] = useState(false);
  const scale = unit === 'kWh' || unit === 'kW' ? 1000 : 1;
  const shown = value === undefined ? '' : length ? formatLength(value, doc.units) : String(value / scale);
  const [lo, hi] = SYSTEM_RANGES[k];
  const word = (v: number) => (length ? formatLength(v, doc.units) : `${(v / scale).toLocaleString('en-US')}${unit ? ` ${unit}` : ''}`);
  return (
    <div className="site-row">
      <label>
        <span>{label}{unit ? `, ${unit}` : ''}</span>
        <input id={id} key={shown} defaultValue={shown} aria-invalid={bad} aria-describedby={bad ? `${id}-bad` : undefined} placeholder="not known" onBlur={(e) => {
          const text = e.target.value.trim();
          if (text === shown) return setBad(false);
          const v = !text ? undefined : length ? parseLength(text, doc.units === 'metric' ? 'mm' : 'ft') : Number(text.replaceAll(',', '')) * scale;
          const ok = v === undefined || systemFigureOk(k, v);
          setBad(!ok);
          if (ok) onSave(v ?? undefined);
        }} />
      </label>
      {bad && <p className="note bad" role="alert" id={`${id}-bad`}>Enter {k === 'panels' ? 'a whole number, ' : ''}{word(lo)} to {word(hi)}, or leave it empty.</p>}
    </div>
  );
}
function Words({ id, label, value, onSave }: { id: string; label: string; value: string | undefined; onSave: (v: string | undefined) => void }) {
  return (
    <div className="site-row">
      <label>
        <span>{label}</span>
        <input id={id} key={value ?? ''} defaultValue={value ?? ''} maxLength={300} onBlur={(e) => { const v = e.target.value.trim(); if (v !== (value ?? '')) onSave(v || undefined); }} />
      </label>
    </div>
  );
}

export function SystemsSection() {
  const ed = useEditor();
  const doc = useStore().doc;
  const [err, setErr] = useState<string | null>(null);
  const run = (m: ReturnType<typeof setNetwork>) => { const r = ed.run(m); setErr(r.ok ? null : `Not changed: ${r.error}`); };
  const net = useMemo(() => networkSurvey(doc), [doc]);
  const power = useMemo(() => powerSurvey(doc), [doc]);
  const load = useMemo(() => loadEstimate(doc), [doc]);
  const names = useMemo(() => circuits(doc).map((c) => c.name), [doc]);
  const n = doc.network ?? {};
  const p = doc.power ?? {};
  const chosen = p.critical ?? {};
  const keep = (name: string, v: number | null | undefined) => {
    const next = { ...chosen };
    if (v === undefined) delete next[name];
    else next[name] = v;
    run(setPower({ critical: Object.keys(next).length ? next : undefined }));
  };
  return (
    <div className="section" id="systems">
      {err && <div className="note bad" role="alert">{err}</div>}
      <details id="systems-network" open={!!net}>
        <summary>Network and security</summary>
        <p className="fine">Optional. Place a cabinet, access points, cameras and the rest from the library under Electrical. The plans then list a cable to each.</p>
        <Figure id="net-open" label="An access point reaches in the open" k="openMm" value={n.openMm} doc={doc} length onSave={(v) => run(setNetwork({ openMm: v }))} />
        <Figure id="net-steel" label="And behind one steel wall" k="behindSteelMm" value={n.behindSteelMm} doc={doc} length onSave={(v) => run(setNetwork({ behindSteelMm: v }))} />
        <Words id="net-source" label="From: data sheet, or who measured" value={n.source} onSave={(v) => run(setNetwork({ source: v }))} />
        {net && net.points.length > 0 && (
          <>
            <p className="fine">An approximation, no radio survey: steel walls stop most of the signal. What you measure in a room counts before it.</p>
            <ul id="net-cover" className="plain">
              {net.cover.map((c) => (
                <li key={c.key} data-state={c.state} className="site-row">
                  <label>
                    <span>{c.name}: {c.state === 'reading' ? 'measured' : c.state === 'expected' ? 'expected' : c.state === 'doubtful' ? 'doubtful' : 'not known'}
                    {c.distanceMm !== null && `, ${formatLength(c.distanceMm, doc.units)} away, ${c.steel ? `${c.steel} steel wall${c.steel === 1 ? '' : 's'}` : 'no steel'} between`}</span>
                    <input aria-label={`Measured in ${c.name}, dBm`} placeholder="dBm" key={String(c.dbm ?? '')} defaultValue={c.dbm ?? ''} onBlur={(e) => {
                      const t = e.target.value.trim();
                      if (t === String(c.dbm ?? '')) return;
                      const v = Number(t);
                      if (t && !readingOk(v)) return setErr(`Not changed: a reading is ${READING_RANGE[0]} to ${READING_RANGE[1]} dBm`);
                      const next = { ...n.readings };
                      if (t) next[c.key] = v;
                      else delete next[c.key];
                      run(setNetwork({ readings: Object.keys(next).length ? next : undefined }));
                    }} />
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
      </details>
      {load && (
        <details id="systems-load">
          <summary>Electrical load: {load.missing.length ? 'at least ' : 'about '}{Math.ceil(load.amps)} A</summary>
          <p className="fine">Put in what each takes by its data plate. Without all of them this is a least value. The electrician calculates the service by the code at your place.</p>
          <Figure id="service-amps" label="Service named by the utility or electrician" unit="A" k="serviceAmps" value={p.serviceAmps} doc={doc} onSave={(v) => run(setPower({ serviceAmps: v }))} />
          {load.items.map((i) => (
            <div className="site-row" key={i.id}>
              <label>
                <span>{i.label}{i.place && `, ${i.place}`}{i.why && ` (${i.why})`}</span>
                <input aria-label={`${i.label}${i.place && `, ${i.place}`}, W by the data plate`} placeholder="W" key={String(p.ratings?.[i.id])} defaultValue={p.ratings?.[i.id] ?? ''} onBlur={(e) => {
                  const t = e.target.value.trim();
                  if (t === String(p.ratings?.[i.id] ?? '')) return;
                  const v = Number(t);
                  if (t && !wattsOk(v)) return setErr('Not changed: enter watts from 0 to 50,000, or leave it empty');
                  const next = { ...p.ratings };
                  if (t) next[i.id] = v;
                  else delete next[i.id];
                  run(setPower({ ratings: Object.keys(next).length ? next : undefined }));
                }} />
              </label>
            </div>
          ))}
          <p id="load-result" className={load.enough === false ? 'note bad' : 'fine'}>
            {load.enough === false ? `More than the ${load.serviceAmps} A entered.` : load.enough ? `Within the ${load.serviceAmps} A entered.` : load.missing.length ? `Not entered: ${[...new Set(load.missing)].join(', ')}.` : 'No service is entered: none is assumed to be enough.'}
          </p>
        </details>
      )}
      <details id="systems-power" open={!!power}>
        <summary>Solar, battery and backup</summary>
        <p className="fine">Optional. Figures from data sheets; the program makes up none. Place inverter, battery, generator and switch from the library under Electrical.</p>
        <div className="site-row">
          <label>
            <span>Solar panels</span>
            <select id="solar-mount" value={p.mount ?? ''} onChange={(e) => run(setPower({ mount: (e.target.value || undefined) as SolarMount | undefined }))}>
              <option value="">None, or not decided</option>
              {(Object.keys(SOLAR_MOUNTS) as SolarMount[]).map((k) => <option key={k} value={k}>{SOLAR_MOUNTS[k].label}</option>)}
            </select>
          </label>
        </div>
        {p.mount && (
          <>
            <Figure id="solar-panels" label="Number of panels" k="panels" value={p.panels} doc={doc} onSave={(v) => run(setPower({ panels: v }))} />
            <Figure id="solar-watts" label="Each gives" unit="W" k="panelWatts" value={p.panelWatts} doc={doc} onSave={(v) => run(setPower({ panelWatts: v }))} />
            <Figure id="solar-width" label="Each is wide" k="panelWidthMm" value={p.panelWidthMm} doc={doc} length onSave={(v) => run(setPower({ panelWidthMm: v }))} />
            <Figure id="solar-length" label="Each is long" k="panelLengthMm" value={p.panelLengthMm} doc={doc} length onSave={(v) => run(setPower({ panelLengthMm: v }))} />
          </>
        )}
        <Figure id="battery-kwh" label="Battery gives back" unit="kWh" k="batteryWh" value={p.batteryWh} doc={doc} onSave={(v) => run(setPower({ batteryWh: v }))} />
        <Figure id="generator-kw" label="Generator gives" unit="kW" k="generatorWatts" value={p.generatorWatts} doc={doc} onSave={(v) => run(setPower({ generatorWatts: v }))} />
        <Words id="power-source" label="From which data sheets" value={p.source} onSave={(v) => run(setPower({ source: v }))} />
        {(names.length > 0 || Object.keys(chosen).length > 0) && (
          <details id="power-critical">
            <summary>Stays on when the grid is down <span className="fine">{Object.keys(chosen).length}</span></summary>
            {[...new Set([...names, ...Object.keys(chosen)])].map((name) => (
              <div className="site-row" key={name}>
                <label>
                  <input type="checkbox" checked={name in chosen} onChange={(e) => keep(name, e.target.checked ? null : undefined)} /> {name}{!names.includes(name) && ' (no longer on the plans)'}
                </label>
                {name in chosen && (
                  <input aria-label={`What runs on ${name}, W`} placeholder="W" key={String(chosen[name])} defaultValue={chosen[name] ?? ''} onBlur={(e) => {
                    const t = e.target.value.trim();
                    if (t === String(chosen[name] ?? '')) return;
                    const v = t ? Number(t) : null;
                    if (!wattsOk(v)) return setErr('Not changed: enter watts from 0 to 50,000, or leave it empty');
                    keep(name, v);
                  }} />
                )}
              </div>
            ))}
          </details>
        )}
        {power && (
          <div id="power-result">
            {power.hours !== null && <p>The battery alone keeps these on for {power.hours.toFixed(1)} hours at most.</p>}
            {power.generatorShort && <p className="note warn">More stays on than the generator gives.</p>}
            {power.open.length > 0 && <p className="fine">Still open: {power.open.join('; ')}.</p>}
            {power.reviews.map((r) => <p className="fine" key={r}>{r}</p>)}
          </div>
        )}
      </details>
    </div>
  );
}
