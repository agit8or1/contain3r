/**
 * The same home with a framed shell in place of the containers (cost directive, section 23). Compared is only the shell:
 * what carries, closes and stands under the home. Rooms, services, doors and windows are the same in both and left out.
 * Framed figures are averages for each square foot of floor; a system whose published price does not say what it is for
 * has no figure. Neither way is called cheaper where the ranges overlap.
 */
import { CONTAINER_SPECS, type ContainerEntity, type CostScope, type Design, type MarketSource } from '@contain3r/model/v4';
import { designSteelCuts, interiorSize } from '@contain3r/engine';
import { containerRect, netCuts } from '@contain3r/geometry';
import { planCost, type PlanCost } from '../costs.js';
import { scopeLines, scopeOfRow } from './scopes.js';

const NAHB: MarketSource = { title: 'NAHB, Cost of Constructing a Home 2024, 41 builders, homes of 2,647 sq ft on average', url: 'https://www.nahb.org/-/media/AB4EFC742624475A97A0A62189986FF8.ashx', date: '2025-01-20' };
const PRICER: MarketSource = { title: 'ThePricer', url: 'https://www.thepricer.org/house-framing-cost/', date: '2026-08-30' };
const NAHB_SF = 2647;
/** dollars for the average home of the survey, by its own lines */
export const FRAMED_SHELL = {
  framing: { label: 'Framing, trusses, sheathing and metal', dollars: 49_763 + 12_903 + 6_513 + 1_718 },
  foundation: { label: 'Excavation, foundation and backfill', dollars: 43_002 },
  exterior: { label: 'Finish of the outside walls', dollars: 24_450 },
  roofing: { label: 'Roof covering', dollars: 16_732 },
} as const;
/** framing 7 and sheathing 2 dollars a square foot: the low end of the other source */
const LOW_FRAMING = 9;
export const FRAMED_SOURCES = [NAHB, PRICER];

/** parts of the estimate that make the shell of the container home */
export const SHELL_SCOPES: readonly CostScope[] = ['foundation', 'containers', 'readying', 'delivery', 'crane', 'fabrication', 'reinforcement', 'connections', 'steelTests', 'waterproofing', 'corrosion', 'roofing', 'exterior', 'framing'];

export const OTHER_SYSTEMS = {
  lightSteel: { label: 'Light-gauge steel framing', why: 'the source has $6 to $22 a square foot for studs and connectors only, without sheathing, floor and roof' },
  heavySteel: { label: 'Structural steel frame', why: 'no readable price for a home was found; an engineer and a fabricator quote it' },
  panels: { label: 'Insulated panels (SIP)', why: 'the source has $12.50 to $29.50 a square foot and does not say of what: panel, wall or floor' },
} as const;

export interface SystemLine { label: string; containerCents: number | null; framedCents: number }
export interface FramedPart { id: string; name: string; /** of its steel walls, cut away */ share: number; containerCents: number; framedCents: number }
export interface SystemComparison {
  containerCents: number;
  containerLowCents: number;
  containerHighCents: number;
  framedCents: number;
  framedLowCents: number;
  /** the published ranges overlap: which costs less is not known */
  open: boolean;
  lines: SystemLine[];
  /** parts of the container shell without a price, which come on top */
  gaps: string[];
  /** containers that lost half or more of their walls */
  parts: FramedPart[];
  points: { what: string; container: string; framed: string }[];
}

const MOST = 0.5;
export function compareSystems(d: Design, c: PlanCost = planCost(d)): SystemComparison | null {
  const boxes = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  if (!boxes.length || c.grossSf <= 0) return null;
  const all = new Map(scopeLines(c).map((x) => [x.id, x]));
  const sum = (ids: readonly CostScope[]) => ids.reduce((t, id) => t + (all.get(id)?.cents ?? 0), 0);
  const framed = (k: keyof typeof FRAMED_SHELL) => Math.round((FRAMED_SHELL[k].dollars / NAHB_SF) * c.grossSf * 100);
  const mine = new Set(SHELL_SCOPES);
  const range = c.rows.filter((r) => mine.has(scopeOfRow(r.key)));
  const row = (label: string, ids: readonly CostScope[], f: number): SystemLine => ({ label, containerCents: sum(ids) || null, framedCents: f });
  const lines = [
    row('What stands under it', ['foundation'], framed('foundation')),
    row('What carries and closes it: containers brought, set, cut and lined, or framing with sheathing', ['containers', 'readying', 'delivery', 'crane', 'fabrication', 'reinforcement', 'connections', 'steelTests', 'framing'], framed('framing')),
    row('Finish and protection of the outside walls', ['exterior', 'waterproofing', 'corrosion'], framed('exterior')),
    row('Roof covering', ['roofing'], framed('roofing')),
  ];
  const containerCents = lines.reduce((t, l) => t + (l.containerCents ?? 0), 0);
  const framedCents = lines.reduce((t, l) => t + l.framedCents, 0);
  const containerLowCents = range.reduce((t, r) => t + r.lowCents, 0);
  const containerHighCents = range.reduce((t, r) => t + r.highCents, 0);
  const framedLowCents = framedCents - framed('framing') + Math.round(LOW_FRAMING * c.grossSf * 100);

  // one container that kept little of its walls, against a framed piece of the same floor
  const cuts = designSteelCuts(d);
  const cut = new Map(boxes.map((b) => [b.id, [...netCuts(cuts.map((x) => ({ ...x, pieces: x.pieces.filter((p) => p.wall.startsWith(`${b.id}|`)) }))).values()].reduce((t, n) => t + n.areaMm2, 0)]));
  const total = [...cut.values()].reduce((t, x) => t + x, 0);
  const steel = sum(['fabrication', 'reinforcement']);
  const each = sum(['containers', 'readying', 'delivery']) / boxes.length;
  const parts = boxes.flatMap((b): FramedPart[] => {
    const { L, W, H } = interiorSize(b);
    const gone = cut.get(b.id) ?? 0;
    const share = gone / (2 * (L + W) * H);
    const r = containerRect(b);
    const sf = ((r.maxX - r.minX) * (r.maxY - r.minY)) / 92903.04;
    return share < MOST ? [] : [{ id: b.id, name: b.label ?? (b.spec === 'custom' ? 'Container' : CONTAINER_SPECS[b.spec].shortLabel), share, containerCents: Math.round(each + (total ? (steel * gone) / total : 0)), framedCents: Math.round((FRAMED_SHELL.framing.dollars / NAHB_SF) * sf * 100) }];
  }).sort((a, b) => b.share - a.share);
  return {
    containerCents, containerLowCents, containerHighCents, framedCents, framedLowCents, open: containerLowCents <= framedCents && framedLowCents <= containerHighCents, lines,
    gaps: SHELL_SCOPES.filter((id) => { const x = all.get(id)!; return x.state === 'missing' || x.state === 'waiting' || x.gaps.length > 0; }).map((id) => all.get(id)!.label), parts,
    points: [
      { what: 'Floor inside', container: 'the lining and insulation go inside or outside the steel; widths are fixed at about 7 ft 8 in of steel', framed: 'rooms of any width; the walls are as thick as the framing and insulation' },
      { what: 'Insulation', container: 'every rib and frame carries heat; the steel has to stay above the dew point', framed: 'batts between studs; not in these figures' },
      { what: 'Delivery and crane', container: 'in the figure: each box by truck, set by crane', framed: 'material by truck; a crane for trusses only if the builder wants one' },
      { what: 'Engineer', container: 'needed for cuts, posts, beams and ties', framed: 'many places accept the tables of the residential code for usual spans; the building department says' },
      { what: 'Time to build', container: 'not known: no hours are on record for the steel work', framed: 'not known for this home' },
      { what: 'Upkeep', container: 'rust, coating and the seams between boxes', framed: 'siding, termites and damp wood' },
    ],
  };
}
