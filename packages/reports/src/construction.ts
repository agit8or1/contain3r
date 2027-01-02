/**
 * Contractor documents (construction estimating directive §18): the construction schedules of one
 * design as a format-neutral report, priced or unpriced, and a quote request for one trade without
 * any price. Steel is listed as ready for fabrication only where a licensed engineer's approved,
 * current document covers it; everything else structural is listed apart as unresolved.
 */
import { TIME_FROM, WEEKS_SOURCE, buildSchedule, dayOf, scheduleText } from './costing/schedule.js';
import {
  CHECKLIST_NOTE,
  assemblySchedule,
  CAUSES,
  CAUSE_WORDS,
  boundaryText,
  envelopeCauses,
  thermalBoundary,
  wetPlaces,
  CONTROLS,
  CONTROL_LABELS,
  CONTROL_WORDS,
  controlLayers,
  CROSSING_NEAR,
  CROSSING_SERVICES,
  CROSSING_SIDES,
  crossingHoles,
  crossingPlace,
  passageList,
  passageRegister,
  crossingBook,
  jointCrossings,
  overOpenGround,
  CHECKLIST_PHASES,
  TASK_STATUS_LABELS,
  computeTakeoffV2,
  constructionChecklist,
  insulationSurvey,
  itemCategory,
  designSnapshot,
  projectEstimate,
  roofingSurvey,
  steelCutPlan,
  steelSchedule,
  structureReport,
  systemPerformance,
  type PriceBook,
  type ProjectEstimate,
  type StructuralElement,
  type TakeoffV2,
  policyRegister,
} from '@contain3r/engine';
import { CROSSING_STATES, inText,
  CONNECTION_METHOD_LABELS,
  COST_CATEGORIES,
  MEMBER_ROLE_LABELS,
  OPENING_DEFS,
  ROOF_CONFIG_LABELS,
  SURFACE_LABELS,
  containerLabel,
  documentStatus,
  engineeredElements,
  formatArea,
  formatLength,
  type AlternativeDesign,
  type CostCategory,
  type ContainerEntity,
  type Design,
  type StructureDesign,
  ATTACHMENT_POLICIES,
  ATTACHMENT_RULES,
} from '@contain3r/model/v4';
import { containerRect } from '@contain3r/geometry';
import type { Cell, Column, ReportDoc, Section, Table } from './doc.js';

const SUPPORT_WORDS = { verified: 'documented', failed: 'FAILED', unverified: 'not verified', 'not-applicable': '' } as const;


export const CONSTRUCTION_SECTIONS = ['takeoff', 'structure', 'openings', 'steel', 'welding', 'waterproofing', 'insulation', 'roofing', 'labour', 'equipment', 'costs', 'alternatives', 'engineering', 'checklist'] as const;
export type ConstructionSection = (typeof CONSTRUCTION_SECTIONS)[number];
export const CONSTRUCTION_SECTION_LABEL: Record<ConstructionSection, string> = {
  takeoff: 'Material takeoff',
  structure: 'Structural modifications',
  openings: 'Openings',
  steel: 'Steel',
  welding: 'Welding and connections',
  waterproofing: 'Waterproofing and corrosion',
  insulation: 'Insulation',
  roofing: 'Roofing and drainage',
  labour: 'Labor',
  equipment: 'Equipment',
  costs: 'Cost breakdown',
  alternatives: 'Alternatives compared',
  engineering: 'Outstanding engineering',
  checklist: 'Construction checklist',
};
/** only in the priced version */
export const PRICED_ONLY: ReadonlySet<ConstructionSection> = new Set(['costs']);

export interface ConstructionInput {
  project: { name: string; revision: number; appVersion: string; build?: string };
  at: Date;
  doc: Design;
  takeoff: TakeoffV2;
  /** approved products and their prices; null when products were not checked */
  prices: PriceBook | null;
  alternatives?: readonly { name: string; design: AlternativeDesign }[];
}
export interface ConstructionOptions {
  prices: boolean;
  sections: readonly ConstructionSection[];
}

const PLANNING = 'Planning quantities from a design takeoff. Not engineering, not a permit approval, not a quote.';
const col = (key: string, label: string, width: number, kind: Column['kind'] = 'text', empty?: string): Column => ({ key, label, kind, width, ...(empty ? { empty } : {}) });
const PRELIM = 'preliminary-engineering';
/** an item nobody should order or fabricate from yet */
const onHold = (i: { confidence: string }) => i.confidence === PRELIM;
const isLabour = (k: string) => /^(labor|crew)\./.test(k);
const isEquipment = (k: string) => k.startsWith('equipment.');

/** the member's element (or the project) is covered by an approved, current engineering document */
function readyMembers(doc: Design): { ready: StructureDesign; held: { id: string; why: string }[] } {
  const st = doc.structure ?? { sections: {}, members: {}, connections: {}, documents: {} };
  const engineered = engineeredElements(doc);
  const held: { id: string; why: string }[] = [];
  const members: StructureDesign['members'] = {};
  for (const [id, m] of Object.entries(st.members)) {
    if (!m.sectionId) held.push({ id, why: 'No section entered' });
    else if (!engineered.has(m.elementId ?? 'project')) {
      const stale = Object.values(st.documents).some((d) => d.elements.includes(m.elementId ?? 'project') && documentStatus(doc, d).state === 'invalidated');
      held.push({ id, why: stale ? 'The design changed after the engineer’s approval' : 'No approved engineering document' });
    } else members[id] = m;
  }
  return { ready: { ...st, members }, held };
}

export function constructionReport(input: ConstructionInput, opts: ConstructionOptions): ReportDoc {
  const { doc, takeoff } = input;
  const estimateFor = (d: Design, t: TakeoffV2): ProjectEstimate => projectEstimate({ doc: d, takeoff: t, prices: input.prices, now: input.at });
  const estimate = estimateFor(doc, takeoff);
  const len = (mm: number) => formatLength(mm, doc.units);
  const levelName = new Map(doc.levels.map((l) => [l.id, l.name]));
  const rep = structureReport(doc, takeoff);
  const engineered = engineeredElements(doc);
  const costOf = new Map(estimate.lines.filter((l) => l.itemKey).map((l) => [l.itemKey!, l]));
  const items = takeoff.items.filter((i) => i.withWaste > 0 || i.gaps > 0);
  const money = (key: string): Cell => {
    const l = costOf.get(key);
    if (!l || l.status === 'info') return 'not priced apart';
    // a line without a price has no amount: never $0
    if (l.totalCents !== 0 || l.status === 'priced') return l.totalCents;
    return l.status === 'covered' ? 'in another price' : l.status === 'owner' ? 'own work' : null;
  };
  const itemTable = (list: typeof items): Table => ({
    columns: [col('i', 'Item', 34), col('r', 'Required', 10, 'quantity', '—'), col('w', 'With waste', 10, 'quantity', 'missing'), col('u', 'Unit', 6), col('n', 'Status', 26), ...(opts.prices ? [col('c', 'Cost', 12, 'money', 'No price')] : [])],
    rows: list.map((i) => [i.label, i.gaps && !i.required ? null : i.required, i.gaps && !i.withWaste ? null : i.withWaste, i.unit, itemStatus(i), ...(opts.prices ? [money(i.itemKey)] : [])]),
  });
  const byCategory = (...cats: CostCategory[]) => items.filter((i) => cats.includes(itemCategory(i.itemKey, i.trade)) && !isLabour(i.itemKey) && !isEquipment(i.itemKey));
  const want = (s: ConstructionSection) => opts.sections.includes(s) && (opts.prices || !PRICED_ONLY.has(s));
  const out: Section[] = [];
  const top = (key: ConstructionSection, s: Omit<Section, 'heading' | 'key'>) => out.push({ key, heading: CONSTRUCTION_SECTION_LABEL[key], ...s });
  const sub = (heading: string, s: Omit<Section, 'heading' | 'level'>) => out.push({ heading, level: 2, ...s });

  if (want('takeoff')) {
    const mats = items.filter((i) => !isLabour(i.itemKey) && !isEquipment(i.itemKey));
    const ready = mats.filter((i) => !onHold(i));
    const hold = mats.filter(onHold);
    top('takeoff', { paragraphs: [`${ready.length} items measured from the design${hold.length ? `; ${hold.length} more wait for engineering and are listed apart` : ''}.`], ...(ready.length ? { table: itemTable(ready) } : {}) });
    if (hold.length) sub('Do not order yet: engineering outstanding', { paragraphs: ['These quantities are preliminary. They can change, or go away, when the engineer designs the work.'], table: itemTable(hold) });
  }

  const statusOf = (el: StructuralElement) => {
    const d = engineered.get(el.id);
    return d ? `Approved: ${d.title}` : 'UNRESOLVED: needs a licensed engineer';
  };
  // the marks of the drawings
  const { openings: marks, structural: sMarks } = designSnapshot(doc).marks;
  if (want('structure')) {
    const els = rep.elements.filter((e) => e.kind !== 'project');
    const st = doc.structure;
    top('structure', {
      paragraphs: [els.length ? 'Every place where container steel is cut, with the reinforcement and connections entered for it. Sizes to be checked on site.' : 'No container walls are cut in this design.'],
      ...(els.length
        ? {
            table: {
              columns: [col('m', 'Mark', 6), col('e', 'Modification', 26), col('l', 'Level', 9), col('w', 'Width', 9), col('h', 'Height', 9), col('p', 'Steel walls', 7, 'number'), col('r', 'Reinforcement entered', 28), col('s', 'Status', 24)],
              rows: els.map((e): Cell[] => {
                const mine = Object.values(st?.members ?? {}).filter((m) => m.elementId === e.id);
                return [
                  sMarks.get(e.id) ?? '—', e.label, levelName.get(e.levelId ?? '') ?? '', e.geometry ? len(e.geometry.spanMm) : '—', e.geometry ? len(e.geometry.heightMm) : '—', e.geometry?.panels ?? null,
                  mine.length ? mine.map((m) => `${MEMBER_ROLE_LABELS[m.role]}: ${m.sectionId ? (st!.sections[m.sectionId]?.designation ?? '?') : 'no section'}`).join('; ') : 'none',
                  statusOf(e),
                ];
              }),
            },
          }
        : {}),
    });
  }

  if (want('openings')) {
    const rows = Object.values(doc.entities)
      .flatMap((e) => {
        if (e.kind !== 'opening') return [];
        const host = e.hostId ? doc.entities[e.hostId] : undefined;
        const p = Object.values(doc.selections ?? {}).find((s) => s.entityId === e.id && s.slot === 'main')?.product;
        const inSteel = host?.kind === 'container';
        return [{ row: [marks.get(e.id) ?? '—', OPENING_DEFS[e.type].label, levelName.get(e.levelId) ?? '', inSteel ? `Steel wall, ${containerLabel(host)}` : host ? 'Interior wall' : 'Not in a wall', len(e.widthMm), len(e.heightMm), len(e.sillMm), p ? [p.manufacturer, p.model ?? p.name].filter(Boolean).join(' ') : 'not chosen', !inSteel ? '' : engineered.has(e.id) ? 'Approved' : 'UNRESOLVED'] as Cell[] }];
      })
      .sort((a, b) => String(a.row[0]).localeCompare(String(b.row[0]), 'en', { numeric: true }));
    top('openings', {
      paragraphs: [rows.length ? 'Sizes are of the unit; the rough opening comes from the product chosen.' : 'No doors or windows.'],
      ...(rows.length ? { table: { columns: [col('n', 'Mark', 5), col('t', 'Type', 20), col('l', 'Level', 8), col('h', 'In', 20), col('w', 'Width', 9), col('e', 'Height', 9), col('s', 'Sill', 8), col('p', 'Product', 18), col('g', 'Steel cut', 12)], rows: rows.map((r) => r.row) } } : {}),
    });
  }

  if (want('steel')) {
    const { ready, held } = readyMembers(doc);
    const sched = steelSchedule({ ...doc, structure: ready }, takeoff.records);
    const plan = new Map(steelCutPlan(sched.sections).map((p) => [p.sectionId, p]));
    top('steel', { paragraphs: ['A preliminary material schedule from the sections entered in the design. The approved drawings govern.'] });
    const rows = sched.sections.flatMap((s): Cell[][] => {
      const best = plan.get(s.section.id);
      const r = best?.results.find((x) => x.stock.id === best.recommended);
      const stock = r ? `${r.sticks} × ${r.stock.label}` : s.plates.length ? '' : best?.noStock ? 'no stock lengths entered' : 'no stock length fits';
      const group = new Map<string, { n: number; what: Set<string> }>();
      for (const p of s.pieces) {
        const k = len(p.lengthMm);
        const g = group.get(k) ?? { n: 0, what: new Set<string>() };
        g.n++;
        g.what.add(MEMBER_ROLE_LABELS[ready.members[p.memberId!]?.role ?? 'custom']);
        group.set(k, g);
      }
      return [
        ...[...group].map(([l, g], i): Cell[] => [s.section.designation, [...g.what].join(', '), g.n, l, i === 0 ? s.weightLb : null, i === 0 ? stock : '']),
        ...s.plates.map((p): Cell[] => [s.section.designation, 'Plate', p.count, `${p.wIn}″ × ${p.lIn}″`, s.pieces.length ? null : s.weightLb, '']),
      ];
    });
    sub('Ready for fabrication', {
      paragraphs: [rows.length ? 'Covered by an engineering document recorded as approved, and unchanged since.' : 'Nothing is ready for fabrication: no steel is covered by an approved, current engineering document.'],
      ...(rows.length ? { table: { columns: [col('s', 'Section', 18), col('r', 'Use', 20), col('n', 'Pieces', 7, 'number'), col('l', 'Length or size', 14), col('w', 'Weight of section, lb', 12, 'quantity'), col('b', 'Stock to buy', 16)], rows } } : {}),
    });
    if (held.length)
      sub('UNRESOLVED: do not fabricate or order', {
        paragraphs: ['Left out of the schedule above until the reason is resolved.'],
        table: {
          columns: [col('m', 'Member', 24), col('f', 'For', 28), col('s', 'Section', 16), col('w', 'Why', 34)],
          rows: held.map((h): Cell[] => {
            const m = doc.structure!.members[h.id]!;
            return [MEMBER_ROLE_LABELS[m.role], rep.elements.find((e) => e.id === (m.elementId ?? 'project'))?.label ?? m.elementId ?? '', m.sectionId ? (doc.structure!.sections[m.sectionId]?.designation ?? '') : '', h.why];
          }),
        },
      });
    const without = rep.elements.filter((e) => e.kind !== 'project' && e.geometry && !Object.values(doc.structure?.members ?? {}).some((m) => m.elementId === e.id));
    if (without.length) sub('Cut steel without reinforcement entered', { paragraphs: [`${without.map((e) => e.label).join('; ')}. The engineer decides what each needs.`] });
  }

  if (want('welding')) {
    const conns = Object.values(doc.structure?.connections ?? {});
    top('welding', {
      paragraphs: [conns.length ? 'Weld lengths come from the connection details entered, or from an allowance marked as one. A cut length is never a weld length.' : 'No connections are entered in this design.'],
      ...(conns.length
        ? {
            table: {
              columns: [col('f', 'For', 26), col('m', 'Method', 20), col('w', 'Where', 7), col('j', 'Joints', 7, 'number', '—'), col('l', 'Weld length, ft', 10, 'quantity', 'missing'), col('b', 'Bolts', 7, 'number', '—'), col('s', 'Status', 24)],
              rows: conns.map((c): Cell[] => {
                const el = rep.elements.find((e) => e.id === (c.elementId ?? 'project'));
                const lines = takeoff.records.filter((r) => r.subject.kind === 'connection' && r.subject.id === c.id && /^weld\.[a-z-]+\.(shop|site)$/.test(r.itemKey));
                const lf = lines.length && lines.every((r) => r.required !== null) ? lines.reduce((s, r) => s + r.required!, 0) : null;
                const welded = c.method !== 'bolted' && c.method !== 'mechanical';
                return [el?.label ?? '', CONNECTION_METHOD_LABELS[c.method], c.location, c.joints ?? null, welded ? lf : '—', c.joints && c.boltsPerJoint ? c.joints * c.boltsPerJoint : null, `${c.basis === 'allowance' ? 'Allowance. ' : ''}${el ? statusOf(el) : ''}`];
              }),
            },
          }
        : {}),
    });
    const l = byCategory('welding');
    if (l.length) sub('Welding quantities', { table: itemTable(l) });
  }

  const group = (key: ConstructionSection, note: string, none: string, ...cats: CostCategory[]) => {
    const l = byCategory(...cats);
    top(key, { paragraphs: [l.length ? note : none], ...(l.length ? { table: itemTable(l) } : {}) });
  };
  if (want('waterproofing')) group('waterproofing', 'Joints, flashing, sealants, membranes and coatings.', 'No weatherproofing is designed yet.', 'waterproofing', 'corrosion');
  const wet = want('waterproofing') ? wetPlaces(doc) : [];
  if (wet.length)
    sub('Places where water and rust start', {
      paragraphs: [
        'Every such place this home has, what is entered for it and what is not. An entry says that something is chosen, not that it works. Each is looked at before it is covered, and then once a year and after a storm.',
        'How long it lasts: the life expectancy chart of InterNACHI (2025-01-08) gives caulking 5 to 10 years and outside paint 7 to 10. The maker of each product and a coast nearby can ask for less.',
      ],
      table: {
        columns: [col('p', 'Place', 32), col('a', 'Amount', 14), col('e', 'Entered', 34), col('m', 'Missing', 26), col('l', 'Look for', 30)],
        rows: wet.map((x): Cell[] => [x.place, x.amount.of === 'places' ? String(x.amount.n) : x.amount.of === 'mm' ? formatLength(x.amount.n, doc.units) : formatArea(x.amount.n, doc.units), x.entered.join('; ') || 'nothing', x.missing.join('; ') || '—', x.look]),
      },
    });
  const holes = want('waterproofing') ? passageList(doc) : null;
  if (holes?.passages.length)
    sub('Holes that pipes, cables and ducts need', {
      paragraphs: [
        'Worked out from what is drawn, to be settled before the containers are lined. No hole is added to the design by this list; how each is made and closed is for the trades and the structural engineer.',
        `Entered under Weatherproofing so far: ${holes.kinds.map((k) => `${{ plumbing: 'plumbing', electrical: 'electrical', hvac: 'heating, cooling and air', roof: 'roof' }[k.kind]} ${k.entered} of at least ${k.needed}`).join('; ')}. Holes that serve two pipes count once when they are entered.`,
        `Not in the list: ${holes.open.join('; ')}.`,
      ],
      table: {
        columns: [col('w', 'For', 40), col('t', 'Through', 10), col('n', 'Number', 12), col('o', 'Note', 42)],
        rows: holes.passages.map((p): Cell[] => [p.what, p.through, p.count === null ? 'at least 1' : String(p.count), p.note ?? '']),
      },
    });
  const crossings = holes ? passageRegister(doc) : [];
  const book = crossings.length ? crossingBook(doc, crossings) : null;
  if (crossings.length) {
    const { most, least } = crossingHoles(crossings);
    const len = (mm: number) => crossingPlace(mm, doc);
    const marks = designSnapshot(doc).marks.containers;
    const place = (x: (typeof crossings)[number]) => (!x.at ? 'not known' : !x.containerId ? 'not in a container' : [x.fromWestMm === null ? '' : `${len(x.fromWestMm)} from west`, x.fromNorthMm === null ? '' : `${len(x.fromNorthMm)} from north`].filter(Boolean).join(', '));
    sub('Register of crossings: every place where a service passes the steel or the floor', {
      paragraphs: [
        `${most} crossings that what is drawn needs. They are not holes yet: none is in the design until it is entered under Weatherproofing. ${least < most ? `Refrigerant lines and the condensate drain of one unit come out within ${len(CROSSING_NEAR.shareMm)} of each other in ${most - least} places; sharing a hole there leaves ${least}, if both trades agree.` : ''}`.trim(),
        'Before the dash stands the mark of the fixture or unit on the plans of its trade. The place is where the drawing puts the fixture or the way out, measured on the outside faces of the container, west and north as on the plan. The hole is larger than the pipe.',
        `“Near” names corner posts within ${len(CROSSING_NEAR.cornerMm)} and bottom rails within ${len(CROSSING_NEAR.railMm)}: planning distances of this program. The members under the floor are not known to it: look at the container before a place is fixed. Settled by the entries: ${book!.settled} of ${crossings.length}${book!.problems ? `; ${book!.problems} do not fit` : ''}. What is not entered is open.`,
      ],
      table: {
        columns: [col('m', 'Mark', 9), col('s', 'Service', 23), col('o', 'For', 23), col('c', 'Container', 9), col('t', 'Through', 10), col('p', 'Place', 29), col('h', 'Height', 8), col('d', 'Pipe', 7), col('n', 'Near, or may share with', 28)],
        rows: crossings.map((x): Cell[] => [x.mark, CROSSING_SERVICES[x.service], x.of, (x.containerId && marks.get(x.containerId)) ?? '—', x.side ? CROSSING_SIDES[x.side] : x.through, place(x), x.through === 'floor' ? '—' : x.heightMm === null ? 'open' : len(x.heightMm), x.pipeIn === null ? 'open' : `${x.pipeIn} in`, [...x.near, ...(x.shares.length ? [`shares with ${x.shares.join(', ')}`] : [])].join('; ')]),
      },
    });
  }
  const noted = book?.list.filter((s) => Object.keys(s.entry).length || s.problems.length) ?? [];
  if (noted.length)
    sub('What is settled for the crossings', {
      paragraphs: ['As entered by the owner from what the trades and the engineer said. It is a record, not an approval.'],
      table: {
        columns: [col('m', 'Mark', 9), col('h', 'Hole', 9), col('w', 'Sleeve, water, air, rust, fire', 50), col('s', 'State', 26), col('o', 'Still open', 30), col('p', 'Does not fit', 32)],
        rows: noted.map((s): Cell[] => [s.x.mark, s.entry.holeIn === undefined ? 'open' : `${s.entry.holeIn} in`, [s.entry.sleeve, s.entry.water, s.entry.air, s.entry.rust, s.entry.fire].map((t) => t ?? '—').join('; '), [CROSSING_STATES[s.entry.state ?? 'open'], s.entry.by, s.entry.date].filter(Boolean).join(', '), s.open.join(', ') || 'nothing', s.problems.join('; ')]),
      },
    });
  const joints = holes ? jointCrossings(doc) : [];
  const apart = holes ? overOpenGround(doc) : [];
  if (joints.length) {
    const len = (mm: number) => crossingPlace(mm, doc);
    const marks = designSnapshot(doc).marks.containers;
    const circuitsIn = new Set(joints.flatMap((x) => x.circuits)).size;
    sub('Cables and ducts from one container into the next, by place', {
      paragraphs: [
        `${joints.length === 1 ? '1 place' : `${joints.length} places`}, for ${circuitsIn === 1 ? '1 circuit' : `${circuitsIn} circuits`}${joints.some((x) => x.air.length) ? ' and the ducts or lines of the units named' : ''}. What comes through within ${len(CROSSING_NEAR.shareMm)} is one place. The routes are a sketch from the panel to the nearest device and on: an electrician who leads the cables together needs fewer places.`,
        'No hole is in the design by this list. The structural engineer agrees to each place before steel is drilled; every sleeve has smooth edges, and is sealed against water, air and rust. Fire protection where a rule asks for it is for the building department.',
        ...(apart.length ? [`Not at a joint: ${apart.join(', ')}. ${apart.length === 1 ? 'It goes' : 'They go'} from one building to another over open ground, where the sketch is no route: the electrician plans a cable in the ground or another protected way, or a panel in the other building.`] : []),
      ],
      table: {
        columns: [col('m', 'Mark', 7), col('c', 'Between', 11), col('p', 'Along the joint', 24), col('w', 'Wide', 8), col('s', 'What stands there', 26), col('n', 'Runs', 46), col('x', 'Near', 20)],
        rows: joints.map((x): Cell[] => {
          const c = doc.entities[x.between[0]] as ContainerEntity;
          const r = containerRect(c);
          const names = x.between.map((id) => marks.get(id) ?? '?');
          const north = Math.abs(x.at.x - r.minX) < 100 || Math.abs(x.at.x - r.maxX) < 100;
          return [x.mark, names.join(' and '), `${len(north ? x.at.y - r.minY : x.at.x - r.minX)} from ${north ? 'north' : 'west'} of ${names[0]}`, x.widthMm < 25 ? 'one run' : len(x.widthMm), { sides: 'both steel sides', beam: 'side taken out: past the beam over it', 'over-opening': 'an opening: the steel over it' }[x.steel], [...x.circuits, ...x.air].join(', '), x.postMm < CROSSING_NEAR.cornerMm ? 'a corner post: keep off it' : ''];
        }),
      },
    });
  }
  if (want('insulation')) {
    const d = doc.insulation;
    const builds = assemblySchedule(doc);
    const side = (a: { containerId: string; side?: string }) => {
      const c = doc.entities[a.containerId];
      return `${c?.kind === 'container' ? containerLabel(c) : ''}${a.side ? `, side ${a.side}` : ''}`;
    };
    // the ones that differ are named; the rest of that surface needs no list
    const where = (b: (typeof builds)[number]) => {
      const others = builds.filter((x) => x !== b && x.surface === b.surface);
      if (!others.length) return 'all of this kind';
      return !b.own && others.every((x) => x.own) ? 'all others of this kind' : [...new Set(b.at.map(side))].join('; ');
    };
    // a surface that nobody has chosen a build-up for is in no schedule: it is named
    const bare = d ? [...insulationSurvey(doc).present].filter((x) => !builds.some((b) => b.surface === x)) : [];
    top('insulation', {
      paragraphs: [
        d ? 'One line for each build-up; its layers follow below under the same mark. Nominal R-values are the sum of the rated layers, not the effective value. Areas are inside faces, less openings.' : 'No insulation design is entered yet.',
        ...(bare.length ? [`No build-up is chosen for: ${bare.map((x) => SURFACE_LABELS[x].toLowerCase()).join(', ')}.`] : []),
      ],
      ...(builds.length
        ? {
            table: {
              columns: [col('m', 'Mark', 7), col('s', 'Surface', 20), col('y', 'Build-up', 28), col('w', 'Where', 26), col('a', 'Area', 9), col('d', 'Depth inside the steel', 12), col('r', 'Nominal', 9)],
              rows: builds.map((b): Cell[] => {
                const p = systemPerformance(b.s, b.surface);
                return [b.mark, SURFACE_LABELS[b.surface], `${b.s.name}${b.own ? ', with framing of its own' : ''}`, where(b), formatArea(b.areaMm2, doc.units), b.insideMm === null ? 'not known' : len(b.insideMm), p.nominalR === null ? 'not known' : `R-${p.nominalR}`];
              }),
            },
          }
        : {}),
    });
    if (builds.length)
      sub('Build-ups, layer by layer', {
        paragraphs: ['From the outside in. “Not verified” means that a document for it is missing; “failed”, that as entered it goes into the container steel, reaches it, or hangs on glue without an approval. No layer here is an approved detail.'],
        table: {
          columns: [col('m', 'Mark', 7), col('n', 'No.', 5), col('l', 'Layer', 28), col('t', 'Thickness', 11), col('h', 'How it is held', 26), col('s', 'Support', 13), col('o', 'Open', 40)],
          rows: builds.flatMap((b) => b.layers.map((x, n): Cell[] => [b.mark, String(n + 1), x.name, x.layer.thicknessMm ? len(x.layer.thicknessMm) : x.thin ? '' : 'not entered', x.how, SUPPORT_WORDS[x.state], x.text])),
        },
      });
    const causes = envelopeCauses(doc);
    if (causes.length)
      sub('Why a layer is not settled, cause by cause', {
        paragraphs: ['“Wrong as entered” is a fault in what the design says. “Presumed” is a fault only if it is built the usual way, which nobody has entered. “Missing” is no fault: somebody has to enter or design it. Screws in the steel are not wrong in themselves; the policy of the project decides, and the engineer where they go.'],
        table: {
          columns: [col('m', 'Mark', 7), col('l', 'Layer', 24), col('c', 'Cause', 18), col('s', 'State', 16), col('t', 'What', 38), col('n', 'Next', 32)],
          rows: causes.map((x): Cell[] => [x.mark, x.layer, CAUSES[x.cause], CAUSE_WORDS[x.status], x.text, x.next]),
        },
      });
    const shellAll = thermalBoundary(doc);
    if (shellAll)
      sub('Insulation all round the home', {
        paragraphs: [boundaryText(shellAll)],
        table: {
          columns: [col('s', 'Outside surface', 30), col('a', 'Area', 14), col('i', 'Insulated', 14), col('r', 'Nominal', 14), col('o', 'Open', 50)],
          rows: shellAll.parts.map((x): Cell[] => [SURFACE_LABELS[x.surface], formatArea(x.areaMm2, doc.units), formatArea(x.insulatedMm2, doc.units), x.r, x.text]),
        },
      });
    if (doc.attachmentPolicy) {
      const policy = ATTACHMENT_POLICIES[doc.attachmentPolicy.kind];
      sub('What may be fixed to the containers', {
        paragraphs: [`Policy of this project: ${inText(policy.label)}. ${policy.text}`, 'The policy is the owner’s choice. It changes nothing that is drawn, and it is no approval. Openings and holes made on purpose are listed under weatherproofing, each with its own record.'],
        table: {
          columns: [col('t', 'Trade', 20), col('r', 'Rule', 30), col('s', 'State', 13), col('o', 'Known to be fixed at the containers', 62)],
          rows: policyRegister(doc).map((x): Cell[] => [x.label, ATTACHMENT_RULES[x.rule], x.state === 'not-applicable' ? 'Nothing' : SUPPORT_WORDS[x.state], x.items.length ? x.items.map((i) => i.text).join(' ') : 'Nothing is drawn or entered.']),
        },
      });
    }
    const layers = controlLayers(doc);
    if (layers?.rows.length)
      sub('Water, air, vapor and warmth, place by place', {
        paragraphs: [
          'Each of the four has to go on without a break from one place to the next. “Entered” means that the design names something for it, not that it works; “gap”, that as entered nothing stops it there or two layers work against each other; “open”, that it is not decided or cannot be seen here.',
          `Still needed from the owner or the designer of the envelope: ${layers.missing.join('; ')}.`,
          ...(layers.breaks.length ? [`The walls are insulated outside the steel, but not here: ${layers.breaks.join(', ').toLowerCase()}. The rails between them need a detail.`] : []),
        ],
        table: {
          columns: [col('p', 'Place', 26), ...CONTROLS.map((c) => col(c, CONTROL_LABELS[c], 26))],
          rows: layers.rows.map((x): Cell[] => [`${x.mark ? `${x.mark} ` : ''}${x.place}`, ...CONTROLS.map((c) => (x[c].state === 'not-applicable' ? '—' : `${CONTROL_WORDS[x[c].state]}: ${x[c].text}`))]),
        },
      });
    const l = byCategory('insulation');
    if (l.length) sub('Insulation quantities', { table: itemTable(l) });
  }
  if (want('roofing')) {
    const s = roofingSurvey(doc);
    const rows = (s?.plans ?? []).map((p): Cell[] => {
      const c = doc.entities[p.part.containerId];
      return [c?.kind === 'container' ? containerLabel(c) : '', levelName.get(c?.levelId ?? '') ?? '', ROOF_CONFIG_LABELS[p.config], p.pitchIn12 !== undefined ? `${p.pitchIn12} in 12` : 'not entered'];
    });
    top('roofing', { paragraphs: [s ? 'Every exposed container roof.' : 'No roof is chosen yet: the original steel roofs can stay, with or without a coating, or a new roof can go over them.'], ...(rows.length ? { table: { columns: [col('c', 'Container', 24), col('l', 'Level', 10), col('k', 'Shape', 24), col('p', 'Slope', 12)], rows } } : {}) });
    const l = byCategory('roofing');
    if (l.length) sub('Roofing quantities', { table: itemTable(l) });
  }
  const hours = (key: 'labour' | 'equipment', pick: (k: string) => boolean, note: string, none: string) => {
    const l = items.filter((i) => pick(i.itemKey));
    top(key, { paragraphs: [l.length ? note : none], ...(l.length ? { table: itemTable(l) } : {}) });
  };
  if (want('labour')) hours('labour', isLabour, 'Hours from the production rates entered in the design. Crew-hours and labor-hours of the same work are the same work, counted two ways.', 'No labor hours yet: enter production rates in the takeoff.');
  if (want('equipment')) hours('equipment', isEquipment, 'Machine hours from the production rates entered in the design.', 'No equipment hours yet.');

  /** an amount of zero is left blank: it is not a price */
  const amount = (c: number): Cell => (c === 0 ? null : c);
  if (want('costs'))
    top('costs', {
      paragraphs: [estimate.complete ? 'Every item that needs a price has one.' : `INCOMPLETE: ${estimate.unpriced.length} of ${estimate.toPrice} items have no price and are not in the total.`, 'An estimate from the prices approved or entered in the project, not a quote.'],
      table: {
        columns: [col('c', 'Category', 30), col('m', 'Materials', 12, 'money', '—'), col('l', 'Labor', 12, 'money', '—'), col('e', 'Equipment', 12, 'money', '—'), col('k', 'Contractors', 12, 'money', '—'), col('o', 'Other', 12, 'money', '—'), col('t', 'Total', 13, 'money', 'No price'), col('u', 'Without a price', 8, 'number')],
        rows: estimate.categories.filter((c) => c.totalCents !== 0 || c.unpriced > 0).map((c): Cell[] => [COST_CATEGORIES[c.id], amount(c.materialCents), amount(c.labourCents), amount(c.equipmentCents), amount(c.contractCents), amount(c.otherCents), c.totalCents === 0 && c.unpriced ? null : c.totalCents, c.unpriced]),
        total: ['Total', amount(estimate.totals.materialCents), amount(estimate.totals.labourCents), amount(estimate.totals.equipmentCents), amount(estimate.totals.contractCents), amount(estimate.totals.otherCents), amount(estimate.totals.totalCents), estimate.unpriced.length],
      },
    });

  if (want('alternatives')) {
    const list = [{ name: 'This design', estimate }, ...(input.alternatives ?? []).map((a) => ({ name: a.name, estimate: estimateFor(a.design as Design, computeTakeoffV2(a.design as Design)) }))];
    top('alternatives', {
      paragraphs: [list.length > 1 ? 'Each alternative is a whole design kept beside this one.' : 'No alternatives are kept with this design.'],
      ...(list.length > 1
        ? {
            table: {
              columns: [col('n', 'Design', 26), col('a', 'Finished living area, sq ft', 12, 'quantity'), col('e', 'Open engineering points', 12, 'number'), col('u', 'Items without a price', 12, 'number'), ...(opts.prices ? [col('t', 'Priced so far', 13, 'money'), col('c', 'Complete', 9)] : [])],
              rows: list.map((x): Cell[] => [x.name, x.estimate.livingSf, x.estimate.engineering.items.length + x.estimate.engineering.flags.length, x.estimate.unpriced.length, ...(opts.prices ? [x.estimate.totals.totalCents, x.estimate.complete ? 'yes' : 'no'] : [])]),
            },
          }
        : {}),
    });
  }

  if (want('engineering')) {
    const { items: prelim, flags } = estimate.engineering;
    top('engineering', {
      paragraphs: [flags.length + prelim.length ? 'To be resolved by a licensed engineer before fabrication, ordering or a permit.' : 'The design’s own checks found nothing outstanding. That is not an engineering review.'],
      ...(flags.length ? { table: { columns: [col('n', 'No.', 4), col('p', 'Point', 90)], rows: flags.map((f, i) => [String(i + 1), f]) } } : {}),
    });
    if (prelim.length) sub('Preliminary quantities', { paragraphs: [`${prelim.join('; ')}.`] });
  }

  if (want('checklist')) {
    const c = constructionChecklist(doc, takeoff);
    const no = new Map(c.tasks.map((t, i) => [t.id, i + 1]));
    top('checklist', {
      paragraphs: [CHECKLIST_NOTE, `${c.done} of ${c.tasks.length} finished; ${c.reviews} still need a professional; ${c.unresolved} open points.`, ...(c.tasks.some((t) => t.hold) ? ['At each task that begins with STOP, work waits until someone has looked: the next task covers what is to be seen.'] : [])],
      ...(c.tasks.length
        ? {
            table: {
              columns: [col('n', 'No.', 4), col('d', 'Done', 5, 'check'), col('p', 'Phase', 13), col('t', 'Task', 24), col('w', 'In this design', 32), col('a', 'After', 7), col('r', 'Professional', 16), col('s', 'Status', 14)],
              rows: c.tasks.map((t): Cell[] => [String(no.get(t.id)), null, CHECKLIST_PHASES[t.phase], t.label, t.detail + (t.mark?.note ? ` Note: ${t.mark.note}` : ''), t.after.map((a) => no.get(a)).join(', '), t.professional ?? '', TASK_STATUS_LABELS[t.status] + (t.status === 'done' && t.mark?.at ? ` ${t.mark.at.slice(0, 10)}` : '')]),
            },
          }
        : {}),
    });
    const time = doc.entities && c.tasks.length ? buildSchedule(doc) : null;
    if (time) {
      const at = (n: number) => (time.start ? dayOf(time.start, n) : n === 0 ? 'the first day' : `day ${n}`);
      sub('Time the work takes', {
        paragraphs: [
          scheduleText(time),
          `Led by ${time.by === 'owner' ? 'the owner' : 'a contractor'}; counted with ${time.people} ${time.people === 1 ? 'person' : 'people'}, ${time.week} ${time.week === 1 ? 'day' : 'days'} a week, 8 hours a day.${doc.schedule?.people && doc.schedule.week ? '' : ' Where nobody entered these, they are assumptions.'} “Average house” is ${WEEKS_SOURCE}, and is not from this design. A task without a time counts as none, so the real end is later. “Can slip” is by the times that are known.`,
        ],
        table: {
          columns: [col('n', 'No.', 5), col('t', 'Task', 34), col('d', 'Days of work', 10), col('f', 'From', 20), col('w', 'Waits first', 10), col('s', 'Begins', 13), col('e', 'Ends', 13), col('l', 'Can slip', 12)],
          rows: time.tasks.map((t): Cell[] => [String(no.get(t.task.id)), t.task.label, t.days === null ? '—' : String(Math.round(t.days * 10) / 10), TIME_FROM[t.from], t.wait ? `${t.wait} days` : '', at(t.start), at(t.end), t.from === 'done' ? '' : t.critical ? 'no: longest chain' : `${t.slack} days`]),
        },
      });
      if (opts.prices && time.payments.length)
        sub('Money by stage', {
          paragraphs: ['What each stage costs in the estimate, and the task with which it is reached. When money is due is for the contracts to say. What is paid over the whole job is not in here.'],
          table: { columns: [col('s', 'Stage', 34), col('c', 'Cost', 16, 'money'), col('a', 'Reached with', 40), col('d', 'When, at the earliest', 18), col('u', 'Parts without a price', 16)], rows: time.payments.map((p): Cell[] => [p.label, p.cents, p.after, at(p.day), p.unpriced ? String(p.unpriced) : '']) },
        });
    }
    const open = c.tasks.filter((t) => t.issues.length && t.status !== 'not-needed');
    if (open.length) sub('Unresolved before these tasks', { table: { columns: [col('t', 'Task', 26), col('i', 'Open point', 80)], rows: open.flatMap((t) => {
              // what the engineering list says already is named by its number there, not said again
              const no = want('engineering') ? t.issues.map((i) => estimate.engineering.flags.indexOf(i) + 1).filter((n) => n > 0) : [];
              const rest = t.issues.filter((i) => !no.length || !estimate.engineering.flags.includes(i));
              return [...(no.length ? [[t.label, `Outstanding engineering, point${no.length === 1 ? '' : 's'} ${no.sort((a, b) => a - b).join(', ')}`] as Cell[]] : []), ...rest.map((i): Cell[] => [t.label, i])];
            }) } });
  }

  return {
    title: opts.prices ? 'Construction schedules' : 'Construction schedules, unpriced',
    subtitle: input.project.name,
    meta: meta(input, [['Prices', opts.prices ? 'included' : 'not included']]),
    sections: out,
    footer: `${input.project.name} · revision ${input.project.revision} · ${PLANNING}`,
    contents: out.length > 3,
  };
}

function itemStatus(i: { confidence: string; gaps: number }): string {
  return [onHold(i) ? 'ENGINEERING OUTSTANDING' : '', i.gaps ? `${i.gaps} part${i.gaps === 1 ? '' : 's'} not measured` : ''].filter(Boolean).join('; ') || i.confidence;
}
const meta = (input: Pick<ConstructionInput, 'project' | 'at'>, more: [string, string][]): [string, string][] => [
  ['Project', input.project.name],
  ['Design revision', String(input.project.revision)],
  ['Date', input.at.toISOString().slice(0, 10)],
  ...more,
  ['App', `Contain3r ${input.project.appVersion}${input.project.build ? ` (${input.project.build})` : ''}`],
];

/** trades with work in this design, for quote requests */
export const quoteTrades = (t: Pick<TakeoffV2, 'items'>): string[] => [...new Set(t.items.filter((i) => i.withWaste > 0 || i.gaps > 0).map((i) => i.trade).filter(Boolean))].sort();

/** What a contractor needs to quote one trade: quantities and blank columns, never a price. */
export function quoteRequest(input: Pick<ConstructionInput, 'project' | 'at' | 'takeoff'>, trade: string): ReportDoc {
  const mine = input.takeoff.items.filter((i) => i.trade === trade && (i.withWaste > 0 || i.gaps > 0));
  const firm = mine.filter((i) => !onHold(i));
  const hold = mine.filter(onHold);
  const table = (l: typeof mine): Table => ({
    columns: [col('i', 'Item', 34), col('q', 'Quantity', 10, 'quantity', 'to measure'), col('u', 'Unit', 6), col('m', 'Material price', 11), col('l', 'Labor price', 11), col('n', 'Your notes', 20)],
    rows: l.map((i): Cell[] => [i.label, i.withWaste || null, i.unit, '', '', i.gaps ? `${i.gaps} part${i.gaps === 1 ? '' : 's'} not measured yet` : '']),
  });
  return {
    title: `Quote request: ${trade}`,
    subtitle: input.project.name,
    meta: meta(input, [['Trade', trade]]),
    sections: [
      {
        heading: 'What we need',
        paragraphs: [
          'Please quote the work below. State what is included and excluded, your licence and insurance, start date, duration, and how long the quote is valid. Check the quantities yourself: they come from a design takeoff.',
          'Company: ______________________    Licence: ______________________    Valid until: ______________',
        ],
      },
      { heading: 'Scope and quantities', ...(firm.length ? { table: table(firm) } : { paragraphs: ['No firm quantities for this trade yet.'] }) },
      ...(hold.length ? [{ heading: 'Budget figure only: engineering outstanding', paragraphs: ['Do not fabricate or order from these. They wait for a licensed engineer’s design and will be quoted again from it.'], table: table(hold) }] : []),
    ],
    footer: `${input.project.name} · revision ${input.project.revision} · ${PLANNING}`,
  };
}
