/** Design health (directive section 15): a status for each part of a design, in the Checks tab and the wizard. */
import { HEALTH_NOTICE, HEALTH_STATES, healthCounts, type HealthArea, type HealthAreaId, type HealthState } from '@contain3r/reports';

const CHIP: Readonly<Record<HealthState, string>> = { failed: 'bad', warning: 'partial', missing: 'open', unverified: 'open', professional: 'partial', advisory: 'open', passed: 'met', none: '' };

/** With `pick` every area is a button that lists its findings; without it the grid is for reading. */
export function HealthGrid({ areas, picked, pick }: { areas: readonly HealthArea[]; picked?: HealthAreaId | null; pick?(id: HealthAreaId | null): void }) {
  return (
    <>
      <ul className="health" aria-label="Design health">
        {areas.map((a) => {
          const inside = (
            <>
              <b>{a.label}</b>
              <span className={`chip ${CHIP[a.state]}`}>{HEALTH_STATES[a.state]}</span>
              <span className="fine">{healthCounts(a)}</span>
            </>
          );
          return (
            <li key={a.id} data-health={a.id} data-state={a.state} title={a.text}>
              {pick ? (
                <button aria-pressed={picked === a.id} onClick={() => pick(picked === a.id ? null : a.id)}>
                  {inside}
                </button>
              ) : (
                <div>{inside}</div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="fine">{HEALTH_NOTICE}</p>
    </>
  );
}
