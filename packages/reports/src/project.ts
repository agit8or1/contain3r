/**
 * Complete project report from one snapshot: a cover page, contents, the project summary
 * (levels, containers, areas, estimate status), automated design checks, cost summary, drawing
 * sheets, the bill of materials with its gaps, and method and limitations. Sections can be left
 * out. The bill of materials parts are those of `bomReport`, so both reports agree.
 *
 * Measurements arrive formatted (the caller owns units and number formats); counts are numbers.
 * Nothing here invents a value: unknown areas are passed as text such as "not measured".
 */
import { bomReport, REPORT_PLANNING_NOTE, type BomGroup, type BomInput } from './bom.js';
import type { Figure, ReportDoc, Section } from './doc.js';
import { formatMoney } from './doc.js';

export const CHECKS_NOT_APPROVAL =
  'The automated design checks are a screening aid. They are not a building code review, a structural review or a permit approval.';

export interface ProjectLevel {
  name: string;
  /** elevation of the floor, formatted */
  elevation: string;
  containers: number;
  /** union of container footprints, formatted */
  footprint: string;
  rooms: number;
}

export interface ProjectFacts {
  levels: ProjectLevel[];
  /** containers grouped by type, e.g. "40 ft high cube" × 4 */
  containerTypes: { label: string; count: number }[];
  totals: {
    containers: number;
    doors: number;
    windows: number;
    rooms: number;
    /** sum over levels of the union of container footprints, formatted */
    footprint: string;
    /** net interior area of rooms (typical interior sizes, unverified), formatted */
    netInterior: string;
    /** interior wall length, formatted */
    interiorWall: string;
  };
  units: 'imperial' | 'metric';
}

export interface ProjectCheck {
  severity: 'error' | 'warning' | 'info';
  level: string;
  message: string;
  engineering: boolean;
}

/** One row of the finish schedule (render3d `finishSchedule`): a selection, never a product or price. */
export interface ProjectFinishRow {
  level: string;
  surface: string;
  finish: string;
  /** #rrggbb or '' */
  colour: string;
  paintable: boolean;
  items: { name: string; count: number }[];
  /** chosen in the design (false: the default the 3D view draws) */
  chosen: boolean;
}

export const FINISHES_NOT_PRODUCTS =
  'Finishes are selections for the drawings and the 3D view, not products: they carry no brand, price or performance data and do not change any quantity in the bill of materials.';

/** A contractor line (contractors.ts in the model): a quote or the owner's estimate. */
export interface ProjectContractorRow {
  trade: string;
  contractor?: string;
  scope?: string;
  basis: 'quote' | 'estimate';
  /** null: not priced */
  amountCents: number | null;
  date?: string;
  expires?: string;
  expired: boolean;
  included: boolean;
  includesMaterials: boolean;
  /** approved products of the same trade also counted (cents), when the price includes materials */
  overlapCents: number;
}
export interface ProjectContractors {
  rows: readonly ProjectContractorRow[];
  includedCents: number;
  quotedCents: number;
  estimatedCents: number;
  includedUnpriced: number;
  /** approved products total (null: none priced), for the project total */
  materialsCents: number | null;
}

export interface ProjectReportInput extends BomInput {
  facts: ProjectFacts;
  checks: readonly ProjectCheck[];
  /** drawings in sheet order (plan per level, 3D view); the writers resolve `ref` */
  drawings: readonly Figure[];
  /** finish schedule rows; the section is left out when absent */
  finishes?: readonly ProjectFinishRow[];
  /** contractor prices; the subsection is left out when there are none */
  contractors?: ProjectContractors;
}

export const PROJECT_SECTIONS = ['summary', 'checks', 'costs', 'drawings', 'finishes', 'bom', 'method'] as const;
export type ProjectSection = (typeof PROJECT_SECTIONS)[number];
export const PROJECT_SECTION_LABEL: Record<ProjectSection, string> = {
  summary: 'Project summary',
  checks: 'Design checks',
  costs: 'Cost summary',
  drawings: 'Drawing sheets',
  finishes: 'Finish schedule',
  bom: 'Bill of materials',
  method: 'Method and limitations',
};

export interface ProjectReportOptions {
  group: BomGroup;
  /** false: no prices anywhere and no cost summary */
  prices: boolean;
  /** sections to include (default: all) */
  sections?: readonly ProjectSection[];
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 } as const;

export function projectReport(input: ProjectReportInput, opts: ProjectReportOptions): ReportDoc {
  const want = new Set(opts.sections ?? PROJECT_SECTIONS);
  const bom = bomReport(input, { group: opts.group, prices: opts.prices, form: 'condensed' });
  const part = (key: string) => bom.sections.find((s) => s.key === key);
  const f = input.facts;
  const sections: Section[] = [];

  const errors = input.checks.filter((c) => c.severity === 'error').length;
  const warnings = input.checks.filter((c) => c.severity === 'warning').length;
  const engChecks = input.checks.filter((c) => c.engineering).length;

  if (want.has('summary')) {
    const levelsWithContainers = f.levels.filter((l) => l.containers > 0).length;
    sections.push({
      key: 'summary',
      heading: PROJECT_SECTION_LABEL.summary,
      paragraphs: [
        `${plural(f.totals.containers, 'container')} on ${plural(levelsWithContainers, 'level')}, ${f.totals.footprint} of container footprint (all levels), ${plural(f.totals.rooms, 'room')}.`,
        'Areas use typical ISO 668 container sizes. Net interior areas use typical interior sizes and are unverified until the containers are measured.',
      ],
      table: {
        columns: [
          { key: 'k', label: 'Design', kind: 'text', width: 30 },
          { key: 'v', label: 'Value', kind: 'text', width: 30 },
        ],
        rows: [
          ['Levels', String(f.levels.length)],
          ['Containers', String(f.totals.containers)],
          ['Container footprint (all levels)', f.totals.footprint],
          ['Rooms', String(f.totals.rooms)],
          ['Net interior area of rooms (unverified)', f.totals.netInterior],
          ['Doors', String(f.totals.doors)],
          ['Windows', String(f.totals.windows)],
          ['Interior wall length', f.totals.interiorWall],
          ['Units', f.units === 'metric' ? 'metric' : 'feet and inches'],
        ],
      },
    });
    sections.push({
      key: 'levels',
      heading: 'Levels',
      level: 2,
      table: {
        columns: [
          { key: 'n', label: 'Level', kind: 'text', width: 20 },
          { key: 'e', label: 'Floor elevation', kind: 'text', width: 14 },
          { key: 'c', label: 'Containers', kind: 'number', width: 10 },
          { key: 'f', label: 'Footprint', kind: 'text', width: 14 },
          { key: 'r', label: 'Rooms', kind: 'number', width: 8 },
        ],
        rows: f.levels.map((l) => [l.name, l.elevation, l.containers, l.footprint, l.rooms]),
      },
    });
    if (f.containerTypes.length)
      sections.push({
        key: 'container-types',
        heading: 'Containers by type',
        level: 2,
        table: {
          columns: [
            { key: 't', label: 'Type', kind: 'text', width: 30 },
            { key: 'n', label: 'Count', kind: 'number', width: 8 },
          ],
          rows: f.containerTypes.map((c) => [c.label, c.count]),
        },
      });
    sections.push({
      key: 'status',
      heading: 'Estimate status',
      level: 2,
      paragraphs: [...(part('summary')?.paragraphs ?? [])],
      table: {
        columns: [
          { key: 'k', label: 'Check', kind: 'text', width: 34 },
          { key: 'v', label: 'Result', kind: 'text', width: 40 },
        ],
        rows: [
          [
            'Design checks',
            input.checks.length
              ? `${plural(errors, 'error')}, ${plural(warnings, 'warning')}${engChecks ? `, ${engChecks} need engineering` : ''}`
              : 'no problems found',
          ],
          ['Products', input.matches ? 'checked' : 'not checked'],
          ['Quantity gaps', String(input.items.filter((i) => i.gaps > 0).length)],
          [
            'Engineering-dependent items',
            String(input.items.filter((i) => i.confidence === 'preliminary-engineering').length),
          ],
        ],
      },
    });
  }

  if (want.has('checks')) {
    const sorted = [...input.checks].sort(
      (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.level.localeCompare(b.level),
    );
    sections.push({
      key: 'checks',
      heading: PROJECT_SECTION_LABEL.checks,
      pageBreak: true,
      paragraphs: [
        input.checks.length
          ? `The design checks found ${plural(errors, 'error')} and ${plural(warnings, 'warning')}.`
          : 'The design checks found no problems.',
        'They look for overlapping containers, unsupported or poorly bearing containers, broken joins, removed container walls, blocked openings and products that do not fit. They do not check building codes, structure, fire safety or energy.',
        CHECKS_NOT_APPROVAL,
      ],
      ...(sorted.length
        ? {
            table: {
              columns: [
                { key: 's', label: 'Severity', kind: 'text', width: 9 },
                { key: 'l', label: 'Level', kind: 'text', width: 14 },
                { key: 'm', label: 'Finding', kind: 'text', width: 60 },
                { key: 'e', label: 'Engineering', kind: 'text', width: 10 },
              ],
              rows: sorted.map((c) => [c.severity, c.level, c.message, c.engineering ? 'required' : '']),
            },
          }
        : {}),
    });
  }

  if (want.has('costs') && opts.prices) {
    sections.push({
      key: 'costs',
      heading: PROJECT_SECTION_LABEL.costs,
      pageBreak: true,
      paragraphs: [
        ...(part('summary')?.paragraphs ?? []),
        'Costs are the approved products at their current recorded prices. They are estimates, not quotes, unless the price source says supplier quote. Labour, engineering, permits and site work are not included unless they are listed as lines.',
      ],
    });
    for (const key of ['subtotals', 'delivered']) {
      const s = part(key);
      if (s) sections.push({ ...s, level: 2 });
    }
    const c = input.contractors;
    if (c && c.rows.length) {
      const twice = c.rows.some((r) => r.included && r.overlapCents > 0);
      sections.push({
        key: 'contractors',
        heading: 'Contractors',
        level: 2,
        paragraphs: [
          `Contractors in the total: ${formatMoney(c.includedCents)} (contractors' quotes ${formatMoney(c.quotedCents)}; the owner's estimates ${formatMoney(c.estimatedCents)}, which are not quotes).` +
            (c.includedUnpriced ? ` ${plural(c.includedUnpriced, 'line')} not priced yet, so the total is incomplete.` : ''),
          ...(c.materialsCents !== null
            ? [
                `Approved products ${formatMoney(c.materialsCents)} + contractors ${formatMoney(c.includedCents)} = ${formatMoney(c.materialsCents + c.includedCents)}.` +
                  (twice ? ' Some contractor prices include materials that are also approved as products (column “Also in products”): those are counted twice.' : ''),
              ]
            : []),
        ],
        table: {
          columns: [
            { key: 't', label: 'Trade', kind: 'text', width: 18 },
            { key: 'c', label: 'Contractor', kind: 'text', width: 16 },
            { key: 's', label: 'Scope', kind: 'text', width: 24 },
            { key: 'b', label: 'Basis', kind: 'text', width: 12 },
            { key: 'd', label: 'Date / expires', kind: 'text', width: 14 },
            { key: 'a', label: 'Price', kind: 'money', width: 12, empty: 'not priced' },
            { key: 'i', label: 'In total', kind: 'text', width: 7 },
            { key: 'o', label: 'Also in products', kind: 'money', width: 10, empty: '' },
          ],
          rows: c.rows.map((r) => [
            r.trade,
            r.contractor ?? '',
            [r.scope, r.includesMaterials ? 'includes materials' : ''].filter(Boolean).join('; '),
            r.basis === 'quote' ? 'quote' : 'owner estimate',
            [r.date, r.expires ? (r.expired ? 'EXPIRED ' : '') + r.expires : ''].filter(Boolean).join(' / '),
            r.amountCents,
            r.included ? 'yes' : 'no',
            r.overlapCents || null,
          ]),
        },
      });
    }
  }

  if (want.has('drawings')) {
    sections.push({
      key: 'drawings',
      heading: PROJECT_SECTION_LABEL.drawings,
      pageBreak: true,
      paragraphs: input.drawings.length
        ? [
            'Plan sheets are drawn to scale on their own paper size; print them at 100 % ("actual size"). The scale bar on each sheet shows the scale. The 3D view is an illustration, not to scale.',
          ]
        : ['No drawing could be made for this design.'],
      figures: [...input.drawings],
    });
  }

  if (want.has('finishes') && input.finishes) {
    const rows = input.finishes;
    const defaults = rows.filter((r) => !r.chosen).length;
    sections.push({
      key: 'finishes',
      heading: PROJECT_SECTION_LABEL.finishes,
      pageBreak: true,
      paragraphs: [
        rows.some((r) => r.chosen)
          ? `${plural(rows.length - defaults, 'row')} chosen in the design, ${plural(defaults, 'row')} with the default the 3D view draws.`
          : 'No finishes have been chosen yet: every row shows the default the 3D view draws.',
        FINISHES_NOT_PRODUCTS,
      ],
      table: {
        columns: [
          { key: 'l', label: 'Level', kind: 'text', width: 12 },
          { key: 's', label: 'Surface', kind: 'text', width: 14 },
          { key: 'f', label: 'Finish', kind: 'text', width: 24 },
          { key: 'c', label: 'Colour', kind: 'text', width: 9 },
          { key: 'i', label: 'Items', kind: 'text', width: 34 },
          { key: 'n', label: 'Count', kind: 'number', width: 7 },
          { key: 'o', label: 'Source', kind: 'text', width: 9 },
        ],
        rows: rows.map((r) => [
          r.level,
          r.surface,
          r.finish,
          r.colour || (r.paintable ? 'default' : '—'),
          r.items.map((i) => (i.count > 1 ? `${i.name} ×${i.count}` : i.name)).join(', '),
          r.items.reduce((n, i) => n + i.count, 0),
          r.chosen ? 'chosen' : 'default',
        ]),
      },
    });
  }

  if (want.has('bom')) {
    const b = part('bom')!;
    sections.push({ ...b, heading: PROJECT_SECTION_LABEL.bom, pageBreak: true });
    for (const key of ['missing-prices', 'missing-quantities', 'engineering']) {
      const s = part(key);
      if (s) sections.push({ ...s, level: 2 });
    }
  }

  if (want.has('method')) {
    const m = part('method')!;
    sections.push({
      key: 'method',
      heading: PROJECT_SECTION_LABEL.method,
      pageBreak: !want.has('bom'),
      paragraphs: [
        ...(m.paragraphs ?? []).filter((p) => p !== REPORT_PLANNING_NOTE),
        CHECKS_NOT_APPROVAL,
        'Engineering-dependent quantities (foundations, structural reinforcement at cut openings, connections) are preliminary until a licensed engineer specifies them.',
        REPORT_PLANNING_NOTE,
      ],
    });
  }

  return {
    title: 'Project report',
    subtitle: input.project.name,
    meta: bom.meta.filter(([k]) => k !== 'Grouping'),
    sections,
    footer: bom.footer,
    cover: { notice: `${REPORT_PLANNING_NOTE} ${CHECKS_NOT_APPROVAL}` },
    contents: true,
  };
}
