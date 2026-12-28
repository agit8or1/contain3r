/**
 * What a finding means for who reads it (directive R1 2026-12-27, phase 35.5): the owner reads what it is about
 * and what to do; a contractor when it has to be settled and with whom; a designer the rule and the numbers.
 */
import type { Finding, FindingCategory } from '@contain3r/reports';
import type { Reader } from './steps';

const WORDS: Readonly<Record<FindingCategory, readonly [owner: string, contractor: string]>> = {
  layout: ['The containers or walls do not fit together as drawn. Until they do, nothing that depends on them is right.', 'Settle it before the foundation is set out and before containers are ordered.'],
  openings: ['A door or window is in a place where it cannot be built or used.', 'Settle it before steel is cut and before doors and windows are ordered.'],
  access: ['It is about walking through your home: getting in, out and from room to room.', 'Settle it before inner walls are framed; a new opening in steel is for the engineer first.'],
  furniture: ['Something in a room is in the way or cannot be used. Moving it on the plan costs nothing.', 'It decides where outlets, lights and radiators or air units go: settle it before the rough-in.'],
  fixtures: ['There is too little room to use a bathroom or kitchen fixture comfortably.', 'Settle it before the drains are placed: moving a toilet later means opening the floor.'],
  rooms: ['A room lacks something that people expect of it.', 'Settle it with the client before framing and rough-in.'],
  living: ['It will work, but may annoy you in daily life. You can leave it as it is.', 'For the client to decide. Nothing has to be changed to build it.'],
  electrical: ['It is about outlets, lights, switches and alarms on the plan. An electrician makes the real design.', 'For the electrician before the rough-in, with the circuit schedule of the plans.'],
  plumbing: ['It is about water, drains, hot water or gas. A plumber makes the real design.', 'For the plumber before the floor is closed and before any rail is pierced.'],
  hvac: ['It is about heating, cooling and fresh air, which matter more in a steel box than in other houses.', 'For the HVAC contractor before the ceiling is closed; sizes come from a load calculation.'],
  service: ['A machine needs free room so that somebody can repair it.', 'Compare it with the manual of the product before the closet or room is framed.'],
  envelope: ['It is about keeping heat, rain and damp out of your home.', 'Settle it before insulation is applied: foam covers what is forgotten.'],
  light: ['It is about daylight and fresh air in your rooms.', 'Settle it before window openings are cut.'],
  trades: ['Two parts of the building want the same place, such as a duct and a beam.', 'Bring both trades together before either starts: the runs drawn are schemes.'],
  structure: ['Cutting a container makes it weaker. An engineer has to design what holds it instead; no program can.', 'No steel is cut before the engineer’s drawings and the temporary supports are there.'],
  foundation: ['What your home stands on depends on your ground. An engineer decides it.', 'Settle it before digging: soil report, loads and heights belong to the foundation drawings.'],
};

export function wordsFor(x: Pick<Finding, 'category' | 'rule' | 'ruleVersion' | 'measured' | 'source'>, reader: Reader, len: (mm: number) => string): string {
  if (reader !== 'designer') return WORDS[x.category][reader === 'owner' ? 0 : 1];
  const m = x.measured;
  return `Rule ${x.rule} v${x.ruleVersion}${m ? `; ${len(m.mm)} measured, ${len(m.requiredMm)} asked for` : ''}; ${x.source.title}${x.source.verified ? '' : ' (not verified)'}.`;
}
