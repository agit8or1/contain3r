/**
 * Construction checklist (construction estimating directive §17): the planning and verification
 * tasks this design needs, from the methods chosen in it, in the order they depend on each other.
 * Pure. A task is listed only when the design calls for it, with the open points of the design's own
 * checks as its unresolved prerequisites. It is a planning list: not a code, a permit or an approval.
 */
import { backingPlaces } from './backing.js';
import { boardSeams, reachPlaces } from './closing.js';
import { shellSurvey } from './shell.js';
import { containersOnLevel } from '@contain3r/geometry';
import { SAFETY_ITEMS, SAFETY_LABELS, WELDED_METHODS, type ChecklistMark, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { foundationWarnings } from './foundation.js';
import { insulationSurvey, insulationWarnings } from './insulation.js';
import { roofingWarnings } from './roofing.js';
import { structureReport } from './structure-plan.js';
import type { TakeoffV2 } from './takeoff2/engine.js';
import { weatherproofingWarnings } from './weatherproofing.js';

export const CHECKLIST_PHASES = {
  planning: 'Planning and approvals',
  site: 'Site and containers',
  steel: 'Steel work',
  envelope: 'Weather envelope',
  interior: 'Interior',
  closeout: 'Close-out',
} as const;
export type ChecklistPhase = keyof typeof CHECKLIST_PHASES;

export type TaskStatus = 'done' | 'not-needed' | 'attention' | 'ready' | 'blocked';
export const TASK_STATUS_LABELS: Readonly<Record<TaskStatus, string>> = {
  done: 'Done',
  'not-needed': 'Not needed',
  attention: 'Ticked, but something is unresolved',
  ready: 'Ready to start',
  blocked: 'Waiting',
};

export interface ChecklistTask {
  id: string;
  phase: ChecklistPhase;
  label: string;
  /** what it means in this design */
  detail: string;
  /** the tasks it depends on, among those listed */
  after: string[];
  /** of those, the ones not finished yet */
  waitingFor: string[];
  /** who has to review or do it */
  professional?: string;
  /** open points of the design for this task */
  issues: string[];
  /** element id of the section of the Quantities tab where they are resolved */
  where?: string;
  /** work stops here until it has been looked at: what follows covers it */
  hold?: true;
  status: TaskStatus;
  mark?: ChecklistMark;
}
export interface Checklist {
  tasks: ChecklistTask[];
  done: number;
  /** tasks that need a professional and are not finished */
  reviews: number;
  /** open points over all tasks */
  unresolved: number;
}

interface Def {
  id: string;
  phase: ChecklistPhase;
  label: string;
  after: string[];
  detail: string;
  professional?: string;
  issues?: string[];
  where?: string;
  when?: boolean;
  hold?: true;
}

export const CHECKLIST_NOTE =
  'A planning list worked out from this design. It is not a code, a permit or an engineering approval: your building department, engineer and inspectors decide what is required.';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function constructionChecklist(doc: Design, takeoff: Pick<TakeoffV2, 'records'>): Checklist {
  const containers = Object.values(doc.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  if (!containers.length) return { tasks: [], done: 0, reviews: 0, unresolved: 0 };
  const st = doc.structure;
  const rep = structureReport(doc, takeoff);
  const removals = rep.elements.filter((e) => e.kind === 'removal').length;
  const openings = rep.elements.filter((e) => e.kind === 'opening').length;
  const cuts = removals + openings;
  const members = Object.keys(st?.members ?? {}).length;
  const welded = Object.values(st?.connections ?? {}).some((c) => WELDED_METHODS.has(c.method));
  const stacked = doc.levels.slice(1).some((l) => containersOnLevel(doc, l.id).length > 0);
  const has = (prefix: string) => takeoff.records.some((r) => r.itemKey.startsWith(prefix) && (r.required ?? 0) > 0);
  const foam = has('insulation.spray-foam');
  const hotWork = cuts > 0 || welded;
  const entities = Object.values(doc.entities);
  const walls = entities.filter((e) => e.kind === 'wall').length;
  const showers = entities.filter((e) => e.kind === 'furniture' && /^(shower|bathtub)/.test(e.type)).length;
  const warn = (xs: readonly { severity: string; message?: string; text?: string }[]) => [...new Set(xs.filter((w) => w.severity === 'warning').map((w) => w.message ?? w.text ?? ''))];

  const structural = [...new Set(rep.flags.filter((f) => f.code !== 'safety-open' && f.code !== 'hot-work-before-foam').map((f) => f.message))];
  const safety = SAFETY_ITEMS.filter((k) => !st?.safety?.[k]).map((k) => `Safety item open: ${SAFETY_LABELS[k]}.`);
  const survey = insulationSurvey(doc);
  const ins = doc.insulation ? insulationWarnings(doc.insulation, survey.present, containers.map((c) => c.id)) : [];
  const BARRIER = new Set(['missing-thermal-barrier', 'exposed-foam']);
  const barrier = warn(ins.filter((w) => BARRIER.has(w.code)));
  const hung = backingPlaces(doc).filter((p) => p.why !== 'grab' && !p.document).length;
  const hidden = reachPlaces(doc).length;
  const support = (shellSurvey(doc)?.attachments ?? []).filter((a) => a.missing.length > 0).length;
  const closing = [
    ...(support ? [`${plural(support, 'layer has', 'layers have')} no documented support without the container steel.`] : []),
    ...(hung ? [`Backing is not documented for ${plural(hung, 'thing')} that ${hung === 1 ? 'hangs' : 'hang'} or ${hung === 1 ? 'is' : 'are'} tied back.`] : []),
    ...(hidden ? [`${plural(hidden, 'fixture needs', 'fixtures need')} a panel that opens, for a valve or trap behind the finish.`] : []),
    ...boardSeams(doc).filter((s) => s.state !== 'lands').map((s) => s.text),
  ];
  const none = (what: string) => [`No ${what} is entered for this design yet.`];

  const defs: Def[] = [
    { id: 'permits', phase: 'planning', label: 'Ask what approvals are needed', after: [], professional: 'Building department', detail: 'Zoning, permits, inspections and the drawings they want for a container building at this address.' },
    { id: 'survey', phase: 'planning', label: 'Survey the lot and its soil', after: [], professional: 'Licensed surveyor, and a geotechnical engineer where the ground asks for it', where: 'site-conditions', detail: 'Boundaries, heights, trees, flood zone, connections, and what the ground carries.' },
    { id: 'container-inspection', phase: 'planning', label: 'Inspect the containers before buying', after: [], detail: `${plural(containers.length, 'container')}: corner posts, rails, roof, floor, rust, dents, earlier repairs and what they carried.` },
    { id: 'coating-assessment', phase: 'planning', label: 'Assess existing coatings and floor treatment', after: ['container-inspection'], professional: 'Testing laboratory or qualified assessor', detail: 'Lead, chromate and zinc in the paint, and pesticide in the original floor, before cutting, grinding or living with them.' },
    {
      id: 'structural-engineering', phase: 'planning', label: 'Structural engineering', after: ['permits', 'container-inspection'], professional: 'Licensed structural engineer', where: 'structure',
      when: cuts > 0 || members > 0 || stacked, issues: structural,
      detail: [removals && plural(removals, 'wall removal'), openings && `${plural(openings, 'opening')} cut in steel walls`, stacked && 'stacked containers'].filter(Boolean).join(', ') || 'The reinforcement entered in the design.',
    },
    { id: 'foundation-design', phase: 'planning', label: 'Foundation design', after: ['permits', 'survey', 'structural-engineering'], professional: 'Licensed engineer', where: 'foundation', issues: doc.foundation ? warn(foundationWarnings(doc)) : none('foundation design'), detail: 'Soil, frost depth, loads at each support and anchorage against wind.' },
    { id: 'permit-issued', phase: 'planning', label: 'Hand in the drawings and get the permit', after: ['foundation-design', 'structural-engineering'], professional: 'Building department', detail: 'The reviewed drawings and calculations handed in, questions answered, the permit issued. The time is theirs: ask, and enter it as waiting.' },
    { id: 'buy-containers', phase: 'planning', label: 'Buy the containers', after: ['container-inspection', 'coating-assessment', 'structural-engineering'], detail: `${plural(containers.length, 'container')}, the very ones that were inspected, with their numbers on the papers.` },
    { id: 'order-ahead', phase: 'planning', label: 'Order what takes long to come', after: ['permit-issued'], detail: 'Windows, outside doors, steel, heating and cooling units, panel and cabinets. Sizes of openings are fixed once they are ordered. Enter the longest delivery as waiting.' },
    { id: 'site-preparation', phase: 'site', label: 'Clear and prepare the lot', after: ['permit-issued', 'survey'], detail: 'Clearing, way for truck and crane, erosion control, temporary power and water.' },
    { id: 'foundation', phase: 'site', label: 'Build the foundation', after: ['foundation-design', 'permit-issued', 'site-preparation'], where: 'foundation', detail: 'Set out, dig, reinforce and pour; have it inspected before it is covered, where required.' },
    { id: 'lifting-plan', phase: 'site', label: 'Plan the lift', after: ['structural-engineering', 'container-inspection'], professional: 'Crane company, with a written lifting plan', detail: `Weight and lifting points of ${containers.length === 1 ? 'the container' : `each of the ${containers.length} containers`}${cuts > 0 ? ', also of any that are cut before they are lifted: the engineer says whether they may be' : ''}, ground under the crane, reach, power lines, wind limits and who stands where. This program checks none of it.` },
    { id: 'set-containers', phase: 'site', label: 'Deliver, set and anchor the containers', after: ['foundation', 'container-inspection', 'buy-containers', 'lifting-plan'], professional: 'Crane company, and who the engineer accepts for the anchorage', detail: `Crane access, level corner supports and anchorage for ${plural(containers.length, 'container')}${stacked ? ', with the stacking connections the engineer designed' : ''}.` },
    { id: 'utilities', phase: 'site', label: 'Bring water, sewer or septic, and power to the home', after: ['foundation'], professional: 'Utilities and licensed trades', where: 'site-conditions', detail: 'Trenches, lines, meter and connections, inspected before the trenches are filled.' },
    { id: 'temporary-supports', phase: 'steel', label: 'Temporary structural supports', after: ['structural-engineering', 'set-containers'], professional: 'Licensed structural engineer', when: cuts > 0, detail: 'Shoring and bracing in place before any wall steel is cut, in the sequence the engineer gives.' },
    { id: 'hot-work', phase: 'steel', label: 'Prepare for cutting and welding', after: ['coating-assessment'], when: hotWork, where: 'structure', issues: safety, detail: 'Coatings removed where the work is, ventilation, fire watch.' },
    { id: 'wall-modifications', phase: 'steel', label: 'Cut walls and openings', after: ['temporary-supports', 'hot-work'], when: cuts > 0, where: 'structure', detail: [removals && plural(removals, 'wall removal'), openings && plural(openings, 'opening')].filter(Boolean).join(' and ') + ', after checking sizes on site.' },
    { id: 'reinforcement', phase: 'steel', label: 'Install the structural reinforcement', after: ['structural-engineering', 'wall-modifications', 'set-containers'], when: cuts > 0 || members > 0, where: 'structure', detail: members ? `${plural(members, 'member')} entered in the design, only from approved drawings.` : 'As the engineer designs it; none is entered yet.' },
    { id: 'weld-inspection', phase: 'steel', label: 'Inspect the welds', after: ['reinforcement', 'hot-work'], when: welded, professional: 'Welding inspector the engineer accepts', where: 'structure', detail: 'As the engineer specifies, before anything covers them.' },
    { id: 'corrosion-protection', phase: 'envelope', label: 'Corrosion protection', after: ['set-containers', 'wall-modifications', 'reinforcement', 'weld-inspection'], where: 'weatherproofing', issues: doc.weatherproofing ? (Object.keys(doc.weatherproofing.protection).length ? [] : none('coating system')) : none('weatherproofing design'), detail: 'Clean, prime and coat cut edges, welds and scratches, then the exposed steel.' },
    { id: 'windows-doors', phase: 'envelope', label: 'Install windows and exterior doors', after: ['corrosion-protection', 'order-ahead'], when: openings > 0, detail: 'Frames, flashing, sealant and drained sills.' },
    { id: 'waterproofing', phase: 'envelope', label: 'Waterproofing and sealing', after: ['corrosion-protection', 'windows-doors'], where: 'weatherproofing', issues: doc.weatherproofing ? warn(weatherproofingWarnings(doc)) : none('weatherproofing design'), detail: 'Joints between containers, corners and penetrations.' },
    { id: 'roofing', phase: 'envelope', label: 'Roofing and drainage', after: ['corrosion-protection'], where: 'roofing', issues: doc.roofing ? warn(roofingWarnings(doc)) : none('roofing design'), detail: 'Slope, covering, edges, gutters and drains.' },
    { id: 'leak-test', phase: 'envelope', label: 'Leak test', after: ['windows-doors', 'waterproofing', 'roofing'], detail: 'Hose or flood test of the roof, joints and openings, with the inside still open to see it.' },
    { id: 'framing', phase: 'interior', label: 'Frame the interior walls and linings', after: ['leak-test', 'reinforcement', 'weld-inspection'], when: walls > 0 || !!doc.insulation, where: 'insulation', detail: `${walls ? `${plural(walls, 'interior wall')}. ` : ''}Backing for cabinets, televisions, rails, grab bars, sinks and shelves goes in with the frame. Fixings into the container steel only where the design names them.` },
    { id: 'rough-in', phase: 'interior', label: 'Rough electrical, plumbing and mechanical work', after: ['leak-test', 'reinforcement', 'framing'], professional: 'Licensed trades and the building inspector', detail: 'Runs and penetrations in place and inspected before they are covered; new penetrations sealed.' },
    { id: 'hold-services', phase: 'interior', label: 'STOP: look at frames, pipes and cables before insulating', after: ['framing', 'rough-in'], hold: true, professional: 'Licensed trades, and the building inspector where required', detail: 'Pipes tested under pressure, drains tested with water, boxes and drains clear of the steel and of the finished face, backing in place and supported. Photograph every wall and ceiling with a tape measure in view.' },
    { id: 'insulation', phase: 'interior', label: 'Insulation', after: ['leak-test', 'rough-in', 'hold-services', 'weld-inspection', 'wall-modifications'], where: 'insulation', issues: doc.insulation ? warn(ins.filter((w) => !BARRIER.has(w.code))) : none('insulation design'), detail: foam ? 'All cutting and welding finished before any foam goes in.' : 'Continuous, with thermal bridges broken.' },
    { id: 'hold-closure', phase: 'interior', label: 'STOP: look at insulation and seals before boards go on', after: ['insulation'], hold: true, where: 'insulation', issues: closing, professional: 'Building inspector where required', detail: 'No gaps in the insulation, air and moisture layers sealed around openings, boxes and pipes, no screw tip or frame touching the steel where the design keeps them apart, access panels where valves and joints are.' },
    { id: 'thermal-barrier', phase: 'interior', label: 'Thermal barrier over the foam', after: ['insulation', 'hold-closure'], when: foam, professional: 'Building inspector', where: 'insulation', issues: barrier, detail: 'Foam plastic covered as its listing and the building code require.' },
    { id: 'hold-wet-areas', phase: 'interior', label: 'STOP: test the waterproofing of showers and baths before tiling', after: ['hold-closure', 'thermal-barrier'], when: showers > 0, hold: true, professional: 'Tile or waterproofing contractor, and the building inspector where required', detail: `${plural(showers, 'shower or bath', 'showers and baths')}: backing, waterproofing, corners and drain connection as the maker of the system describes, then a water test by its instructions.` },
    { id: 'humidity-control', phase: 'interior', label: 'Ventilation and humidity control', after: ['insulation', 'rough-in'], professional: 'HVAC contractor', detail: 'Fresh air, dehumidifying and bathroom and kitchen exhaust sized for a tight steel building.' },
    { id: 'interior-finishes', phase: 'interior', label: 'Interior finishes', after: ['insulation', 'hold-closure', 'thermal-barrier', 'hold-wet-areas'], detail: 'Walls, ceilings, floors, cabinets and fixtures.' },
    { id: 'fixtures', phase: 'interior', label: 'Set fixtures and appliances', after: ['interior-finishes', 'order-ahead'], professional: 'Licensed trades', detail: 'Toilets, sinks, taps, lights, outlets and appliances connected.' },
    { id: 'commissioning', phase: 'closeout', label: 'Test and set every system', after: ['fixtures', 'humidity-control', 'utilities'], professional: 'Licensed trades', detail: 'Water under pressure, drains, circuits, heating and cooling, fans measured, alarms heard; the papers of each kept.' },
    { id: 'final-verification', phase: 'closeout', label: 'Final verification', after: ['interior-finishes', 'humidity-control', 'commissioning'], professional: 'Building inspector', detail: 'Final inspections, smoke and carbon monoxide alarms, drainage after rain, and the records kept together.' },
  ];

  const all = new Map(defs.map((d) => [d.id, d]));
  const listed = defs.filter((d) => d.when !== false);
  const on = new Set(listed.map((d) => d.id));
  /** through a task this design does not need, to the ones before it */
  const before = (id: string, out = new Set<string>()): Set<string> => {
    for (const a of all.get(id)!.after) {
      if (on.has(a)) out.add(a);
      else before(a, out);
    }
    return out;
  };
  /** direct ones only: what another of them already waits for is left out */
  const direct = new Map<string, string[]>();
  const reach = new Map<string, Set<string>>();
  for (const d of listed) {
    const near = [...before(d.id)];
    const beyond = new Set(near.flatMap((a) => [...reach.get(a)!]));
    direct.set(d.id, near.filter((a) => !beyond.has(a)));
    reach.set(d.id, new Set([...near, ...beyond]));
  }
  const marks = doc.checklist ?? {};
  const finished = new Set<string>();
  const tasks = listed.map((d): ChecklistTask => {
    const mark = marks[d.id];
    const after = direct.get(d.id)!;
    const issues = d.issues ?? [];
    // defs are in dependency order: everything before this one is settled already
    const waitingFor = after.filter((a) => !finished.has(a));
    let status: TaskStatus;
    if (mark?.state === 'not-needed' && !d.professional && !d.hold) status = 'not-needed';
    else if (mark?.state) status = issues.length || waitingFor.length ? 'attention' : 'done';
    else status = waitingFor.length ? 'blocked' : 'ready';
    if (status === 'done' || status === 'not-needed') finished.add(d.id);
    return { id: d.id, phase: d.phase, label: d.label, detail: d.detail, after, waitingFor, ...(d.professional ? { professional: d.professional } : {}), issues, ...(d.where ? { where: d.where } : {}), ...(d.hold ? { hold: true as const } : {}), status, ...(mark ? { mark } : {}) };
  });
  return { tasks, done: finished.size, reviews: tasks.filter((t) => t.professional && !finished.has(t.id)).length, unresolved: tasks.reduce((n, t) => n + (t.status === 'not-needed' ? 0 : t.issues.length), 0) };
}
