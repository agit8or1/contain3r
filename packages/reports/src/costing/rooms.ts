/**
 * What each room has in the estimate (cost directive, section 14): first what stands in the room or opens from it, then
 * the finishes and the wiring, shared out by the finished floor. Shell, steel, foundation, machines and papers belong to
 * the whole home and to no room. Rooms and the rest come to the total to the cent.
 */
import { FURNITURE_DEFS, type Design } from '@contain3r/model/v4';
import { designFacts, type Facts, type RoomFacts } from '../checks/facts.js';
import type { PlanCost } from '../costs.js';

const PIECES: Readonly<Record<string, RegExp>> = {
  'plan.toilet': /^toilet/, 'plan.vanity': /^vanity(Small|Double)?$/, 'plan.vanityWall': /^vanityWall$/, 'plan.shower': /^shower/, 'plan.bathtub': /^(bathtub|tubFreestanding)$/, 'plan.tubShower': /^bathtubShower$/,
  'plan.laundrySink': /^sink(Laundry|Utility|Bar)$/, 'plan.kitchenSink': /^sink$/, 'plan.roughKitchen': /^sink$/, 'plan.fridge': /^fridge/, 'plan.range': /^stove/, 'plan.dishwasher': /^dishwasher/, 'plan.washer': /^washer/, 'plan.dryer': /^dryer/, 'plan.heaterTank': /^waterHeater/, 'plan.heaterHeatPump': /^waterHeater/,
};
const DEVICES: Readonly<Record<string, RegExp>> = { 'plan.bathFan': /^exhaustFan/, 'plan.ceilingFan': /^ceilingFan/, 'plan.hood': /^rangeHood/ };
/** shared out by the floor */
const BY_FLOOR = /^(finish\.interior|wall\..*|plan\.fin[A-Z]\w*|plan\.wiring)$/;

export interface RoomCost { key: string; name: string; areaMm2: number; ownCents: number; sharedCents: number; cents: number; /** the lines it has a part of, largest first */ lines: { label: string; cents: number; /** by its share of the floor */ shared: boolean }[] }
export interface RoomCosts { rooms: RoomCost[]; restCents: number; totalCents: number }

/** whole cents by weight; what rounding leaves goes to the heaviest */
function share(cents: number, weights: readonly number[]): number[] {
  const all = weights.reduce((t, w) => t + w, 0);
  const out = weights.map((w) => Math.round((cents * w) / all));
  out[weights.indexOf(Math.max(...weights))]! += cents - out.reduce((t, x) => t + x, 0);
  return out;
}

export function roomCosts(d: Design, c: PlanCost, f: Facts = designFacts(d)): RoomCosts {
  const own = f.rooms.map(() => 0);
  const shared = f.rooms.map(() => 0);
  const lines = f.rooms.map((): RoomCost['lines'] => []);
  let rest = c.added.reduce((t, a) => t + a.cents, 0);
  const weigh = (key: string): ((r: RoomFacts) => number) | null => {
    if (PIECES[key]) return (r) => r.furniture.filter((e) => PIECES[key]!.test(e.type)).length;
    if (DEVICES[key]) return (r) => r.devices.filter((e) => DEVICES[key]!.test(e.type)).length;
    if (key === 'plan.cabinets' || key === 'plan.countertop') return (r) => r.furniture.filter((e) => /^(counter|island)/.test(e.type)).reduce((t, e) => t + FURNITURE_DEFS[e.type].widthMm, 0);
    // one between two rooms is half of each
    if (key.startsWith('opening.')) return (r) => r.openings.filter((o) => o.o.type === key.slice(8)).reduce((t, o) => t + (o.outside ? 1 : 0.5), 0);
    return null;
  };
  for (const row of c.rows) {
    const w = weigh(row.key);
    const at = w ? f.rooms.map(w) : BY_FLOOR.test(row.key) ? f.rooms.map((r) => r.areaMm2) : [];
    if (!at.some((x) => x > 0)) { rest += row.cents; continue; }
    share(row.cents, at).forEach((x, i) => { (w ? own : shared)[i]! += x; if (x) lines[i]!.push({ label: row.label, cents: x, shared: !w }); });
  }
  const rooms = f.rooms.map((r, i) => ({ key: r.room.key, name: r.name, areaMm2: r.areaMm2, ownCents: own[i]!, sharedCents: shared[i]!, cents: own[i]! + shared[i]!, lines: lines[i]!.sort((a, b) => b.cents - a.cents) })).sort((a, b) => b.cents - a.cents);
  return { rooms, restCents: rest, totalCents: rest + rooms.reduce((t, r) => t + r.cents, 0) };
}
