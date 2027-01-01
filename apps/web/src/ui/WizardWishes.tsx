/**
 * The wizard's first questions (space-planning directive 2026-12-28, section 21): who will live there, what counts
 * most, and the limits of the lot and the budget. All of it optional; bedrooms and bathrooms are never taken away
 * to keep a limit: other homes for the same rooms are offered.
 */
import { useMemo } from 'react';
import { SPACE_MODES, SPACE_PEOPLE, WISH_FIRST, WIZARD_LAYOUTS, beyond, formatArea, roomsFor, seatsOf, sizeOf, smallBedrooms, wishOptions, type BedroomSize, type Design, type SpaceMode, type SpacePeople, type WishFirst, type WishOption, type WizardOptions, type WizardWishes } from '@contain3r/model/v4';

type Set = (p: Partial<WizardWishes>) => void;
const whole = (v: string, most: number) => { const n = Math.round(Number(v)); return v.trim() && Number.isFinite(n) && n > 0 ? Math.min(n, most) : undefined; };

export function WizardWishesForm({ w, set, setRooms, metric, tiny }: { w: WizardWishes; set: Set; setRooms: (p: Partial<WizardOptions>) => void; metric: boolean; tiny: boolean }) {
  const rooms = roomsFor(w.people ?? {});
  const said = [w.people, w.mode, w.first, w.seats, w.storage || undefined, w.containers, w.storeys, w.widthMm, w.depthMm, w.budgetCents, w.primaryM2, w.bedroomM2].filter((x) => x !== undefined).length;
  const per = metric ? 1000 : 304.8;
  const perM2 = metric ? 1 : 1 / 0.09290304;
  const number = (id: string, text: string, value: number | undefined, most: number, put: (n: number | undefined) => void) => (
    <label>
      {text} <input id={`wizard-wish-${id}`} type="number" min={0} max={most} step={1} value={value ?? ''} placeholder={/^(seats|primary|bedroom)$/.test(id) ? 'Any' : 'No limit'} onChange={(e) => put(whole(e.target.value, most))} />
    </label>
  );
  return (
    <details id="wizard-wishes">
      <summary>
        <b>Your wishes</b> <span className="fine">{said ? `${said} answered` : 'optional; everything has a sensible start'}</span>
      </summary>
      <div className="row wrap">
        {(Object.keys(SPACE_PEOPLE) as SpacePeople[]).map((k) => (
          <label key={k}>
            {SPACE_PEOPLE[k]}{' '}
            <input id={`wizard-people-${k}`} type="number" min={0} max={20} step={1} value={w.people?.[k] ?? ''} placeholder="0" onChange={(e) => {
              const next = { ...w.people };
              const n = whole(e.target.value, 20);
              if (n) next[k] = n; else delete next[k];
              set({ people: Object.keys(next).length ? next : undefined });
            }} />
          </label>
        ))}
        {!tiny && rooms && (
          <button className="btn small" id="btn-wizard-rooms" onClick={() => setRooms({ bedrooms: rooms.bedrooms, bathrooms: rooms.bathrooms, bedroomTypes: rooms.bedroomTypes, bathroomTypes: [], bathroomSizes: [], containers: null })}>
            Use {rooms.bedrooms} bedroom{rooms.bedrooms === 1 ? '' : 's'}, {rooms.bathrooms} bathroom{rooms.bathrooms === 1 ? '' : 's'}
          </button>
        )}
      </div>
      {rooms && rooms.over > 0 && <p className="note warn">That is {rooms.over} more bedroom{rooms.over === 1 ? '' : 's'} than one home of this wizard can have. Two homes, or a separate building for guests, are under Design type.</p>}
      <div className="row wrap">
        <label>
          What counts most{' '}
          <select id="wizard-first" value={w.first ?? 'balanced'} onChange={(e) => set({ first: e.target.value === 'balanced' ? undefined : (e.target.value as WishFirst) })}>
            {(Object.keys(WISH_FIRST) as WishFirst[]).map((k) => (
              <option key={k} value={k}>
                {WISH_FIRST[k].label}
              </option>
            ))}
          </select>
        </label>{' '}
        <label>
          Rooms{' '}
          <select id="wizard-mode" value={w.mode ?? ''} onChange={(e) => set({ mode: (e.target.value || undefined) as SpaceMode | undefined })}>
            <option value="">As usual</option>
            {(Object.keys(SPACE_MODES) as SpaceMode[]).map((k) => (
              <option key={k} value={k}>
                {SPACE_MODES[k]}
              </option>
            ))}
          </select>
        </label>{' '}
        {!tiny && number('seats', 'Seats for meals', w.seats, 20, (n) => set({ seats: n }))}
      </div>
      {!tiny && (
        <div className="row wrap">
          {number('primary', `Primary bedroom at least, ${metric ? 'm²' : 'sq ft'}`, w.primaryM2 && Math.round(w.primaryM2 * perM2), 1000, (n) => set({ primaryM2: n && n / perM2 }))}{' '}
          {number('bedroom', 'Other bedrooms at least', w.bedroomM2 && Math.round(w.bedroomM2 * perM2), 1000, (n) => set({ bedroomM2: n && n / perM2 }))}
        </div>
      )}
      <p className="fine">{WISH_FIRST[w.first ?? 'balanced'].about} Kept with the project: the check of the floor and “Find a better use of the floor” go by it. The layout below is yours to choose.</p>
      <label className="line">
        <input type="checkbox" id="wizard-storage" checked={!!w.storage} onChange={(e) => set({ storage: e.target.checked || undefined })} /> Add a pantry, and closets for clothes, coats and linen, wherever they fit
      </label>
      {!tiny && (
        <div className="row wrap">
          {number('width', `Widest the home may be, ${metric ? 'm' : 'ft'}`, w.widthMm && Math.round(w.widthMm / per), 500, (n) => set({ widthMm: n && n * per }))}{' '}
          {number('depth', `Deepest, ${metric ? 'm' : 'ft'}`, w.depthMm && Math.round(w.depthMm / per), 500, (n) => set({ depthMm: n && n * per }))}{' '}
          {number('containers', 'Most containers', w.containers, 24, (n) => set({ containers: n }))}{' '}
          {number('storeys', 'Most storeys', w.storeys, 3, (n) => set({ storeys: n }))}{' '}
        </div>
      )}
      <div className="row wrap">{number('budget', 'Budget, $', w.budgetCents && w.budgetCents / 100, 100_000_000, (n) => set({ budgetCents: n && n * 100 }))}</div>
      <p className="fine">Width is along the street, without decks and porches. What a lot allows is set by the zoning office. The cost is estimated from averages when you press “Check this home”.</p>
    </details>
  );
}

/** What of the wishes the home below does not meet, and other homes for the same rooms that do. */
export function WizardWishesMet({ w, o, design, metric, setRooms, cents, seats, bedrooms }: { w: WizardWishes; o: WizardOptions; design: Design | null; metric: boolean; setRooms: (p: Partial<WizardOptions>) => void; cents: number | null; seats: number | null; bedrooms: readonly BedroomSize[] | null }) {
  const size = design && sizeOf(design);
  const off = size ? beyond(size, w) : [];
  const limited = !!(w.containers || w.storeys || w.widthMm || w.depthMm);
  // looked for only when it is needed: a home for each layout, length and number of storeys
  const key = JSON.stringify([o, w.containers, w.storeys, w.widthMm, w.depthMm]);
  const need = limited && (off.length > 0 || !design);
  const other = useMemo(() => (need ? wishOptions(o, w) : null), [key, need]);
  const len = (mm: number) => (metric ? `${(mm / 1000).toFixed(1)} m` : `${Math.round(mm / 304.8)}′`);
  const over: Record<string, () => string> = {
    containers: () => `${size!.containers} containers, and you want ${w.containers} at most`,
    storeys: () => `${size!.storeys} storeys, and you want ${w.storeys} at most`,
    width: () => `${len(size!.widthMm)} wide, and you have ${len(w.widthMm!)}`,
    depth: () => `${len(size!.depthMm)} deep, and you have ${len(w.depthMm!)}`,
  };
  const name = (x: WishOption) => `${WIZARD_LAYOUTS[x.change.layout].label}, ${x.change.storeys} ${x.change.storeys === 1 ? 'storey' : 'storeys'}, ${x.size.containers} containers of ${x.change.length}′: ${len(x.size.widthMm)} × ${len(x.size.depthMm)}`;
  const have = seats ?? (design ? seatsOf(design) : 0);
  const sized = !!(w.primaryM2 || w.bedroomM2);
  const small = bedrooms && sized ? smallBedrooms(bedrooms, w) : [];
  const sq = (mm2: number) => formatArea(mm2, metric ? 'metric' : 'imperial');
  const money = (c: number) => `$${Math.round(c / 100).toLocaleString('en-US')}`;
  return (
    <div id="wizard-wishes-met">
      {other && (
        <div className="note warn" role="status">
          {off.length > 0 && <p>This home is {off.map((k) => over[k]!()).join('; ')}.</p>}
          {other.fit.length > 0 ? (
            <>
              <p>The same rooms fit your limits like this:</p>
              {other.fit.map((x, i) => (
                <button key={i} className="btn small" data-wish-option={i} onClick={() => setRooms(x.change)}>
                  {name(x)}
                </button>
              ))}
            </>
          ) : (
            <p>
              No home of this wizard with these rooms keeps every limit.{other.nearest && ` The nearest: ${name(other.nearest)}.`} Nothing was left out to make it fit: choose fewer rooms, or a wider limit.{' '}
              {other.nearest && (
                <button className="btn small" id="btn-wish-nearest" onClick={() => setRooms(other.nearest!.change)}>
                  Use the nearest
                </button>
              )}
            </p>
          )}
        </div>
      )}
      {design && w.seats && have < w.seats && (
        <p className="note warn" id="wizard-seats">
          Tables and counter have {have} seats, and you want {w.seats}. {o.kitchen === 'large' ? '' : 'A large kitchen adds stools at an island. '}
          {o.layout === 'side' && o.living < 4 ? 'A living room of 4 containers adds a long table. ' : ''}You can also add a table on the plan.
        </p>
      )}
      {sized && (
        <p className={`note ${small.length ? 'warn' : ''}`} id="wizard-bedroom-sizes">
          {!bedrooms
            ? '“Check this home” measures the finished bedrooms and compares them with the sizes you want.'
            : small.length
              ? `Smaller than you want: ${small.map((b) => `${b.name}, ${sq(b.areaMm2)} of ${sq(b.wantMm2)}`).join('; ')}. Your sizes are kept with the project: “Find a better use of the floor” and “Optimize Design” go by them once the home is open.`
              : 'Every bedroom has the size you want.'}
        </p>
      )}
      {w.budgetCents !== undefined &&
        (cents === null ? (
          <p className="fine" id="wizard-budget">“Check this home” compares the estimate with your budget of {money(w.budgetCents)}.</p>
        ) : (
          <p className={`note ${cents > w.budgetCents ? 'warn' : ''}`} id="wizard-budget">
            What has a price on record comes to {money(cents)}, {cents > w.budgetCents ? `${money(cents - w.budgetCents)} over` : `${money(w.budgetCents - cents)} below`} your budget of {money(w.budgetCents)}. {cents > w.budgetCents && 'Fewer or shorter containers, a standard kitchen and keeping more of the steel cost less. '}Land and the work without a price come on top: the build plans list it. {cents <= w.budgetCents && 'So this does not say yet that the home stays within your budget.'}
          </p>
        ))}
    </div>
  );
}
