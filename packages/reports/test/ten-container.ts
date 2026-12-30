/**
 * The ten-container courtyard home measured as the owner's directive of 2026-12-28 asks for (section 25): as it is drawn,
 * improved with its containers and rooms kept, and beside other homes of ten containers with the same rooms. Everything
 * in docs/TEN-CONTAINER-HOME.md comes from here: npm run report:ten. The home is a stored copy of the sample as it was on
 * 2026-12-29: the comparison is with the original, also after the sample itself has been drawn better.
 */
import { FURNITURE_DEFS, formatArea, formatLength, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { sheetToSvg } from '@contain3r/render2d';
import { COURTYARD_NOTICE, FLOOR_WAYS_NOTICE, SPACE_LEVELS, buildPlans, costDifference, findings, finishHome, furnitureFit, improvingSpace, spaceReport, spaceRows } from '../src/index.js';
import { comparingFloors } from '../src/checks/floor-ways.js';
import { homeCounts } from '../src/checks/counts.js';
import { sizingCourtyard } from '../src/checks/courtyard-sizes.js';
import { designFacts } from '../src/checks/facts.js';
import { spaceFigures } from '../src/checks/space-steps.js';
import { peopleOf } from '../src/space/targets.js';
import original from './fixtures/courtyard-ten-original.json' with { type: 'json' };

const NOW = new Date(0);
const run = <T,>(g: Generator<string, T>): T => { for (;;) { const s = g.next(); if (s.done) return s.value; } };
/** three of the best, each another layout, of 30 wizard homes that come out at ten containers with six bedrooms and four bathrooms (looked at 2026-12-29, before the last improvements) */
const OTHERS: readonly { name: string; options: Partial<WizardOptions> }[] = [
  { name: 'H, two floors', options: { layout: 'h', storeys: 2, living: 2 } },
  { name: 'E, two floors', options: { layout: 'e', storeys: 2, living: 1 } },
  { name: 'Square around a courtyard, one floor', options: { layout: 'square', storeys: 1, living: 2 } },
];
const ROOMS: Partial<WizardOptions> = { length: 40, bedrooms: 6, bathrooms: 4, laundry: true, containers: 10, bedroomTypes: ['king', 'king', 'queen', 'queen', 'queen', 'twin'] };

const usd = (cents: number) => (Math.abs(cents) < 50 ? 'no change' : `${cents > 0 ? '+' : '−'}$${Math.round(Math.abs(cents) / 100).toLocaleString('en-US')}`);
const range = (c: { low: number; high: number }) => `${usd(Math.min(c.low, c.high))} to ${usd(Math.max(c.low, c.high))}`;
const cell = (x: string) => x.replace(/\|/g, '/').replace(/\n/g, ' ');
const table = (head: string[], rows: string[][]) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');

function look(d: Design) {
  const f = designFacts(d);
  const r = spaceReport(d);
  const g = spaceFigures(d, r);
  const area = (n: number) => formatArea(n, d.units);
  const beds = r.floor.rooms.filter((q) => q.room.kind === 'bedroom').flatMap((q) => q.room.furniture.filter((e) => /^bed/.test(e.type)).map((e) => {
    const short = furnitureFit(f, q.room).find((x) => x.id === e.id);
    const tight = short && short.state !== 'good' ? short.short.map((x) => `${formatLength(x.mm, d.units)} ${x.where}`).join(', ') : '';
    return { id: e.id, room: q.room.name, mm2: q.room.areaMm2, bed: FURNITURE_DEFS[e.type].label, state: short?.state ?? 'good', tight, closet: q.room.furniture.some((x) => x.type === 'closet') };
  }));
  const items = f.rooms.flatMap((q) => q.furniture);
  const counters = items.filter((e) => /^(counter|island)/.test(e.type)).reduce((n, e) => n + Math.max(FURNITURE_DEFS[e.type].widthMm, FURNITURE_DEFS[e.type].depthMm), 0);
  return { f, g, area, beds, bedMm2: beds.reduce((n, b) => n + b.mm2, 0), least: Math.min(...beds.map((b) => b.mm2)), seats: items.filter((e) => /^(diningChair|barStool)$/.test(e.type)).length, laundry: f.rooms.some((q) => q.kind === 'laundry'), counters, counts: homeCounts(f), problems: findings(d).filter((x) => x.severity === 'critical' || x.severity === 'warning') };
}
type Look = ReturnType<typeof look>;
function plansOf(d: Design): string[] {
  const { sheets } = buildPlans({ project: { name: d.name, revision: 1, appVersion: '1' }, at: NOW, doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms } as unknown as Parameters<typeof buildPlans>[0]);
  return [...sheets].filter(([id]) => /^plan-\d+$/.test(id)).map(([, s]) => sheetToSvg(s));
}

export function tenContainers(say: (what: string) => void): { text: string; pictures: Record<string, string>; designs: Record<string, Design> } {
  say('the home as it is drawn');
  const was = finishHome(structuredClone(original) as unknown as Design, { electrical: true, hvac: true, space: false }).design;
  const kinds = SPACE_LEVELS[3].kinds;
  say('the home improved');
  const plan = run(improvingSpace(was, kinds));
  const now = plan.next;
  const [a, b] = [look(was), look(now)];
  const others = OTHERS.map((o) => {
    say(o.name);
    const d = run(improvingSpace(finishHome(wizardDesign({ ...ROOMS, ...o.options }, NOW), { electrical: true, hvac: true, storage: true }).design, kinds)).next;
    return { ...o, d, look: look(d), cost: costDifference(was, d) };
  });
  for (const x of [a, b, ...others.map((o) => o.look)])
    if (x.counts.containers !== 10 || x.counts.bedrooms !== 6 || x.counts.bathrooms !== 4 || x.problems.length) throw new Error(`not a home to compare: ${JSON.stringify(x.counts)} ${x.problems.map((p) => p.text).join('; ')}`);
  say('ways to join the upper floor');
  const [floorsWas, floors] = [run(comparingFloors(was)), run(comparingFloors(now))];
  say('sizes of the courtyard');
  const yard = run(sizingCourtyard(now));

  const total = costDifference(was, now);
  const score = (x: Look) => x.g.score.value!.toFixed(1);
  const people = peopleOf(now).home;
  const poor = (x: Look) => x.beds.filter((q) => q.state === 'poor').length;
  const all: [string, Look, string, string, string][] = [
    ['As drawn', a, '–', '–', '–'],
    ['Improved', b, usd(total.cents), usd(total.lowCents), usd(total.highCents)],
    ...others.map((o): [string, Look, string, string, string] => [o.name, o.look, usd(o.cost.cents), usd(o.cost.lowCents), usd(o.cost.highCents)]),
  ];
  const line = (label: string, f: (x: Look, i: number) => string) => [label, ...all.map(([, x], i) => f(x, i))];
  const missed = [...new Set([...total.without, ...others.flatMap((o) => o.cost.without)])];
  const drop = a.g.score.parts.flatMap((p) => { const q = b.g.score.parts.find((x) => x.part === p.part); return p.value !== null && q?.value != null && q.value < p.value - 1 ? [`${p.label} from ${Math.round(p.value)} to ${Math.round(q.value)}`] : []; });

  const waysOf = (all: typeof floors) => all.map((w) => {
    const no = w.ways.filter((y) => y.state === 'not-drawn');
    return [table(['Way', 'Estimate', 'Floor gained', 'Walk between the stairs', 'Outdoors', 'Farthest room to a stair'], w.ways.filter((y) => y.state !== 'not-drawn').map((y) => [y.label, y.id === 'apart' ? '–' : y.cents ? `${usd(y.cents.is)} (${range(y.cents)})` : 'not worked out', y.floorMm2 === null ? 'not worked out' : b.area(y.floorMm2), y.walkMm === null ? 'not worked out' : formatLength(y.walkMm, now.units), y.walkMm === null ? 'not worked out' : formatLength(y.outdoorsMm, now.units), y.farthestMm === null ? 'not worked out' : formatLength(y.farthestMm, now.units)])),
      ...(no.length ? [`Not worked out:\n\n${no.map((y) => `- ${y.label}: ${[...(y.id === 'bridge' ? [y.structure] : []), ...y.points].join(' ')}`).join('\n')}`] : [])].join('\n\n');
  }).join('\n\n');
  // what could be drawn on the home as it was and no longer can
  const lost = floorsWas.flatMap((w) => w.ways.filter((y) => y.state === 'drawn' && floors.some((q) => q.levelId === w.levelId && q.ways.some((z) => z.id === y.id && z.state === 'not-drawn'))).map((y) => y.label.charAt(0).toLowerCase() + y.label.slice(1)));

  const text = `# The ten-container courtyard home, before and after

Made by \`npm run report:ten\`; every figure is measured by the program, none is written by hand. It is section 25 of the
[space-planning directive](requirements/SPACE-PLANNING-DIRECTIVE-2026-12-28.md): the same ten containers, six bedrooms and
four bathrooms in every plan. For planning only: no engineering, no statement about a code, and the score says nothing about safety.

## In short

- Improved, the home scores ${score(b)} instead of ${score(a)}. Its six bedrooms have ${b.area(b.bedMm2)} instead of ${a.area(a.bedMm2)}, and ${b.seats} people sit at the table instead of ${a.seats}; ${people} live there, counted by the beds.
- The estimate changes by ${usd(total.cents)} (${range({ low: total.lowCents, high: total.highCents })}). Furniture and closets are not in it.
- ${drop.length ? `It gets worse at: ${drop.join('; ')}. The total score hides that.` : 'No part of the score falls.'}
${lost.length ? `- The parts of the upper floor can no longer be joined by ${lost.join(' or by ')}: rooms that grew now stand where it would begin.\n` : ''}- Not reached: ${[b.laundry ? '' : 'a laundry room of its own', poor(b) ? `room around the bed in ${poor(b)} of six bedrooms` : ''].filter(Boolean).join(', and ') || 'nothing of what was looked at'}.
- Three new plans with the same containers and rooms score ${others.map((o) => score(o.look)).join(', ')}: about as much. They differ in what they are good at, so there is no single best one.

## What was changed

The program numbers the bedrooms by their size, so a room can have another number after each change; the names below are those
of the moment. The table of the six bedrooms further down follows each bed.

${table(['Change', 'Score after it', 'Estimate'], plan.steps.map((s) => [s.label, s.to.toFixed(1), usd(s.cents)]))}

Looked for and not done:

${plan.left.map((l) => `- ${l.replace(/\.\.$/, '.')}`).join('\n')}

## Measured

${table(['What', 'As drawn', 'Improved'], spaceRows(plan.was, plan.now, was.units).filter((r) => r.role !== 'room').map((r) => [r.label, r.was, r.now]))}

## The six bedrooms

A line is one bed.

${table(['Bed', 'As drawn', 'Improved', 'Less room than comfortable, improved', 'Closet'], a.beds.map((x) => {
    const y = b.beds.find((q) => q.id === x.id);
    return [x.bed, `${x.room}, ${a.area(x.mm2)}`, y ? `${y.room}, ${b.area(y.mm2)}` : 'changed', y ? y.tight || 'none' : '', y?.closet ? (x.closet ? 'yes' : 'new') : 'no'];
  }))}

A container is about 7'-6" wide inside its walls. A king bed across that leaves a few inches at each side, whatever is done in
the room; only a bedroom over two joined containers changes that.

## Beside other homes of ten containers

${table(['What', ...all.map(([n]) => n)], [
    line('Score', score),
    ...a.g.score.parts.filter((p) => p.value !== null).map((p) => line(p.label, (x) => `${Math.round(x.g.score.parts.find((q) => q.part === p.part)?.value ?? 0)}`)),
    line('Six bedrooms together', (x) => x.area(x.bedMm2)),
    line('Smallest bedroom', (x) => x.area(x.least)),
    line('Beds with too little room around them', (x) => `${poor(x)} of 6`),
    line('Laundry room of its own', (x) => (x.laundry ? 'yes' : 'no')),
    line('Places at the table', (x) => String(x.seats)),
    line('Counter, without the sink and appliances', (x) => formatLength(x.counters, was.units)),
    line('Halls', (x) => x.area(x.g.hallMm2)),
    line('Floor under closets and shelves', (x) => x.area(x.g.storageMm2)),
    line('Estimate against the home as drawn', (_, i) => all[i]![2]),
    line('The same where prices are low', (_, i) => all[i]![3]),
    line('The same where prices are high', (_, i) => all[i]![4]),
  ])}

${missed.length ? `The estimates leave out, for lack of a rate: ${missed.join(', ')}. The differences can turn out otherwise with them.` : ''}

## The upper floor, in two parts

${FLOOR_WAYS_NOTICE}

**The home as drawn**

${waysOf(floorsWas)}

**The improved home**

${waysOf(floors)}

One more container on top makes eleven: it is outside the comparison with ten.

## The courtyard

${COURTYARD_NOTICE}

${yard ? table(['Courtyard', 'Width', 'Courtyard', 'Ground taken up', 'Estimate', 'Remark'], yard.sizes.map((y) => [y.label, formatLength(y.widthMm, now.units), b.area(y.courtyardMm2), b.area(y.groundMm2), y.id !== 'now' && y.cents ? `${usd(y.cents.is)} (${range(y.cents)})` : '–', y.why ?? '–'])) : 'The wings of this home cannot slide.'}

## Floor plans

${[['before', 'As drawn', was], ['after', 'Improved', now]].map(([id, name, d]) => (d as Design).levels.map((l, i) => `**${name as string}, ${l.name}**\n\n![Floor plan, ${(name as string).toLowerCase()}, ${l.name}](images/ten-container/${id as string}-${i + 1}.svg)`).join('\n\n')).join('\n\n')}

## In 3D

Roofs and ceilings taken off; drawn by \`node tests/support/ten-container-3d.mjs\`. An illustration, not to scale.

**As drawn, whole and the ground floor alone**

![The home as drawn, roofs off](images/ten-container/before-3d-upper.webp)

![The ground floor as drawn](images/ten-container/before-3d-ground.webp)

**Improved, whole and the ground floor alone**

![The improved home, roofs off](images/ten-container/after-3d-upper.webp)

![The improved ground floor](images/ten-container/after-3d-ground.webp)
`;
  const pictures: Record<string, string> = {};
  for (const [id, d] of [['before', was], ['after', now]] as const) plansOf(d).forEach((svg, i) => (pictures[`${id}-${i + 1}.svg`] = svg));
  return { text, pictures, designs: { before: was, after: now, ...Object.fromEntries(others.map((o) => [o.options.layout!, o.d])) } };
}
