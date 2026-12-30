/** Eight separate answers about a design (owner's brief 2026-12-30, section 7): none is drawn from another. */
import { STATE_LABELS, STATE_WORDS, type AreaState, type Finding } from '@contain3r/reports';

const CHIP = { verified: 'met', failed: 'bad', unverified: 'open', 'not-applicable': '' } as const;
/** findings named under one answer; the rest are in the list */
const SHOWN = 6;

export function AreaStates({ states, findings, show }: { states: readonly AreaState[]; findings: readonly Finding[]; show(id: string): void }) {
  const by = new Map(findings.map((x) => [x.id, x]));
  return (
    <ul className="checks" id="area-states" aria-label="What is known and what is not">
      {states.map((s) => {
        const about = s.findings.flatMap((id) => by.get(id) ?? []);
        return (
          <li key={s.area} data-area={s.area} data-status={s.status}>
            <b>{STATE_LABELS[s.area]}</b> <span className={`chip ${CHIP[s.status]}`}>{STATE_WORDS[s.status]}</span> <span className="fine">{s.text}</span>
            {about.length > 0 && (
              <details>
                <summary>
                  {about.length} in the list
                </summary>
                <ul>
                  {about.slice(0, SHOWN).map((x) => (
                    <li key={x.id}>
                      <button className="link" data-goto={x.id} onClick={() => show(x.id)}>
                        {x.text}
                      </button>
                    </li>
                  ))}
                  {about.length > SHOWN && <li className="fine">and {about.length - SHOWN} more</li>}
                </ul>
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}
