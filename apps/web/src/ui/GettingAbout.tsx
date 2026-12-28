/** How easy the home has to be to get about in (directive R2 2026-12-27, section 26). */
import { setAccess, setBody } from '@contain3r/editor-core';
import { ACCESS_LEVELS, ACCESS_NUMBERS, BODY_LIMITS, MAX_ACCESS_MM, accessLimits, formatLength, type AccessLevel, type AccessNumber, type Body } from '@contain3r/model/v4';
import { LengthInput } from './Inspector';
import { useEditor, useStore } from './hooks';

export function GettingAbout({ disabled }: { disabled: boolean }) {
  const ed = useEditor();
  const { access, body, units } = useStore().doc;
  const lim = access ? accessLimits(access) : null;
  const keys = Object.keys(ACCESS_NUMBERS) as AccessNumber[];
  const put = (k: keyof Body, v: number | true | undefined): Body => {
    const next: Record<string, number | true> = { ...body };
    if (v === undefined) delete next[k];
    else next[k] = v;
    return next as Body;
  };
  const people = body ? [body.tallMm && `up to ${formatLength(body.tallMm, units)} tall`, body.shoulderMm && `up to ${formatLength(body.shoulderMm, units)} wide`, body.bothSides && 'bed from both sides'].filter(Boolean).join(', ') : 'not looked at';
  return (
    <>
    <details id="people-size">
      <summary>
        <b>Size of the people who live here</b> <span className="fine">{people}</span>
      </summary>
      {(
        [
          ['tallMm', 'Compare with the tallest person', 'Height, with shoes', 1829],
          ['shoulderMm', 'Compare with the widest person', 'Across the shoulders', 508],
        ] as const
      ).map(([k, ask, label, usual]) => (
        <div key={k}>
          <label className="line">
            <input id={`body-${k}-on`} type="checkbox" checked={body?.[k] !== undefined} disabled={disabled} onChange={(e) => ed.run(setBody(put(k, e.target.checked ? usual : undefined)))} /> {ask}
          </label>
          {body?.[k] !== undefined && <LengthInput id={`body-${k}`} label={label} mm={body[k]!} units={units} min={BODY_LIMITS[k][0]} max={BODY_LIMITS[k][1]} onCommit={(v) => ed.run(setBody({ ...body, [k]: v })).ok} />}
        </div>
      ))}
      <label className="line">
        <input id="body-bothSides" type="checkbox" checked={!!body?.bothSides} disabled={disabled} onChange={(e) => ed.run(setBody(put('bothSides', e.target.checked || undefined)))} /> A bed for two is reached from both sides
      </label>
      <p className="fine">Doors, stairs, ceilings, halls and beds are compared with it when you check the design. The room to spare is a planning value of this program, not a rule of a building code.</p>
    </details>
    <details id="getting-about">
      <summary>
        <b>Getting about with a walker or wheelchair</b> <span className="fine">{access ? ACCESS_LEVELS[access.level] : 'not looked at'}</span>
      </summary>
      <label className="line">
        The home should be{' '}
        <select id="access-level" value={access?.level ?? 'none'} disabled={disabled} onChange={(e) => ed.run(setAccess(e.target.value === 'none' ? null : { level: e.target.value as AccessLevel }))}>
          <option value="none">Like any other home</option>
          {(Object.keys(ACCESS_LEVELS) as AccessLevel[]).map((k) => (
            <option key={k} value={k}>
              {ACCESS_LEVELS[k]}
            </option>
          ))}
        </select>
      </label>
      {lim && (
        <>
          {access!.level === 'custom' ? (
            <div id="access-limits">
              {keys.map((k) => (
                <LengthInput key={k} id={`access-${k}`} label={ACCESS_NUMBERS[k].label} mm={lim[k]} units={units} min={0} max={MAX_ACCESS_MM} onCommit={(v) => ed.run(setAccess({ level: 'custom', limits: { ...access!.limits, [k]: v } })).ok} />
              ))}
              <p className="fine">0: not looked at.</p>
            </div>
          ) : (
            <ul className="fine" id="access-list">
              {keys
                .filter((k) => lim[k])
                .map((k) => (
                  <li key={k}>
                    {ACCESS_NUMBERS[k].label}: {ACCESS_NUMBERS[k].least ? 'at least' : 'at most'} {formatLength(lim[k], units)}
                  </li>
                ))}
            </ul>
          )}
          <p className="fine">
            Checked with the rest when you check the design. The limits are from the 2010 ADA Standards, which a private house does not have to follow. A drawing cannot show that a home complies: knee space, slopes, door
            hardware and the products themselves are not in it.
          </p>
        </>
      )}
    </details>
    </>
  );
}
