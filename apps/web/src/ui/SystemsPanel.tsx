/** The shell in containers against a framed one of the same size (cost directive, section 23). Figures only: framed rooms cannot be drawn here. */
import { useMemo, useState } from 'react';
import { FRAMED_SOURCES, OTHER_SYSTEMS, compareSystems } from '@contain3r/reports';
import { useStore } from './hooks';

const usd = (c: number | null) => (c === null ? 'no price' : `$${(Math.round(c / 10000) * 100).toLocaleString('en-US')}`);

export function SystemsPanel() {
  const doc = useStore().doc;
  const [open, setOpen] = useState(false);
  const x = useMemo(() => (open ? compareSystems(doc) : null), [open, doc]);
  const less = x ? x.containerCents - x.framedCents : 0;
  return (
    <details id="systems" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Containers, or a framed shell of the same size?</summary>
      {open && !x && <p>There is no container yet.</p>}
      {x && (
        <>
          <p id="systems-result">
            By published averages the container shell comes to {usd(x.containerCents)} ({usd(x.containerLowCents)} to {usd(x.containerHighCents)}), a wood-framed one of the same floor to {usd(x.framedCents)}, from {usd(x.framedLowCents)} where framing is cheap: {usd(Math.abs(less))} {less > 0 ? 'less framed' : 'less in containers'}.{' '}
            {x.open ? 'The ranges overlap: which costs less is not known.' : 'The framed figure is an average, and yours can lie above it: ask for a quote of both.'}
          </p>
          <p className="fine">Rooms, services, doors and windows are the same in both and not counted. The framed figures are what builders paid in 2024, without their overhead and profit; insulation is in neither.{x.gaps.length ? ` Of the container shell these have no price, or none for all of it, and come on top: ${x.gaps.join(', ')}.` : ''}</p>
          <table className="qty">
            <thead><tr><th>Part of the shell</th><th>Containers</th><th>Framed</th></tr></thead>
            <tbody>{x.lines.map((l) => <tr key={l.label}><th scope="row">{l.label}</th><td className="n">{usd(l.containerCents)}</td><td className="n">{usd(l.framedCents)}</td></tr>)}</tbody>
          </table>
          {x.parts.length > 0 && (
            <>
              <h4>Containers that keep half of their steel walls or less</h4>
              <p className="fine">What each costs bought, delivered and cut, against a framed piece of the same floor. What joins a frame to a container has no price and needs the engineer. Framed rooms cannot be drawn here yet.</p>
              <table className="qty" id="systems-parts">
                <thead><tr><th>Container</th><th>Walls cut away</th><th>As a container</th><th>Framed</th></tr></thead>
                <tbody>{x.parts.map((p) => <tr key={p.id}><th scope="row">{p.name}</th><td className="n">{Math.round(p.share * 100)}%</td><td className="n">{usd(p.containerCents)}</td><td className="n">{usd(p.framedCents)}</td></tr>)}</tbody>
              </table>
            </>
          )}
          <table className="qty">
            <thead><tr><th>Besides the price</th><th>Containers</th><th>Framed</th></tr></thead>
            <tbody>{x.points.map((p) => <tr key={p.what}><th scope="row">{p.what}</th><td>{p.container}</td><td>{p.framed}</td></tr>)}</tbody>
          </table>
          <ul className="fine">{Object.values(OTHER_SYSTEMS).map((o) => <li key={o.label}>{o.label}: no figure; {o.why}.</li>)}</ul>
          <p className="fine">Sources: {FRAMED_SOURCES.map((s, i) => <span key={s.url}>{i ? '; ' : ''}<a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>, {s.date}</span>)}.</p>
        </>
      )}
    </details>
  );
}
