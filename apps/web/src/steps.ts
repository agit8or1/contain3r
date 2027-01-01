/**
 * The way from an idea to build plans, in twelve steps, and where a design stands on it (directive R2
 * 2026-12-27, phase 35). Read from the design and from what was done with it while the page is open: nothing
 * is ticked by hand, and nothing here says that a home may be built.
 */
import type { Design } from '@contain3r/model/v4';

export const READERS = { owner: 'Homeowner', contractor: 'Contractor', designer: 'Experienced designer' } as const;
export type Reader = keyof typeof READERS;
export const isReader = (x: unknown): x is Reader => typeof x === 'string' && Object.hasOwn(READERS, x);

/** done; next: to be done; again: done, but the design has changed since; skip: can be left out; wait: an earlier step comes first */
export type StepState = 'done' | 'next' | 'again' | 'skip' | 'wait';
export const STEP_STATES: Readonly<Record<StepState, string>> = { done: 'Done', next: 'To do', again: 'Do again', skip: 'Optional', wait: 'Later' };

export const STEPS = {
  create: { label: 'Create a design', why: { owner: 'Answer a few questions, open a sample, or put containers on the plan yourself.', contractor: 'Start from the wizard, a sample or a file you were sent.', designer: 'Wizard, sample, import, or an empty plan at full scale.' } },
  wishes: { label: 'Say what you want', why: { owner: 'How many bedrooms and bathrooms you need, and what matters most. The program warns you when the design no longer has it.', contractor: 'The client’s rooms, written down: later changes are measured against them.', designer: 'The program of rooms, firm or wished for. Corrections and new plans never give up a firm one.' } },
  layout: { label: 'Lay out the rooms', why: { owner: 'Walls, doors, windows, furniture and fixtures. The wizard does this for you.', contractor: 'Partitions, openings and fixtures. Everything later is counted from them.', designer: 'Partitions, openings, fixtures and wall removals. Areas and clearances are taken between finishes.' } },
  check: { label: 'Check the design', why: { owner: 'The program looks for what would not work: doors that hit things, rooms you cannot reach, missing light.', contractor: 'Clearances, access, wet walls, circuits, deliveries and openings in the steel, before anyone is on site.', designer: 'All rules with their measurements, sources and confidence. Planning checks, not a code review.' } },
  review: { label: 'Look at what was found', why: { owner: 'Start with what will not work. Each point says why it matters and shows where it is.', contractor: 'Settle what will not work before pricing. What needs an engineer or a trade is marked.', designer: 'Sort by system, room, container or floor. Put advice aside where you decided otherwise.' } },
  correct: { label: 'Correct it', why: { owner: 'Let the program propose corrections. You see each one before it counts, and can take it back.', contractor: 'Proposals with their cost difference. Nothing structural is decided by the program.', designer: 'One at a time or all together, by the preference you choose. Locked items stay.' } },
  optimize: { label: 'Look for a better plan', why: { owner: 'The program makes other plans for the same wishes, cheaper or roomier. Yours stays as it is.', contractor: 'Other arrangements with less steel cut, shorter pipe runs or a lower estimate, also within a budget.', designer: 'Up to three measured alternatives by weighted priorities; what each gives up is listed.' } },
  compare: { label: 'Compare versions', why: { owner: 'Keep two or three versions and see side by side what each costs and gives.', contractor: 'Cost, quantities and steel of each version, and the plans drawn over each other.', designer: 'Measures, changes by kind and findings that only one version has.' } },
  selections: { label: 'Choose the construction', why: { owner: 'Insulation, foundation, roof and sealing. If unsure, take the suggested start and ask your contractor.', contractor: 'Assemblies decide the quantities: insulation, foundation, roof covering and sealing.', designer: 'Assemblies by surface, with thickness, thermal bridges and usable dimensions.' } },
  costs: { label: 'Look at the costs', why: { owner: 'An estimate from published averages, with a wide range. Enter a budget to see where you stand.', contractor: 'Put in your rates and quotes: averages are used only where you have none.', designer: 'Averages with sources, own rates, percentages and what is not in the total.' } },
  quality: { label: 'Look the finished plans over', why: { owner: 'After making the plans, the program opens the file and compares it with your design. Look through it yourself too.', contractor: 'Scale, schedules, openings and sums are read back from the file. Print one sheet and measure it.', designer: 'Twenty points read back from the PDF: scale, lettering, contents, schedules and sums.' } },
  plans: { label: 'Have build plans', why: { owner: 'One PDF to talk with a contractor, an engineer and the building department. It is preliminary: it is not a permit.', contractor: 'Preliminary drawings, schedules and lists for pricing. Not for construction until professionals have signed theirs.', designer: 'Choose a set by its reader, the paper and the parts. Preliminary until reviewed and sealed by others.' } },
} as const satisfies Record<string, { label: string; why: Record<Reader, string> }>;
export type StepId = keyof typeof STEPS;
export const STEP_IDS = Object.keys(STEPS) as StepId[];

export interface StepInput {
  design: Design;
  /** the last check since the page was opened: of this very design or an earlier state of it; null without one */
  check: { current: boolean; critical: number; warning: number; fixable: number } | null;
  /** Optimize Design was run on this design since the page was opened */
  optimized: boolean;
  /** the last build plans made on this device, and how many points the look at the file found wrong; null: not looked at */
  plans: { current: boolean; file: string; wrong: number | null } | null;
}
export interface Step {
  id: StepId;
  state: StepState;
  /** what was found, in words */
  now: string;
}
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs: readonly string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** Where the design stands: every step with what is known of it. */
export function stepsOf({ design: d, check, optimized, plans }: StepInput): Step[] {
  const es = Object.values(d.entities);
  const n = (k: string) => es.filter((e) => e.kind === k).length;
  const boxes = n('container');
  const things = n('furniture');
  const asked = Object.keys(d.intent?.needs ?? {}).length;
  const kept = Object.keys(d.alternatives ?? {}).length;
  const parts = [['insulation', d.insulation], ['foundation', d.foundation], ['roof', d.roofing], ['sealing', d.weatherproofing]] as const;
  const chosen = parts.filter(([, v]) => v).map(([k]) => k);
  const open = parts.filter(([, v]) => !v).map(([k]) => k);
  const laid = boxes > 0 && things > 0 && n('opening') > 0;
  const before = (s: Omit<Step, 'id'>): Omit<Step, 'id'> => (laid ? s : { state: 'wait', now: 'Lay out the rooms first.' });
  const own = d.budget?.totalCents !== undefined;
  const rows: Record<StepId, Omit<Step, 'id'>> = {
    create: boxes ? { state: 'done', now: `${count(boxes, 'container')} on ${count(d.levels.length, 'floor')}.` } : { state: 'next', now: 'There is no container yet.' },
    wishes: asked ? { state: 'done', now: `${count(asked, 'wish', 'wishes')} written down.` } : { state: 'next', now: 'Nothing is written down.' },
    layout: laid ? { state: 'done', now: `${count(things, 'item')} of furniture and fixtures, ${count(n('opening'), 'door or window', 'doors and windows')}.` } : { state: boxes ? 'next' : 'wait', now: boxes ? 'Doors, windows or furniture are missing.' : 'Create a design first.' },
    check: before(!check ? { state: 'next', now: 'Not checked since this page was opened.' } : check.current ? { state: 'done', now: `${check.critical} will not work, ${check.warning} worth a look.` } : { state: 'again', now: 'The design has changed since it was checked.' }),
    review: before(!check ? { state: 'wait', now: 'Check the design first.' } : check.critical ? { state: 'next', now: `${count(check.critical, 'point')} will not work as drawn.` } : { state: 'done', now: check.warning ? `Nothing found that will not work. ${count(check.warning, 'point')} worth a look.` : 'Nothing found that will not work.' }),
    correct: before(!check ? { state: 'wait', now: 'Check the design first.' } : check.fixable ? { state: check.critical ? 'next' : 'skip', now: `${count(check.fixable, 'point')} the program can try to correct.` } : { state: 'done', now: d.corrections?.length ? `${count(d.corrections.length, 'correction')} applied so far. Nothing left for the program to correct.` : 'Nothing for the program to correct.' }),
    optimize: before(optimized ? { state: 'done', now: 'Other plans were made for this design.' } : { state: 'skip', now: 'Not looked for since this page was opened.' }),
    compare: before(kept ? { state: 'done', now: `${count(kept, 'version')} kept beside the design.` } : { state: 'skip', now: 'No other version is kept.' }),
    selections: before(open.length ? { state: 'next', now: `${chosen.length ? `Chosen: ${list(chosen)}. ` : ''}Open: ${list(open)}.` } : { state: 'done', now: 'Insulation, foundation, roof and sealing are chosen.' }),
    costs: before(own ? { state: 'done', now: 'A budget is entered; the dashboard compares it with what has a price. Read there what has none.' } : { state: 'next', now: 'No budget is entered.' }),
    quality: before(!plans ? { state: 'wait', now: 'Make the plans first.' } : !plans.current ? { state: 'again', now: 'The plans no longer show the design.' } : plans.wrong === null ? { state: 'next', now: 'The program did not look this file over: look through it yourself.' } : plans.wrong ? { state: 'next', now: `${count(plans.wrong, 'point')} in ${plans.file} did not agree with the design.` } : { state: 'done', now: 'The program found no difference between the file and the design.' }),
    plans: before(!plans ? { state: 'next', now: 'None were made on this device.' } : plans.current ? { state: 'done', now: `${plans.file} shows the design as it is now.` } : { state: 'again', now: `${plans.file} was made before the last changes.` }),
  };
  return STEP_IDS.map((id) => ({ id, ...rows[id] }));
}
/** The step to take now: the first that is to be done or done again. */
export const nextStep = (steps: readonly Step[]): Step | null => steps.find((s) => s.state === 'next' || s.state === 'again') ?? null;
