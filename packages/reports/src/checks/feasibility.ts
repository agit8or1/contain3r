/**
 * Can it be built the way it is drawn (directive R1 2026-12-27, phase 28)? One look at each step of the work on
 * site: what the drawing says about it, and what only the hauler, the crane company, the engineer or the trades can
 * say. No weight, reach or method is made up, and no step is called safe.
 */
import { plumbingPlan } from '@contain3r/engine';
import { inText, CONTAINER_SPECS, OUTDOOR_DEFS, conditionText, containerDims, containerLabel, formatLength, type ContainerEntity, type Design, type DeviceEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, envelope, sharedFace } from '@contain3r/geometry';
import { conflicts } from './conflicts.js';
import { serviceRemarks } from './surroundings.js';
import { designFacts } from './facts.js';

export const FEASIBILITY_STATES = { problem: 'As drawn, a problem', settle: 'Settle first', clear: 'Nothing against it in the drawing' } as const;
export type FeasibilityState = keyof typeof FEASIBILITY_STATES;
export const FEASIBILITY_STEPS = {
  transport: { label: 'Bringing the containers', who: 'Hauler' },
  access: { label: 'Truck and crane on the site', who: 'Hauler and crane company' },
  crane: { label: 'Lifting the containers into place', who: 'Crane company, with a written lifting plan' },
  order: { label: 'The order they are set in', who: 'Crane company and engineer' },
  yard: { label: 'Work and things in the courtyard', who: 'Contractor' },
  welding: { label: 'Welding and sealing between containers', who: 'Engineer and welder' },
  insulation: { label: 'Insulation and inner walls', who: 'Contractor' },
  openings: { label: 'Doors and windows above the ground floor', who: 'Contractor' },
  equipment: { label: 'Room to install and service equipment', who: 'Licensed trades' },
  panel: { label: 'Reaching the electrical panel', who: 'Electrician' },
  pipes: { label: 'Reaching the pipes later', who: 'Plumber' },
  roof: { label: 'Reaching the roof', who: 'Contractor' },
} as const;
export type FeasibilityStep = keyof typeof FEASIBILITY_STEPS;
export interface FeasibilityRow {
  step: FeasibilityStep;
  state: FeasibilityState;
  text: string;
  ids: string[];
}
export const FEASIBILITY_NOTICE = 'From the drawing only. Lifting, bracing, cutting and working at height are planned by the professionals named, whatever this list says. Whether furniture and equipment pass the doors is under Check deliveries.';

export function feasibility(d: Design): FeasibilityRow[] {
  const es = Object.values(d.entities);
  const boxes = es.filter((e): e is ContainerEntity => e.kind === 'container');
  const out: FeasibilityRow[] = [];
  if (!boxes.length) return out;
  const say = (step: FeasibilityStep, state: FeasibilityState, text: string, ids: readonly string[] = []) => void out.push({ step, state, text, ids: [...new Set(ids)] });
  const len = (mm: number) => formatLength(mm, d.units);
  const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const site = d.conditions ?? {};
  const idx = new Map(d.levels.map((l, i) => [l.id, i]));

  const kinds = new Map<string, number>();
  for (const b of boxes) {
    const k = b.spec === 'custom' ? 'container of its own size' : CONTAINER_SPECS[b.spec].label;
    kinds.set(k, (kinds.get(k) ?? 0) + 1);
  }
  say('transport', 'settle', `${[...kinds].map(([k, c]) => `${c} × ${k}`).join(', ')}. Ask the hauler about the height and length allowed on the way, and whether each comes empty and uncut: one with cut walls may need bracing for the road.`);

  const a = site.access;
  const num = (v: unknown) => (typeof v === 'number' ? v * 304.8 : null);
  const [gate, over] = [num(site.gateFt?.value), num(site.overheadFt?.value)];
  const crane = num(site.craneFt?.value);
  const wide = Math.max(...boxes.map((b) => containerDims(b).widthMm));
  const tall = Math.max(...boxes.map((b) => containerDims(b).heightMm));
  const stuck = [
    gate !== null && gate < wide ? `The narrowest place on the way in is ${len(gate)}, and a container is ${len(wide)} wide without its truck.` : '',
    over !== null && over < tall ? `The lowest wire or branch is at ${len(over)}, and a container is ${len(tall)} high without its truck.` : '',
  ].filter(Boolean);
  const room = [gate !== null && gate >= wide ? `${len(gate)} at the narrowest place for containers ${len(wide)} wide` : '', over !== null && over >= tall ? `${len(over)} under wires and branches for containers ${len(tall)} high` : ''].filter(Boolean);
  if (stuck.length) say('access', 'problem', `${stuck.join(' ')} Another way in, a crane over the top or smaller containers: ask the hauler.`);
  else if (room.length) say('access', 'settle', `${a ? `Entered: ${conditionText('access', a)}. ` : ''}${room.join(', ')}. The truck and trailer need more than that, and room to turn: give the hauler these figures.`);
  else say('access', 'settle', a ? `Entered: ${conditionText('access', a)}. Have the hauler and the crane company look at it: this program does not measure the way in.` : 'Truck and crane access is not entered under Building site.');

  const all = boxes.map(containerRect);
  const hull = { minX: Math.min(...all.map((r) => r.minX)), maxX: Math.max(...all.map((r) => r.maxX)), minY: Math.min(...all.map((r) => r.minY)), maxY: Math.max(...all.map((r) => r.maxY)) };
  const inward = (b: ContainerEntity) => { const r = containerRect(b); const [x, y] = [(r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2]; return Math.min(x - hull.minX, hull.maxX - x, y - hull.minY, hull.maxY - y); };
  const far = [...boxes].sort((p, q) => inward(q) - inward(p) || p.id.localeCompare(q.id))[0]!;
  const slope = site.slopePct?.value;
  say('crane', 'settle', `${n(boxes.length, 'lift')}, up to floor ${Math.max(...boxes.map((b) => (idx.get(b.levelId) ?? 0) + 1))}. The middle of ${containerLabel(far)} is ${len(inward(far))} in from the nearest side of the home, ${crane === null ? 'and the crane stands farther out still' : `so with the crane ${len(crane)} away it is lifted ${len(crane + inward(far))} from the middle of the crane: the reach to ask for`}.${slope ? ` The ground slopes ${slope} %: the crane needs a level pad.` : ''} Weights come from the data plates and from what is built in before the lift.`, [far.id]);

  /* one that has neighbours on both long sides, or on all sides it could be slid in from, is dropped in between them */
  const touching = (b: ContainerEntity) => boxes.filter((q) => q.id !== b.id && q.levelId === b.levelId && sharedFace(containerRect(b), containerRect(q)));
  const between = boxes.filter((b) => {
    const r = containerRect(b);
    const wide = r.maxX - r.minX > r.maxY - r.minY;
    const sides = new Set(touching(b).flatMap((q) => { const s = containerRect(q); return wide ? (s.minY >= r.maxY - 5 ? ['a'] : s.maxY <= r.minY + 5 ? ['b'] : []) : s.minX >= r.maxX - 5 ? ['a'] : s.maxX <= r.minX + 5 ? ['b'] : []; }));
    return sides.size === 2;
  });
  const upper = boxes.filter((b) => (idx.get(b.levelId) ?? 0) > 0);
  say('order', between.length || upper.length ? 'settle' : 'clear', [
    between.length ? `${between.map((b) => containerLabel(b)).slice(0, 4).join(', ')}${between.length > 4 ? ` and ${between.length - 4} more` : ''} ${between.length === 1 ? 'has' : 'have'} a neighbour on both long sides: set the row from one end to the other, not the middle last.` : '',
    upper.length ? `${n(upper.length, 'container')} stand${upper.length === 1 ? 's' : ''} on others: what is below has to be anchored, and reinforced where it was cut, before they are lifted on.` : '',
  ].filter(Boolean).join(' ') || 'No container stands between two others or on another.', [...between, ...upper].map((b) => b.id));

  const yards = d.levels[0] ? envelope(d, d.levels[0].id).courtyards : [];
  const open = d.levels[0] ? es.filter((e) => e.kind === 'outdoor' && e.levelId === d.levels[0]!.id && OUTDOOR_DEFS[e.type].kind !== 'stairs' && containsPt(hull, { x: e.cx, y: e.cy }) && !all.some((r) => containsPt(r, { x: e.cx, y: e.cy }))) : [];
  if (yards.length) say('yard', 'settle', `The courtyard is closed on all sides: a digger, concrete and large plants get in only before the last container is set, or over the roof by crane.${open.length ? ` ${n(open.length, 'thing')} drawn there: ${[...new Set(open.flatMap((e) => (e.kind === 'outdoor' ? [inText(OUTDOOR_DEFS[e.type].label)] : [])))].join(', ')}.` : ''}`, open.map((e) => e.id));

  const pairs = boxes.flatMap((b, i) => boxes.slice(i + 1).filter((q) => q.levelId === b.levelId && sharedFace(containerRect(b), containerRect(q))).map((q) => [b.id, q.id] as const));
  say('welding', pairs.length ? 'settle' : 'clear', pairs.length ? `Containers touch along ${n(pairs.length, 'wall')}. The gap between two walls is reached only from its ends, from above and through the openings cut in them: coat those faces before the containers are set, and seal the top before it rains in.` : 'No two containers touch: every outside wall can be reached.', pairs.flat());

  const inner = es.filter((e) => e.kind === 'wall').length;
  say('insulation', d.insulation ? 'clear' : 'settle', d.insulation ? `${n(inner, 'inner wall')} and a chosen build-up. Foam needs bare, dry, clean steel and fresh air for who sprays it: cutting, welding and rough-in through the steel come first.` : 'No insulation is chosen: it decides when the lining, wiring and inner walls can start.');

  const high = es.filter((e) => e.kind === 'opening' && e.hostId !== null && d.entities[e.hostId]?.kind === 'container' && (idx.get(e.levelId) ?? 0) > 0 && e.type !== 'cutout');
  if (upper.length) say('openings', high.length ? 'settle' : 'clear', high.length ? `${n(high.length, 'door or window', 'doors and windows')} above the ground floor: fitted and flashed from a scaffold or a lift, or on the ground before the container is set, if the engineer allows it cut then.` : 'None is drawn there.', high.map((e) => e.id));

  const f = designFacts(d);
  const tight = serviceRemarks(d, f).filter((x) => x.severity !== 'info');
  say('equipment', tight.length ? 'problem' : 'clear', tight.length ? tight.map((x) => x.text).join(' ') : 'The free floor this program plans for in front of water heaters and air handlers is there. The manual of the product says what it needs.', tight.flatMap((x) => x.ids ?? []));

  const panels = es.filter((e): e is DeviceEntity => e.kind === 'device' && e.type === 'panel');
  const shut = conflicts(d).filter((c) => c.kind === 'Panel and furniture');
  say('panel', shut.length ? 'problem' : panels.length ? 'clear' : 'settle', shut.length ? shut.map((c) => c.text).join(' ') : panels.length ? 'Nothing stands in the space planned in front of it.' : 'No electrical panel is drawn.', shut.length ? shut.flatMap((c) => c.ids) : panels.map((e) => e.id));

  const piped = plumbingPlan(d).fixtures.length > 0;
  if (piped) say('pipes', 'settle', d.foundation?.system === 'slab' ? 'On a slab the drains are cast in: test them before the concrete, and plan cleanouts that can be reached.' : d.foundation ? 'They can be reached from below if there is room to get under the home: plan a hatch and the height for it.' : 'No foundation is chosen: it decides whether anyone can get to the drains later.');

  const deck = es.filter((e) => e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'deck' && (idx.get(e.levelId) ?? 0) > 0);
  say('roof', 'settle', `${deck.length ? 'Part of the roof is a deck and can be walked to.' : 'No way up to the roof is drawn.'} Coating, drains and anything mounted there are looked after for as long as the home stands: plan where a ladder stands and where a person ties on.`, deck.map((e) => e.id));

  const rank = Object.keys(FEASIBILITY_STATES);
  return out.sort((p, q) => rank.indexOf(p.state) - rank.indexOf(q.state));
}
