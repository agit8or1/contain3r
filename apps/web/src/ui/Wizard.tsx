/**
 * Design wizard (owner requests 2026-12-21 and 22): choose a layout, storeys, container size and number,
 * bedrooms and bathrooms and the kind of each, other rooms, decks, landscaping and a style; the wizard builds a furnished design
 * (packages/model/src/v4/wizard.ts) and opens it as a new project. In the on-demand wizard script (scripts/build-web.mjs).
 */
import { useMemo, useRef, useState } from 'react';
import { inText, ACCESS_LEVELS, ENERGIES, ENERGY_USES, isEnergy, type Energy, type EnergyChoices, type EnergyUse,
  BATHROOM_SIZES,
  BATHROOM_TYPES,
  bathroomSizes,
  BEDROOM_TYPES,
  DESIGN_TYPES,
  WIZARD_DEFAULTS,
  easierPlans,
  WIZARD_LAYOUTS,
  WIZARD_LENGTHS,
  WIZARD_LIMITS,
  BALCONIES,
  BALCONY_DEPTHS,
  DECK_DEPTHS,
  DECK_KINDS,
  DECK_WIDTHS,
  FENCES,
  FOUNDATION_LABELS,
  ROOF_KINDS,
  SIDE_DECKS,
  YARD_ITEMS,
  builtBalconies,
  builtDecks,
  missingOutdoors,
  type Balcony,
  type DeckKind,
  type Fence,
  type FoundationSystem,
  type RoofKind,
  type SideDeck,
  type YardItem,
  WIZARD_STYLES,
  CLIMATE_LABELS,
  type Climate,
  FIRST_CONDITIONS,
  conditionDef,
  conditionProblems,
  type Condition,
  type ConditionId,
  type SiteConditions,
  wizardContainerCounts,
  courtyardWidths,
  wizardDesign,
  wizardPlan,
  wizardRoomTypes,
  type BathroomType,
  type BedroomType,
  type DesignType,
  type WizardLayout,
  type WizardLength,
  type WizardOptions,
  type WizardStyle,
  type BedroomSize,
  type WizardWishes,
  briefOf,
  normaliseWizardOptions,
  FINISHES,
  finishesFor,
} from '@contain3r/model/v4';
import type { HealthArea, StorageWish } from '@contain3r/reports';
import { HealthGrid } from './HealthGrid';
import { useEditor, useStore } from './hooks';
import { FloorSketch, LayoutDiagram } from './WizardSketch';
import { WizardWishesForm, WizardWishesMet } from './WizardWishes';

const FINISH_CHOICES = [
  ['floorFinish', 'Floor', 'floor'],
  ['wallFinish', 'Walls inside', 'interiorWalls'],
  ['ceilingFinish', 'Ceiling', 'ceiling'],
] as const;
const YARD = Object.keys(YARD_ITEMS) as YardItem[];
const range = ([lo, hi]: readonly [number, number]) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

export function WizardContent() {
  const ed = useEditor();
  const metric = useStore().doc.units === 'metric';
  const [asked, setO] = useState<WizardOptions>({ ...WIZARD_DEFAULTS, shortWings: true, name: '' });
  const [steel, setSteel] = useState<'keep' | ''>('');
  // it decides between two plans as well as how wide the openings are
  const o = useMemo<WizardOptions>(() => (steel ? { ...asked, steel } : asked), [asked, steel]);
  const set = (p: Partial<WizardOptions>) => setO((x) => ({ ...x, ...p }));
  const plan = wizardPlan(o);
  const auto = wizardPlan({ ...o, containers: null }).containers;
  const counts = useMemo(() => wizardContainerCounts(o), [o]);
  // what every layout can be built with for these rooms
  const fitsOf = useMemo(() => new Map((Object.keys(WIZARD_LAYOUTS) as WizardLayout[]).map((k) => [k, wizardContainerCounts({ ...o, layout: k, containers: null })])), [o]);
  const span = (c: readonly number[]) => (!c.length ? 'does not fit' : c.length === 1 ? `${c[0]}` : `${c[0]} to ${c.at(-1)}`);
  const [electrical, setElectrical] = useState(true);
  const [hvac, setHvac] = useState(true);
  const [insulation, setInsulation] = useState<'A' | 'B' | ''>('A');
  const [climate, setClimate] = useState<Climate | ''>('');
  const [covering, setCovering] = useState(true);
  const [sealing, setSealing] = useState(true);
  const [foundation, setFoundation] = useState<FoundationSystem | ''>('');
  const [wishes, setWishes] = useState<WizardWishes>({});
  /** what counts most answers questions further down that are still as they started */
  const wish = (p: Partial<WizardWishes>) => {
    setWishes((x) => Object.fromEntries(Object.entries({ ...x, ...p }).filter(([, v]) => v !== undefined)) as WizardWishes);
    if (p.first === 'steel' || p.first === 'cost' || p.first === 'closed') setSteel('keep');
    if (p.first === 'outdoors' && !o.rearDeck) set({ rearDeck: true, rearKind: 'deck' });
    if (p.first === 'storage') setWishes((x) => ({ ...x, storage: true }));
  };
  const [energy, setEnergy] = useState<EnergyChoices>({});
  /** every shower as large as its room takes */
  const [bigShowers, setBigShowers] = useState(false);
  /** containers for storage or as a secure room */
  const [units, setUnits] = useState<StorageWish[]>([]);
  const [busy, setBusy] = useState(false);
  /** what is being done to the home, and whether the owner has waited long enough */
  const [stage, setStage] = useState('');
  const enough = useRef<boolean | 'keep'>(false);
  /** what is known about the place, as typed; an empty answer is no answer */
  const [site, setSite] = useState<Partial<Record<ConditionId, string>>>({});
  const entered = Object.fromEntries(
    (Object.entries(site) as [ConditionId, string][]).flatMap(([id, v]): [ConditionId, Condition][] => {
      const q = conditionDef(id);
      if (q.type !== 'number') return [[id, { value: v.trim(), source: 'own' }]];
      const x = Number(v);
      return Number.isFinite(x) && x >= q.min && x <= q.max ? [[id, { value: x, source: 'own' }]] : [];
    }),
  ) as SiteConditions;
  const siteBad = [...(Object.keys(site) as ConditionId[]).filter((id) => !entered[id]).map((id) => `${conditionDef(id).label}: this number is out of range and is left out.`), ...conditionProblems(entered)];
  const made = () => {
    const plain = wizardDesign(o);
    const brief = briefOf(wishes);
    const d = { ...plain, ...(brief ? { space: brief } : {}), ...(wishes.budgetCents ? { budget: { totalCents: wishes.budgetCents } } : {}) };
    return Object.keys(entered).length ? { ...d, conditions: { ...d.conditions, ...entered } } : d;
  };
  /** the health of the home as it would be built, for the answers it was worked out from */
  const [health, setHealth] = useState<{ of: string; areas: HealthArea[]; cents: number; seats: number; bedrooms: BedroomSize[] } | { of: string; error: string } | null>(null);
  const systems = () => ({
    electrical,
    hvac,
    weatherproofing: sealing,
    roofing: covering,
    ...(insulation ? { insulation, ...(climate ? { climate } : {}) } : {}),
    ...(foundation ? { foundation } : {}),
    ...(steel ? { steel } : {}),
    ...(wishes.storage ? { storage: true } : {}),
    ...(bigShowers ? { showers: 'large' as const } : {}),
    ...(units.length ? { units } : {}),
    ...(Object.keys(energy).length ? { energy } : {}),
  });
  const answers = JSON.stringify([o, systems(), site, wishes]);
  const known = health?.of === answers ? health : null;
  const kinds = wizardRoomTypes(o);
  // no number of containers holds these rooms in this layout
  const none = counts.length === 0;
  // a chosen number stays as it is; when it cannot hold the rooms, say so instead of changing it
  const chosen = o.containers;
  const fits = !none && (chosen === null || counts.includes(chosen));
  const instead = counts.find((n) => chosen !== null && n >= chosen) ?? counts.at(-1)!;
  const design = useMemo(() => (fits ? wizardDesign(o) : null), [o, fits]);
  const missing = design && missingOutdoors(design, o);
  const size = (x: { widthMm: number; depthMm: number }) => (metric ? `${(x.widthMm / 1000).toFixed(1)} × ${(x.depthMm / 1000).toFixed(1)} m` : `${Math.round(x.widthMm / 304.8)}′ × ${Math.round(x.depthMm / 304.8)}′`);
  /** other layouts for these rooms, those that take the chosen number of containers */
  const others = (Object.keys(WIZARD_LAYOUTS) as WizardLayout[]).filter((k) => k !== o.layout && (chosen === null ? fitsOf.get(k)!.length > 0 : fitsOf.get(k)!.includes(chosen)));
  const elsewhere = others.length > 0 && (
    <span className="wizard-elsewhere">
      {chosen === null ? 'Layouts that hold these rooms: ' : `Layouts that take ${chosen}: `}
      {others.map((k) => (
        <button key={k} className="btn small" id={`btn-wizard-layout-${k}`} onClick={() => set({ layout: k })}>
          {WIZARD_LAYOUTS[k].label}
        </button>
      ))}
    </span>
  );
  const setKind = (k: 'bedroomTypes' | 'bathroomTypes' | 'bathroomSizes', i: number, v: string) => {
    const next = [...(o[k] as string[])];
    while (next.length <= i) next.push(k === 'bathroomSizes' ? 'standard' : 'auto');
    next[i] = v;
    set({ [k]: next } as Partial<WizardOptions>);
  };
  const tiny = o.type === 'tiny';
  const side = o.layout === 'side';
  const yard = courtyardWidths(o);
  /** containers side by side, by their whole length or up to the hall */
  const bigSize = (n: number, whole: boolean) => {
    const [w, l] = [8 * n, whole ? o.length : Math.round(o.length === 20 ? 14 : (o.length - 12) / 2)];
    return metric ? `${n} containers wide, ${(w * 0.3048).toFixed(1)} × ${(l * 0.3048).toFixed(1)} m` : `${n} containers wide, ${w}′ × ${l}′`;
  };
  const ft = (n: number) => (metric ? `${(n * 0.3048).toFixed(1)} m` : `${n}′`);
  /** what stands at a wall of the home, and its size */
  const place = (id: string, text: string, value: DeckKind | 'none', choose: (k: DeckKind | 'none') => void, w: 'porchWidth' | 'rearWidth' | 'sideWidth', d: 'porchDepth' | 'rearDepth' | 'sideDepth') => (
    <div className="line">
      <label>
        {text}{' '}
        <select id={`wizard-${id}`} value={value} onChange={(e) => choose(e.target.value as DeckKind | 'none')}>
          <option value="none">Nothing</option>
          {(Object.keys(DECK_KINDS) as DeckKind[]).map((k) => (
            <option key={k} value={k}>
              {DECK_KINDS[k].label}
            </option>
          ))}
        </select>
      </label>{' '}
      {value !== 'none' && (
        <>
          <label>
            {id === 'side' ? 'length' : 'width'}{' '}
            <select id={`wizard-${id}-width`} value={o[w]} onChange={(e) => set({ [w]: Number(e.target.value) })}>
              {DECK_WIDTHS.map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? 'Whole wall' : ft(n)}
                </option>
              ))}
            </select>
          </label>{' '}
          <label>
            depth{' '}
            <select id={`wizard-${id}-depth`} value={o[d]} onChange={(e) => set({ [d]: Number(e.target.value) })}>
              {DECK_DEPTHS.map((n) => (
                <option key={n} value={n}>
                  {ft(n)}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
    </div>
  );
  const check = (k: 'study' | 'laundry' | 'roofTerrace' | 'highCube' | 'shortWings', text: string) => (
    <label>
      <input type="checkbox" id={`wizard-${k}`} checked={o[k]} onChange={(e) => set({ [k]: e.target.checked })} /> {text}
    </label>
  );
  return (
    <>
      <p className="fine">
        A furnished home from the choices below, opened as a new project to edit like any other; your current project stays saved. Joins, stacking, stairs and decks are
        drawings, not engineered designs.
      </p>
      <div className="row wrap">
        <label>
          Name{' '}
          <input id="wizard-name" value={o.name} placeholder={`${o.bedrooms}-bedroom home`} onChange={(e) => set({ name: e.target.value })} />
        </label>
      </div>
      <div className="row wrap">
        <label>
          Design type{' '}
          <select id="wizard-type" value={o.type} onChange={(e) => set({ type: e.target.value as DesignType, containers: null })}>
            {(Object.keys(DESIGN_TYPES) as DesignType[]).map((t) => (
              <option key={t} value={t}>
                {DESIGN_TYPES[t].label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="fine">{DESIGN_TYPES[o.type].about}</p>
      <WizardWishesForm w={wishes} set={wish} setRooms={set} metric={metric} tiny={tiny} />
      <fieldset className="wizard-layouts" id="wizard-layouts" hidden={tiny}>
        <legend>Layout</legend>
        {(Object.keys(WIZARD_LAYOUTS) as WizardLayout[]).map((k) => (
          <label key={k} title={WIZARD_LAYOUTS[k].about} className={`${o.layout === k ? 'on' : ''}${(chosen === null ? fitsOf.get(k)!.length : fitsOf.get(k)!.includes(chosen)) ? '' : ' misfit'}`}>
            <input type="radio" name="wizard-layout" value={k} checked={o.layout === k} onChange={() => set({ layout: k })} />
            <LayoutDiagram layout={k} />
            {WIZARD_LAYOUTS[k].label}
            <span className="fine" id={`wizard-fits-${k}`}>
              {span(fitsOf.get(k)!)}
            </span>
          </label>
        ))}
      </fieldset>
      {!tiny && <p className="fine">{WIZARD_LAYOUTS[o.layout].about} The numbers are the containers each layout can have with the rooms and storeys chosen below.</p>}
      <div className="row wrap">
        <label hidden={tiny}>
          Storeys{' '}
          <select id="wizard-storeys" value={o.storeys} onChange={(e) => set({ storeys: Number(e.target.value) })}>
            {range(WIZARD_LIMITS.storeys).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>{' '}
        <label>
          Container length{' '}
          <select id="wizard-length" value={o.length} onChange={(e) => set({ length: Number(e.target.value) as WizardLength })}>
            {WIZARD_LENGTHS.map((n) => (
              <option key={n} value={n}>
                {n}′{n === 20 ? ' (in pairs)' : ''}
              </option>
            ))}
          </select>
        </label>{' '}
        <label hidden={tiny} title="All floors and buildings together. With more than the rooms need, spare space becomes a sitting room and open areas">
          How many containers{' '}
          <select id="wizard-containers" value={chosen ?? ''} onChange={(e) => set({ containers: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Automatic{none ? '' : ` (${auto})`}</option>
            {chosen !== null && !fits && <option value={chosen}>{chosen} (does not fit)</option>}
            {counts.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>{' '}
        {yard && (
          <label title="Between the side wings. The rooms and the number of containers stay the same">
            Courtyard width{' '}
            <select id="wizard-courtyard" value={o.courtyard ?? yard.usualFt} onChange={(e) => set({ courtyard: Number(e.target.value) })}>
              {range([yard.leastFt, yard.mostFt]).map((n) => (
                <option key={n} value={n}>
                  {ft(n)}
                  {n === yard.usualFt ? ' (usual)' : n === yard.leastFt ? ' (compact)' : n === yard.mostFt ? ' (large)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}{' '}
        {check('highCube', 'High cube (9′6″)')}{' '}
        {!tiny && o.length !== 20 && ['l', 't', 'u', 'e'].includes(o.layout) && check('shortWings', 'Shorter wings (20′ containers) where the rooms fit')}
      </div>
      {yard && (
        <p className="fine" id="wizard-courtyard-size">
          Courtyard of about {ft(o.courtyard ?? yard.usualFt)} × {ft(yard.depthFt)}{o.shortWings && o.layout === 'u' && o.length !== 20 ? ', or 20′ deep beside a shorter wing' : ''}. The rooms and the number of containers stay the same whatever its width.
        </p>
      )}
      <div className="row wrap" hidden={tiny}>
        <label>
          Bedrooms{' '}
          <select id="wizard-bedrooms" value={o.bedrooms} onChange={(e) => set({ bedrooms: Number(e.target.value) })}>
            {range(WIZARD_LIMITS.bedrooms).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>{' '}
        <label>
          Bathrooms{' '}
          <select id="wizard-bathrooms" value={o.bathrooms} onChange={(e) => set({ bathrooms: Number(e.target.value) })}>
            {range(WIZARD_LIMITS.bathrooms).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      {side && !tiny && (
        <label className="line">
          <input type="checkbox" id="wizard-suite" checked={o.suite} onChange={(e) => set({ suite: e.target.checked, ...(e.target.checked && o.bathrooms < 2 ? { bathrooms: 2 } : {}) })} /> Main suite: a king bedroom two containers wide, with a bathroom of its own (6′ × 4′ shower, two basins)
        </label>
      )}
      {asked.suite && !normaliseWizardOptions(o).suite && (
        <p className="note warn" id="wizard-no-suite">
          The main suite you ticked is not in this plan: {tiny ? 'a tiny home has no room for it' : o.length === 20 ? '20′ containers in this layout are too short for it' : 'this layout has main bedrooms of its own'}.
        </p>
      )}
      <label className="line">
        <input type="checkbox" id="wizard-big-showers" checked={bigShowers} onChange={(e) => setBigShowers(e.target.checked)} /> Every shower as large as its bathroom takes
      </label>
      <div className="wizard-kinds">
        {kinds.bedrooms.slice(0, tiny ? 1 : undefined).map((now, i) => o.suite && i === 0 ? null : (
          <label key={`bed${i}`}>
            {tiny ? 'Bed' : i === 0 ? 'Main bedroom' : `Bedroom ${i + 1}`}{' '}
            <select id={`wizard-bedroom-${i + 1}`} value={o.bedroomTypes[i] ?? 'auto'} onChange={(e) => setKind('bedroomTypes', i, e.target.value)}>
              <option value="auto">Automatic{(o.bedroomTypes[i] ?? 'auto') === 'auto' ? `: ${inText(BEDROOM_TYPES[now].label)}` : ''}</option>
              {(Object.keys(BEDROOM_TYPES) as BedroomType[]).map((t) => (
                <option key={t} value={t}>
                  {BEDROOM_TYPES[t].label}
                </option>
              ))}
            </select>
          </label>
        ))}
        {kinds.bathrooms.slice(0, tiny ? 1 : undefined).map((now, i) => o.suite && i === 0 ? null : (
          <div key={`bath${i}`}>
          <label>
            Bathroom {i + 1}{' '}
            <select id={`wizard-bathroom-${i + 1}`} value={o.bathroomTypes[i] ?? 'auto'} onChange={(e) => setKind('bathroomTypes', i, e.target.value)}>
              <option value="auto">Automatic{(o.bathroomTypes[i] ?? 'auto') === 'auto' ? `: ${inText(BATHROOM_TYPES[now].label)}` : ''}</option>
              {(Object.keys(BATHROOM_TYPES) as BathroomType[]).map((t) => (
                <option key={t} value={t}>
                  {BATHROOM_TYPES[t].label}
                </option>
              ))}
            </select>
          </label>
          {!tiny && bathroomSizes(now).length > 1 && (
            <select id={`wizard-bathroom-${i + 1}-size`} aria-label={`Size of bathroom ${i + 1}`} value={kinds.sizes[i]} onChange={(e) => setKind('bathroomSizes', i, e.target.value)}>
              {bathroomSizes(now).map((z) => (
                <option key={z} value={z}>
                  {BATHROOM_SIZES[z].label}
                </option>
              ))}
            </select>
          )}
          </div>
        ))}
      </div>
      {tiny && o.length === 20 && (
        <p className="fine">A 20′ container has room for one full or twin bed beside its kitchen, a shower room or half bath, and no desk.</p>
      )}
      {kinds.bathrooms.slice(0, tiny ? 1 : undefined).every((t) => t === 'half') && (
        <p className="fine" id="wizard-no-shower">
          No bathtub or shower: every bathroom is a half bath.
        </p>
      )}
      {!tiny && (
        <fieldset id="wizard-open-spaces">
          <legend>Large open spaces</legend>
          <label className="line">
            Kitchen{' '}
            <select id="wizard-kitchen" value={o.kitchen} onChange={(e) => set({ kitchen: e.target.value as 'standard' | 'large' })}>
              <option value="standard">Standard, along one wall</option>
              <option value="large">{side ? 'Large and open, 2 containers wide, with an island and pantries' : 'Large, with an island and pantries, in its own part of a container'}</option>
            </select>
          </label>
          <label className="line">
            Living room{' '}
            <select id="wizard-living" value={o.living} onChange={(e) => set({ living: Number(e.target.value) })}>
              <option value={1}>Standard</option>
              {side ? (
                range([2, WIZARD_LIMITS.living[1]]).map((n) => (
                  <option key={n} value={n}>
                    Large, open to the kitchen: {bigSize(n, true)}
                  </option>
                ))
              ) : (
                <option value={2}>Standard, and a large open family room</option>
              )}
            </select>
          </label>
          {(['theater', 'openRoom'] as const).map((k) => (
            <label key={k} className="line">
              {k === 'theater' ? 'Home theater' : 'Empty open room (gym, games, studio)'}{' '}
              <select id={`wizard-${k}`} value={o[k]} onChange={(e) => set({ [k]: Number(e.target.value) })}>
                <option value={0}>None</option>
                {side ? (
                  range(WIZARD_LIMITS[k]).map((n) => (
                    <option key={n} value={n}>
                      {bigSize(n, false)}
                    </option>
                  ))
                ) : (
                  <option value={2}>One, in its own part of a container</option>
                )}
              </select>
            </label>
          ))}
          {side && <p className="fine">Sizes are the outside of the containers. Removing the walls between them needs beams designed by an engineer; the estimate lists them.</p>}
        </fieldset>
      )}
      <fieldset id="wizard-units">
        <legend>Storage containers and secure room</legend>
        {units.map((u, i) => {
          const change = (p: Partial<StorageWish>) => setUnits(units.map((x, k) => (k === i ? { ...x, ...p } : x)));
          return (
            <div className="row wrap" key={i} data-unit={i + 1}>
              <select aria-label={`Use of container ${i + 1}`} id={`wizard-unit-${i + 1}-use`} value={u.use} onChange={(e) => change({ use: e.target.value as StorageWish['use'] })}>
                <option value="storage">Storage: shelves</option>
                <option value="safe">Secure room: gun safe and shelves, no windows</option>
              </select>{' '}
              <select aria-label={`Length of container ${i + 1}`} id={`wizard-unit-${i + 1}-length`} value={u.lengthFt} onChange={(e) => change({ lengthFt: Number(e.target.value) as 20 | 40 })}>
                <option value={20}>20 ft</option>
                <option value={40}>40 ft</option>
              </select>{' '}
              <select aria-label={`Place of container ${i + 1}`} id={`wizard-unit-${i + 1}-place`} value={u.place} onChange={(e) => change({ place: e.target.value as StorageWish['place'] })}>
                <option value="joined">Joined to the home</option>
                <option value="separate">Set apart</option>
              </select>{' '}
              <button type="button" className="btn small" aria-label={`Remove container ${i + 1}`} onClick={() => setUnits(units.filter((_, k) => k !== i))}>
                Remove
              </button>
            </div>
          );
        })}
        {units.length < 4 && (
          <button type="button" className="btn small" id="btn-wizard-unit" onClick={() => setUnits([...units, { use: 'storage', lengthFt: 20, place: 'joined' }])}>
            Add a container
          </button>
        )}
        {units.length > 0 && <p className="fine">These come on top of the containers of the home. One that finds no free outside wall is set apart instead. A secure room is no storm shelter and has no rating against burglary or fire; an engineer has to check the floor and supports under a full safe.</p>}
      </fieldset>
      <div className="row wrap">
        {!tiny && check('study', 'Study')} {!tiny && check('laundry', 'Laundry room')}{' '}
        <label title="A planning layout for an electrician to check">
          <input type="checkbox" id="wizard-electrical" checked={electrical} onChange={(e) => setElectrical(e.target.checked)} /> Outlets, switches, lights, and alarms for smoke and carbon monoxide
        </label>{' '}
        <label title="A planning layout for a contractor to check">
          <input type="checkbox" id="wizard-hvac" checked={hvac} onChange={(e) => setHvac(e.target.checked)} /> Heating, cooling and hot water
        </label>
      </div>
      <div className="row wrap">
        <label className="line">
          Getting about{' '}
          <select id="wizard-access" value={o.access} onChange={(e) => set({ access: e.target.value as WizardOptions['access'] })}>
            <option value="none">Like any other home</option>
            {(['walker', 'wheelchair', 'aging'] as const).map((k) => (
              <option key={k} value={k}>
                {ACCESS_LEVELS[k]}
              </option>
            ))}
          </select>
        </label>
        {easierPlans(o).length > 0 && (
          <div className="note warn" id="wizard-easier">
            Side by side with {o.bedrooms === 1 ? 'one bedroom' : 'two bedrooms'}, this plan has no bedroom with room to turn a wheelchair and to get to the bed. These plans have it:{' '}
            {easierPlans(o).map((x) => <button key={x.label} type="button" className="btn small" onClick={() => set(x.change)}>{x.label}</button>)}
          </div>
        )}
        {o.access !== 'none' && <p className="fine">Check design lists what has to change for it: doors, room to turn, the bathroom, the way in.</p>}
      </div>
      <div className="row wrap">
        <label className="line">
          Walls between containers{' '}
          <select id="wizard-steel" value={steel} onChange={(e) => setSteel(e.target.value as 'keep' | '')}>
            <option value="">Open, as the layout has them</option>
            <option value="keep">Keep more of the steel</option>
          </select>
        </label>
        {steel === 'keep' && <p className="fine">Where a whole wall would go, an opening about 6 to 12 ft wide is cut in its place, as long as every room, door and way still works. Building the home takes a little longer. An engineer still has to design each opening.</p>}
      </div>
      <fieldset id="wizard-outdoor">
        <legend>Outside</legend>
        {place('porch', 'At the front door', o.porch ? o.porchKind : 'none', (k) => set(k === 'none' ? { porch: false } : { porch: true, porchKind: k }), 'porchWidth', 'porchDepth')}
        {place('rear', !tiny && !side && o.layout !== 'line' ? 'In the courtyard' : 'At the back door', o.rearDeck ? o.rearKind : 'none', (k) => set(k === 'none' ? { rearDeck: false } : { rearDeck: true, rearKind: k }), 'rearWidth', 'rearDepth')}
        <label className="line">
          Along the ends of the home{' '}
          <select id="wizard-sideDeck" value={o.sideDeck} onChange={(e) => set({ sideDeck: e.target.value as SideDeck })}>
            {(Object.keys(SIDE_DECKS) as SideDeck[]).map((k) => (
              <option key={k} value={k}>
                {SIDE_DECKS[k]}
              </option>
            ))}
          </select>
        </label>
        {o.sideDeck !== 'none' && place('side', 'Side deck', o.sideKind, (k) => set(k === 'none' ? { sideDeck: 'none' } : { sideKind: k }), 'sideWidth', 'sideDepth')}
        {o.sideDeck !== 'none' && <p className="fine">With a front porch over the whole front, it wraps round the corner.</p>}
        {o.sideDeck !== 'none' && (
          <label className="line">
            <input type="checkbox" id="wizard-sideDoor" checked={o.sideDoor} onChange={(e) => set({ sideDoor: e.target.checked })} /> A door from the home onto each side deck
          </label>
        )}
        {!tiny && o.storeys > 1 && (
          <div className="line">
            <label>
              Balconies upstairs, each with a door{' '}
              <select id="wizard-balcony" value={o.balcony} onChange={(e) => set({ balcony: e.target.value as Balcony })}>
                {(Object.keys(BALCONIES) as Balcony[]).map((k) => (
                  <option key={k} value={k}>
                    {BALCONIES[k]}
                  </option>
                ))}
              </select>
            </label>{' '}
            {o.balcony !== 'none' &&
              ([['width', 'balconyWidth', DECK_WIDTHS], ['depth', 'balconyDepth', BALCONY_DEPTHS]] as const).map(([text, k, sizes]) => (
                <label key={k}>
                  {text}{' '}
                  <select id={`wizard-balcony-${text}`} value={o[k]} onChange={(e) => set({ [k]: Number(e.target.value) })}>
                    {sizes.map((n) => (
                      <option key={n} value={n}>
                        {n === 0 ? 'Whole wall' : ft(n)}
                      </option>
                    ))}
                  </select>{' '}
                </label>
              ))}
          </div>
        )}
        {!tiny && side && o.storeys > 1 && <div className="line">{check('roofTerrace', 'Roof terrace on the floor below, with the upper floors set back')}</div>}
        <label className="line">
          Roof{' '}
          <select id="wizard-roof" value={o.roof} onChange={(e) => set({ roof: e.target.value as RoofKind })}>
            {(Object.keys(ROOF_KINDS) as RoofKind[])
              .filter((k) => k !== 'pitched' || side || tiny)
              .map((k) => (
                <option key={k} value={k}>
                  {ROOF_KINDS[k].label}
                </option>
              ))}
          </select>
        </label>
        <div className="row wrap" id="wizard-yard">
          <label>
            <input
              type="checkbox"
              id="wizard-landscaping"
              checked={o.yard.length === YARD.length}
              onChange={(e) => set({ landscaping: false, yard: e.target.checked ? YARD : [], fence: e.target.checked ? 'privacy' : 'none' })}
            />{' '}
            All landscaping
          </label>{' '}
          {YARD.map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                id={`wizard-yard-${k}`}
                checked={o.yard.includes(k)}
                onChange={(e) => set({ landscaping: false, yard: e.target.checked ? [...o.yard, k] : o.yard.filter((y) => y !== k) })}
              />{' '}
              {YARD_ITEMS[k]}
            </label>
          ))}{' '}
          <label>
            Back fence{' '}
            <select id="wizard-fence" value={o.fence} onChange={(e) => set({ landscaping: false, fence: e.target.value as Fence })}>
              {(Object.keys(FENCES) as Fence[]).map((k) => (
                <option key={k} value={k}>
                  {FENCES[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </fieldset>
      <details id="wizard-site">
        <summary>
          <b>Building site</b>{' '}
          <span className="fine">
            {Object.keys(site).length} of {FIRST_CONDITIONS.length} entered; the rest is left for later
          </span>
        </summary>
        <p className="fine">
          What you know about the place. The program looks nothing up and works out no size from it. What stays empty is listed in the Checks tab and the plans as missing, and can be entered later under
          Quantities → Building site.
        </p>
        {FIRST_CONDITIONS.map((id) => {
          const q = conditionDef(id);
          const value = site[id] ?? '';
          const put = (v: string) => setSite((x) => {
              const next = { ...x };
              if (v.trim()) next[id] = v;
              else delete next[id];
              return next;
            });
          return (
            <label className="line" key={id}>
              {q.label}
              {q.type === 'number' ? ` (${q.unit})` : ''}{' '}
              {q.type === 'choice' ? (
                <select id={`wizard-site-${id}`} value={value} onChange={(e) => put(e.target.value)}>
                  <option value="">Not known yet</option>
                  {q.options.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              ) : (
                <input
                  id={`wizard-site-${id}`}
                  type={q.type === 'number' ? 'number' : 'text'}
                  {...(q.type === 'number' ? { min: q.min, max: q.max, step: q.step } : { maxLength: 200 })}
                  value={value}
                  placeholder="Not known yet"
                  onChange={(e) => put(e.target.value)}
                />
              )}
            </label>
          );
        })}
        {siteBad.length > 0 && (
          <p className="note warn" role="status">
            {siteBad.join(' ')}
          </p>
        )}
      </details>
      <fieldset id="wizard-construction">
        <legend>Construction</legend>
        <label className="line">
          Insulation{' '}
          <select id="wizard-insulation" value={insulation} onChange={(e) => setInsulation(e.target.value as 'A' | 'B' | '')}>
            <option value="A">Boards outside the steel, with new siding</option>
            <option value="B">Spray foam inside, the steel stays visible (rooms get smaller)</option>
            <option value="">Decide later</option>
          </select>
        </label>
        {insulation && (
          <>
            <label className="line">
              Climate{' '}
              <select id="wizard-climate" value={climate} onChange={(e) => setClimate(e.target.value as Climate | '')}>
                <option value="">Not known yet</option>
                {(Object.keys(CLIMATE_LABELS) as Climate[]).map((k) => (
                  <option key={k} value={k}>
                    {CLIMATE_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <p className="fine">
              The checks for damp in walls and roof use it.{' '}
              <button
                type="button"
                className="btn small"
                id="wizard-jacksonville"
                onClick={() => {
                  setClimate('hot-humid');
                  // a place that was entered stays
                  setSite((x) => (x.location?.trim() ? x : { ...x, location: 'Jacksonville, Duval County, Florida (example)' }));
                }}
              >
                Use Jacksonville, Florida, as an example
              </button>{' '}
              It fills in the climate and the location only. Wind, flood zone, soil and distance to salt water stay open.
            </p>
          </>
        )}
        <label className="line">
          Foundation{' '}
          <select id="wizard-foundation" value={foundation} onChange={(e) => setFoundation(e.target.value as FoundationSystem | '')}>
            <option value="">Decide later: it depends on the soil</option>
            {(Object.keys(FOUNDATION_LABELS) as FoundationSystem[]).map((k) => (
              <option key={k} value={k}>
                {FOUNDATION_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <div className="row wrap">
          <label>
            <input type="checkbox" id="wizard-covering" checked={covering} onChange={(e) => setCovering(e.target.checked)} /> Roof covering
          </label>{' '}
          <label>
            <input type="checkbox" id="wizard-sealing" checked={sealing} onChange={(e) => setSealing(e.target.checked)} /> Sealing of joints, windows and doors
          </label>
        </div>
        {(Object.keys(ENERGY_USES) as EnergyUse[]).map((u) => (
          <label className="line" key={u}>
            {ENERGY_USES[u]}{' '}
            <select
              id={`wizard-energy-${u}`}
              value={energy[u] ?? ''}
              onChange={(e) => {
                const next = { ...energy };
                if (isEnergy(e.target.value)) next[u] = e.target.value;
                else delete next[u];
                setEnergy(next);
              }}
            >
              <option value="">Not decided yet</option>
              {(Object.keys(ENERGIES) as Energy[]).map((k) => (
                <option key={k} value={k}>
                  {ENERGIES[k]}
                </option>
              ))}
            </select>
          </label>
        ))}
        <p className="fine">These are starting points. Products, sizes and the engineering stay open, and the Checks tab and the build plans list them. Change them under Quantities. The estimated cost in the build plans uses averages for a usual build-up: it does not change yet with the insulation, roof covering or sealing chosen here.</p>
      </fieldset>
      <div className="row wrap">
        <label>
          Style{' '}
          <select id="wizard-style" value={o.style} onChange={(e) => set({ style: e.target.value as WizardStyle })}>
            {(Object.keys(WIZARD_STYLES) as WizardStyle[]).map((s) => (
              <option key={s} value={s}>
                {WIZARD_STYLES[s].label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row wrap" id="wizard-finishes">
        {FINISH_CHOICES.map(([key, label, surface]) => (
          <label key={key}>
            {label}{' '}
            <select id={`wizard-${key}`} value={o[key]} onChange={(e) => set({ [key]: e.target.value })}>
              <option value="">By the style</option>
              {finishesFor(surface).map((id) => (
                <option key={id} value={id}>
                  {FINISHES[id].label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {none && (
        <p id="wizard-layout-misfit" role="alert">
          These rooms do not fit this layout. Choose fewer rooms, {o.storeys < 3 ? 'another storey, ' : ''}
          {o.length === 45 ? '' : 'longer containers, '}another layout, or{' '}
          <button className="btn" id="btn-wizard-side" onClick={() => set({ layout: 'side', containers: null })}>
            Build it side by side
          </button>{' '}
          {elsewhere}
        </p>
      )}
      {!none && !fits && (
        <p id="wizard-containers-misfit" role="alert">
          {chosen} containers cannot be used with these choices: they need {counts.length === 1 ? counts[0] : `${counts[0]} to ${counts.at(-1)}`}
          {o.length === 20 && o.layout === 'side' && o.type === 'home' ? ', in pairs' : ''}. Change the rooms or storeys, or{' '}
          <button className="btn" id="btn-wizard-use-count" onClick={() => set({ containers: instead })}>
            Use {instead} containers
          </button>{' '}
          {elsewhere}
        </p>
      )}
      <p id="wizard-plan" hidden={!fits}>
        <strong>
          {plan.containers} container{plan.containers === 1 ? '' : 's'} ({o.storeys === 1 || tiny ? 'one storey' : `${o.storeys} storeys`}), about {metric ? `${plan.areaM2} m²` : `${plan.areaSf.toLocaleString('en-US')} sf`}
        </strong>{' '}
        <span className="fine">(outside dimensions): {plan.rooms.join(', ')}.</span>{' '}
        {design && builtDecks(design).length > 0 && (
          <span className="fine" id="wizard-decks">
            Outside, as built:{' '}
            {builtDecks(design)
              .map((x) => `${inText(DECK_KINDS[x.kind].label)} ${size(x)}`)
              .join(', ')}
            .
          </span>
        )}
        {design && builtBalconies(design).length > 0 && (
          <span className="fine" id="wizard-balconies">
            {' '}
            Balconies:{' '}
            {builtBalconies(design)
              .map((x) => `${x.floor.toLowerCase()} floor ${size(x)}`)
              .join(', ')}
            .
          </span>
        )}
        {missing && missing.balconies + missing.sideDoors > 0 && (
          <span className="fine" id="wizard-outdoor-missing">
            {' '}
            {[missing.balconies ? `${missing.balconies} of the balconies` : '', missing.sideDoors ? `a door onto ${missing.sideDoors === 2 ? 'the side decks' : 'one side deck'}` : ''].filter(Boolean).join(' and ')} did not fit: beds, closets or a bathroom stand against that wall. You can add one on the plan after moving
            them.
          </span>
        )}
      </p>
      <WizardWishesMet w={wishes} o={o} design={design} metric={metric} setRooms={set} cents={known && 'areas' in known ? known.cents : null} seats={known && 'areas' in known ? known.seats : null} bedrooms={known && 'areas' in known ? known.bedrooms : null} />
      {design && <FloorSketch design={design} />}
      {known && 'areas' in known && (
        <section id="wizard-health" aria-label="Design health of this home">
          <h3>Design health</h3>
          <HealthGrid areas={known.areas} />
        </section>
      )}
      {known && 'error' in known && (
        <p className="note bad" role="alert">
          {known.error}
        </p>
      )}
      {busy && stage && (
        <div className="row wrap" id="wizard-stage">
          <span role="status">Working on {stage}</span>
          <button className="btn" id="btn-wizard-enough" onClick={() => (enough.current = 'keep')} title="Ends the search for a better use of the floor and opens the best home found so far">
            Open the best so far
          </button>
        </div>
      )}
      <div className="actions">
        <button className="btn" onClick={() => { enough.current = true; ed.setUi({ modal: null }); }}>
          Cancel
        </button>
        <button
          className="btn"
          id="btn-wizard-health"
          disabled={!design || busy}
          onClick={async () => {
            setBusy(true);
            await new Promise((r) => setTimeout(r, 30));
            try {
              setHealth({ of: answers, ...(await ed.healthOfGenerated(made(), systems(), setStage)) });
            } catch (e) {
              setHealth({ of: answers, error: (e as Error).message });
            }
            setBusy(false);
          }}
        >
          Check this home
        </button>
        <button
          className="btn primary"
          id="btn-wizard-create"
          disabled={!design || busy}
          onClick={async () => {
            setBusy(true);
            enough.current = false;
            // the button says so before the work starts
            await new Promise((r) => setTimeout(r, 30));
            const open = await ed.openGenerated(made(), systems(), `Created: ${plan.containers} container${plan.containers === 1 ? '' : 's'}`, setStage, () => enough.current);
            if (!open) setBusy(false);
          }}
        >
          {busy ? 'Building and checking…' : 'Create design'}
        </button>
      </div>
    </>
  );
}
