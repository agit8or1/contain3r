/** How easy the home has to be to get about in (directive R2 2026-12-27, section 26). */
import { setAccess } from '@contain3r/editor-core';
import { ACCESS_LEVELS, ACCESS_NUMBERS, MAX_ACCESS_MM, accessLimits, formatLength, type AccessLevel, type AccessNumber } from '@contain3r/model/v4';
import { LengthInput } from './Inspector';
import { useEditor, useStore } from './hooks';

export function GettingAbout({ disabled }: { disabled: boolean }) {
  const ed = useEditor();
  const { access, units } = useStore().doc;
  const lim = access ? accessLimits(access) : null;
  const keys = Object.keys(ACCESS_NUMBERS) as AccessNumber[];
  return (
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
  );
}
