/**
 * Eight separate answers instead of one (owner's brief 2026-12-30, section 7). A home whose furniture fits is not a home
 * whose walls hold or that a building department has seen, so no answer here is drawn from another one.
 *
 * "verified" is said only for what this program can see for itself on the drawing. What carries, keeps dry, keeps quiet
 * or is allowed is at best "unverified" here: it needs a person or a document from outside the program.
 */
import type { Design } from '@contain3r/model/v4';
import { shellOthers, shellOverall, shellSurvey, soundSurvey } from '@contain3r/engine';
import type { Finding } from './findings.js';
import { overallFit, serviceFits, type FitStatus } from './service-space.js';

export const STATE_AREAS = ['geometry', 'livability', 'support', 'penetration', 'moisture', 'acoustics', 'utilities', 'regulatory'] as const;
export type StateArea = (typeof STATE_AREAS)[number];
export const STATE_LABELS: Readonly<Record<StateArea, string>> = {
  geometry: 'Everything has its place',
  livability: 'Room to live',
  support: 'What carries it',
  penetration: 'Nothing through the steel shell',
  moisture: 'Water, air and damp',
  acoustics: 'Sound',
  utilities: 'Water, drains, power and air',
  regulatory: 'Code and permit',
};
export const STATE_WORDS: Readonly<Record<FitStatus, string>> = { verified: 'Verified', failed: 'Failed', unverified: 'Not verified', 'not-applicable': 'Does not apply' };

export interface AreaState {
  area: StateArea;
  status: FitStatus;
  text: string;
  /** findings behind it, to be opened */
  findings: string[];
}

const HARD = new Set(['critical', 'warning']);
/** `list`: the findings of a full check of this design */
export function areaStates(d: Design, list: readonly Finding[]): AreaState[] {
  const boxes = Object.values(d.entities).some((e) => e.kind === 'container');
  if (!boxes) return STATE_AREAS.map((area) => ({ area, status: 'not-applicable', text: 'Nothing is drawn yet.', findings: [] }));
  const of = (test: (x: Finding) => boolean) => list.filter(test);
  const hard = (xs: readonly Finding[]) => xs.filter((x) => HARD.has(x.severity));
  const ids = (xs: readonly Finding[]) => xs.map((x) => x.id);
  const many = (n: number) => `${n} ${n === 1 ? 'problem' : 'problems'}`;
  const drawn = (area: StateArea, xs: readonly Finding[], good: string): AreaState => {
    const bad = hard(xs);
    return bad.length ? { area, status: 'failed', text: `${many(bad.length)} on the drawing.`, findings: ids(bad) } : { area, status: 'verified', text: good, findings: [] };
  };
  /** never better than "not verified" */
  const outside = (area: StateArea, xs: readonly Finding[], open: string): AreaState => {
    const bad = hard(xs);
    const rest = xs.filter((x) => x.severity === 'missing' || x.severity === 'professional');
    return bad.length ? { area, status: 'failed', text: `${many(bad.length)}. ${open}`, findings: ids(bad) } : { area, status: 'unverified', text: open, findings: ids(rest) };
  };
  const lining = shellSurvey(d)?.state ?? 'not-applicable';
  const shell = shellOverall(d);
  const others = shellOthers(d);
  /** named, so that it is known where to look: two of them and how many more */
  const named = (state: FitStatus) => {
    const xs = others.filter((x) => x.state === state).map((x) => x.what.charAt(0).toLowerCase() + x.what.slice(1));
    return xs.length ? `${xs.slice(0, 2).join('; ')}${xs.length > 2 ? `; and ${xs.length - 2} more` : ''}` : '';
  };
  const sound = soundSurvey(d);
  const fit = overallFit(serviceFits(d));
  const pipes = of((x) => ['electrical', 'plumbing', 'hvac', 'service'].includes(x.category));
  const utilities = outside('utilities', pipes, 'Sizes, vents, slopes and connections are for the trades.');
  const noRoom = of((x) => x.rule.startsWith('services.') && x.rule.endsWith('-too-deep'));
  return [
    drawn('geometry', of((x) => ['layout', 'furniture', 'openings', 'trades'].includes(x.category)), 'As drawn, nothing stands in or through anything else. Sizes on site and of the products bought are not known here.'),
    drawn('livability', of((x) => ['rooms', 'fixtures', 'access'].includes(x.category)), 'As drawn, every room can be reached and used by the planning sizes of this program.'),
    outside('support', of((x) => ['structure', 'foundation'].includes(x.category)), 'What the containers, cut openings and foundation carry is for a structural engineer.'),
    {
      area: 'penetration',
      status: shell,
      text:
        shell === 'not-applicable'
          ? 'Nothing is lined.'
          : shell === 'verified'
            ? 'Each layer, and all else at the containers, names the document that shows how it is held without the steel. That is not an approval.'
            : shell === 'failed'
              ? [...(lining === 'failed' ? ['Layers are fastened into the container steel.'] : []), ...(named('failed') ? [`Into the steel, or without a complete record: ${named('failed')}.`] : [])].join(' ')
              : [...(lining === 'unverified' ? ['How the lining is held is not documented.'] : []), ...(named('unverified') ? [`Not decided or documented: ${named('unverified')}.`] : [])].join(' '),
      findings: ids(of((x) => x.rule.startsWith('shell.'))),
    },
    outside('moisture', of((x) => x.category === 'envelope' && !x.rule.startsWith('shell.')), 'Whether the walls and roof stay dry needs the data of the products and someone who works it out for this climate.'),
    { area: 'acoustics', status: sound.state, text: sound.text, findings: ids(of((x) => (sound.state === 'failed' ? x.rule === 'sound.defeated' : x.rule === 'sound.bridge'))) },
    fit === 'failed' && utilities.status !== 'failed' ? { ...utilities, status: 'failed', text: `Pipes or boxes do not fit in the walls behind them. ${utilities.text}`, findings: ids(noRoom) } : utilities,
    { area: 'regulatory', status: 'unverified', text: 'Only the building department and the professionals it asks for can say this. Nothing here is a permit or an approval.', findings: ids(of((x) => x.severity === 'professional')) },
  ];
}
