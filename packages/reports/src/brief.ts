/**
 * The home in short, for its owner (cost directive, section 69): first what it is, then the money, what is good about it,
 * what matters most among what is open, what it costs to live in, and what comes next. Every figure is one of the
 * dashboard's or of the sheets; nothing is worked out here, and what is not known says so.
 */
import { formatArea, formatLength, type Design } from '@contain3r/model/v4';
import type { designSnapshot } from '@contain3r/engine';
import { containerRect } from '@contain3r/geometry';
import { unpricedWork, type PlanCost } from './costs.js';
import { dashboard, type DashItem } from './checks/dashboard.js';
import { reviewDesks } from './checks/review-workspace.js';
import type { Finding } from './checks/findings.js';
import type { Column, Figure, Section } from './doc.js';

const col = (key: string, label: string, width: number): Column => ({ key, label, kind: 'text', width });
/** the largest shares of halls and of steel taken out that are still worth naming as a strength */
const FEW_HALLS = 0.1;
const MUCH_STEEL = 0.75;
/** advice on the home itself; what is only unknown or for the trades is no improvement */
const BETTER: ReadonlySet<Finding['category']> = new Set<Finding['category']>(['living', 'rooms', 'light', 'furniture', 'access', 'layout']);

export function briefSections(d: Design, snap: ReturnType<typeof designSnapshot>, list: readonly Finding[], cost: PlanCost, picture: Figure | null): { home: Section; rest: Section[] } {
  const board = dashboard(d, list, cost);
  const items = new Map(board.groups.flatMap((g) => g.items.map((x) => [x.id, x] as const)));
  const row = (x: DashItem): string[] => [x.label, x.value, x.note];
  const rows = (...ids: string[]) => ids.flatMap((id) => { const x = items.get(id); return x ? [row(x)] : []; });
  const shown = { columns: [col('w', 'What', 34), col('v', 'Figure', 34), col('n', 'To know', 62)] };
  const area = (mm2: number) => formatArea(mm2, d.units);

  const good: string[] = [];
  const kept = items.get('kept');
  if (kept?.share !== undefined && kept.share >= MUCH_STEEL) good.push(`${kept.value} of the steel walls stay as they came: less cutting, welding and bracing.`);
  const t = snap.total;
  if (t.finishedMm2 && t.circulationMm2 / t.finishedMm2 <= FEW_HALLS) good.push(`Halls take only ${Math.round((100 * t.circulationMm2) / t.finishedMm2)}% of the floor.`);
  for (const y of snap.courtyards) good.push(`${y.name} of ${area(y.areaMm2)} in the middle of the home.`);
  const beds = snap.rooms.filter((r) => r.use === 'bedroom').length;
  const dark = list.some((x) => x.category === 'light' && x.rooms.length > 0);
  if (beds && !dark) good.push('No check found a room that lacks daylight or a window to open.');
  if (!list.some((x) => x.severity === 'critical')) good.push('No check found a fault that keeps it from working as drawn.');

  const better = [...new Map(list.filter((x) => x.severity === 'info' && !x.professional && BETTER.has(x.category)).map((x) => [x.rule, x])).values()].slice(0, 5);
  const desks = reviewDesks(d, list).filter((k) => k.questions.length && k.state !== 'recorded');
  const open = unpricedWork(cost).length;
  const critical = list.filter((x) => x.severity === 'critical').length;
  const next = [
    ...(critical ? [`Correct the ${critical === 1 ? 'fault' : `${critical} faults`} in the Checks tab.`] : []),
    ...(items.get('location')?.tone === 'unknown' ? ['Enter the place. It decides the rules, wind, flood, frost and prices.'] : []),
    ...(items.get('budget')?.tone === 'unknown' ? ['Enter what you can spend, so that the design can be held against it.'] : []),
    ...(open ? [`Ask for quotes: ${open} ${open === 1 ? 'kind of work has' : 'kinds of work have'} no price yet.`] : []),
    ...(desks.length ? [`Take the open questions to those who decide them: ${desks.map((k) => k.label.toLowerCase()).join(', ')}.`] : []),
    'Ask the building department what it wants to see before anything is bought or cut.',
  ];
  return {
    home: {
      heading: 'Your home in short', pageBreak: true,
      paragraphs: [`${d.name}. A preliminary design to talk about: nothing in it is engineered, approved or offered at a price.`],
      table: { ...shown, rows: [...rows('rooms', 'finished', 'containers'), ...snap.levels.filter(() => snap.levels.length > 1).map((l) => [l.name, area(l.finishedMm2), 'finished floor of this storey']), ['Outside size', sizeOf(d), 'the containers, without decks and stairs'], ...rows('conditioned', 'time')] },
      ...(picture ? { figures: [picture] } : {}),
    },
    rest: [
      { heading: 'What it costs', pageBreak: true, paragraphs: ['Prices are published averages, or what you entered; the cost estimate names the source and date of each. They are no offer.'], table: { ...shown, rows: rows('priced', 'projected', 'unpriced', 'budget', 'left') } },
      { heading: 'What is good about it', ...(good.length ? { table: { columns: [col('g', 'By the figures of the design', 130)], rows: good.map((g) => [g]) } } : { paragraphs: ['No strength is shown by the figures measured here.'] }) },
      { heading: 'What matters most among what is open', paragraphs: [`${board.status.word}. ${board.status.text}${board.more ? ` ${board.more} more are in the list at the end.` : ''}`], ...(board.first.length ? { table: { columns: [col('t', 'Open', 80), col('w', 'Why it matters', 50)], rows: board.first.map((x) => [x.text, x.why]) } } : {}) },
      ...(better.length ? [{ heading: 'What would make it better', table: { columns: [col('t', 'Advice', 80), col('w', 'Why', 50)], rows: better.map((x) => [x.text, x.why]) } }] : []),
      { heading: 'What it costs to live in', table: { ...shown, rows: rows('energy', 'bill', 'reserve') } },
      { heading: 'What comes next', table: { columns: [col('n', 'No.', 8), col('s', 'Step', 122)], rows: next.map((s, i) => [String(i + 1), s]) } },
    ],
  };
}
function sizeOf(d: Design): string {
  const rs = Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [containerRect(e)] : []));
  if (!rs.length) return 'not known';
  const [w, h] = [Math.max(...rs.map((r) => r.maxX)) - Math.min(...rs.map((r) => r.minX)), Math.max(...rs.map((r) => r.maxY)) - Math.min(...rs.map((r) => r.minY))];
  return `${formatLength(w, d.units)} × ${formatLength(h, d.units)}`;
}
