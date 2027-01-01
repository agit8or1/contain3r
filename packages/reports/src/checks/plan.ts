/** Will it work as drawn? (types.ts) */
import { outsideItems } from './missing-parts.js';
import { isStorageRoom } from './storage-room.js';
import { FURNITURE_DEFS, OPENING_DEFS, OUTDOOR_DEFS, containerLabel, deviceDef, isHouseWiring, formatLength, type Design, type DeviceEntity, type Entity, type OpeningEntity } from '@contain3r/model/v4';
import { inTheWay, SpatialIndex, containerRect, containsPt, entityRect, expand, furnitureRect, hostSpan, interiorHeightMm, nearestRun, wallRuns, type Rect } from '@contain3r/geometry';
import { HVAC_PLAN, designWarnings, openingsTwice, devicePlaces, hvacPlan, equipment, openCircuits, plumbingPlan } from '@contain3r/engine';
import { blockedRooms } from './blocked.js';
import { coveredWindows, dividedOpenings, overNothing, wallsAtStairs } from './in-the-way.js';
import { bedsWithoutWindow, furnitureClashes, homeProblems, indoorParts, indoorPartsFine, unreachable } from '@contain3r/render3d';
import { glassMm2, STAND_MM, designFacts, mostlyHall, noStanding, type Facts, type RoomFacts } from './facts.js';
import { stairSwings } from './ways.js';
import { floorAboveGround } from './ramps.js';

import { sortItems, type CheckItem, type CheckStatus } from './types.js';

/** a step down from a door that needs nothing outside, and the depth to stand on outside one: planning values, for the local code to confirm */
const STEP_MM = 203;
const LANDING_MM = 914;

/** appliances that want an outlet or a wired connection of their own */
const NEEDS_POWER: Readonly<Record<string, string>> = { stove: 'range', fridge: 'refrigerator', dishwasher: 'dishwasher', washer: 'washer', dryer: 'dryer', waterHeater: 'water heater', sauna: 'sauna', hvac: 'HVAC unit' };
/** and those an ordinary outlet does not serve */
const OWN_OUTLET: Readonly<Record<string, DeviceEntity['type']>> = { stove: 'outletRange', dryer: 'outletDryer' };
/** warnings of warnings.ts this check repeats; the structural ones are in the structural check */
const LAYOUT: Readonly<Record<string, CheckStatus>> = { overlap: 'fix', 'join-broken': 'fix', 'opening-in-removal': 'fix', 'removal-overlap': 'fix', 'opening-blocked': 'fix', 'cutout-outdoors': 'fix', 'product-fit': 'fix', 'product-orphaned': 'look' };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** “a, b and c”, the first few by name */
export function list(xs: readonly string[], max = 6): string {
  const u = [...new Set(xs)];
  const head = u.slice(0, max);
  const rest = u.length - head.length;
  const all = rest > 0 ? [...head, `${rest} more`] : head;
  return all.length < 2 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
}

/** `still`: without walking through the home, which takes most of the time; nothing is said then that the whole check would not say. */
export function planCheck(d: Design, facts: Facts = designFacts(d), still = false): CheckItem[] {
  const out: CheckItem[] = [];
  const es = Object.values(d.entities);
  const boxes = es.filter((e) => e.kind === 'container');
  if (!boxes.length) return [{ status: 'unknown', area: 'Design', text: 'There are no containers yet: nothing to check.' }];
  const area = (name: string, clear: string, f: (say: (status: CheckStatus, rule: string, text: string, ids?: string[], levelId?: string, rooms?: string[]) => void) => void) => {
    const n = out.length;
    f((status, rule, text, ids, levelId, rooms) => out.push({ status, area: name, rule, text, ...(ids?.length ? { ids } : {}), ...(levelId ? { levelId } : {}), ...(rooms?.length ? { rooms } : {}) }));
    if (out.length === n) out.push({ status: 'clear', area: name, text: clear });
  };
  const roomOfItem = (e: Entity) => facts.rooms.find((r) => r.furniture.some((x) => x.id === e.id))?.name;
  const label = (id: string): string => {
    const e = d.entities[id];
    if (!e) return 'item';
    const where = roomOfItem(e);
    const s =
      e.kind === 'container' ? containerLabel(e) : e.kind === 'furniture' ? FURNITURE_DEFS[e.type].label.toLowerCase() : e.kind === 'opening' ? openingName(e) : e.kind === 'wall' ? 'interior wall' : e.kind === 'outdoor' ? OUTDOOR_DEFS[e.type].label.toLowerCase() : e.kind === 'device' ? deviceDef(e.type).label.toLowerCase() : 'removed wall';
    return `${s}${where ? ` in ${where}` : d.levels.length > 1 ? ` on ${facts.levelName(e.levelId)}` : ''}`;
  };
  const openingName = (o: OpeningEntity) => (o.type === 'cutout' ? 'cut-out' : OPENING_DEFS[o.type].label.toLowerCase());

  area('Containers and walls', 'No containers overlap, combined containers share a wall, and no door or window faces another container.', (say) => {
    const index = new SpatialIndex();
    index.rebuild(d);
    for (const w of designWarnings(d, index)) if (LAYOUT[w.code] && (w.code !== 'product-fit' || w.severity !== 'info')) say(LAYOUT[w.code]!, `layout.${w.code}`, w.message, w.ids.filter((id) => d.entities[id]), w.levelId);
    const free = es.filter((e) => e.kind === 'wall' && !boxes.some((c) => c.levelId === e.levelId && containsPt(expand(containerRect(c), 150), { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 })) && !facts.decks.some((k) => k.levelId === e.levelId && containsPt(k.rect, { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 })));
    if (free.length) say('look', 'walls.outside', `${plural(free.length, 'interior wall stands', 'interior walls stand')} outside every container, on no floor.`, free.map((e) => e.id));
  });

  area('Doors and windows', 'Every door and window is in a wall, inside its wall, and clear of the others.', (say) => {
    const loose = es.filter((e) => e.kind === 'opening' && (e.hostId === null || !d.entities[e.hostId]));
    if (loose.length) say('fix', 'openings.loose', `${plural(loose.length, 'door or window is', 'doors or windows are')} not in any wall. Drag each onto a wall.`, loose.map((e) => e.id));
    for (const { window, wall } of coveredWindows(d)) say('fix', 'openings.covered', `An interior wall stands against the ${label(window.id)}: no light comes in and it cannot be opened.`, [window.id, wall.id], window.levelId);
    for (const { opening, wall } of dividedOpenings(d)) say('fix', 'openings.divided', `An interior wall ends in the middle of the ${label(opening.id)}: each room would have a part of it.`, [opening.id, wall.id], opening.levelId);
    for (const [p, q] of openingsTwice(d)) say('look', 'openings.twice', `The ${label(p.id)} and the ${label(q.id)} are in the same place of a wall that two containers share. One opening there goes through both walls; the second is counted as another opening in the steel.`, [p.id, q.id], p.levelId);
    const byWall = new Map<string, { o: OpeningEntity; from: number; to: number }[]>();
    for (const o of es) {
      if (o.kind !== 'opening' || o.hostId === null) continue;
      const h = d.entities[o.hostId];
      if (h?.kind !== 'container' && h?.kind !== 'wall') continue;
      const [from, to] = [o.offsetMm - o.widthMm / 2, o.offsetMm + o.widthMm / 2];
      const [lo, hi] = hostSpan(h, o.side);
      if (from < lo - 2 || to > hi + 2) say(h.kind === 'container' ? 'fix' : 'look', 'openings.wall-end', `The ${label(o.id)} runs ${h.kind === 'container' ? `into a corner post of ${containerLabel(h)}` : 'past the end of its wall'}. Move it or make it narrower.`, [o.id], o.levelId);
      const H = h.kind === 'container' ? interiorHeightMm(h) : Math.min(...facts.rooms.filter((r) => r.room.levelId === o.levelId).map((r) => r.ceilingMm));
      if (Number.isFinite(H) && o.sillMm + o.heightMm > H + 60) say('look', 'openings.too-high', `The ${label(o.id)} reaches ${formatLength(o.sillMm + o.heightMm, d.units)} above the floor, higher than the ceiling at ${formatLength(H, d.units)}.`, [o.id], o.levelId);
      const k = h.kind === 'container' ? `${h.id}|${o.side}` : h.id;
      byWall.set(k, [...(byWall.get(k) ?? []), { o, from, to }]);
    }
    for (const g of byWall.values()) {
      g.sort((a, b) => a.from - b.from);
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length && g[j]!.from < g[i]!.to - 2; j++) {
        const [p, q] = [g[i]!.o, g[j]!.o];
        if (p.sillMm + p.heightMm > q.sillMm + 2 && q.sillMm + q.heightMm > p.sillMm + 2) say('fix', 'openings.overlap', `The ${label(p.id)} and the ${label(q.id)} overlap in one wall.`, [p.id, q.id], p.levelId);
      }
    }
  });

  area('Getting around', 'With the doors open, every room and item can be reached on foot from the front door' + (d.outdoorRoutes ? '.' : ', and the rooms of each home from one another without going outdoors.'), (say) => {
    for (const { stair, wall, levelId, at } of wallsAtStairs(d)) say('fix', 'access.stair-wall', `A wall on ${facts.levelName(levelId)} stands ${at}${at === 'over the steps' ? '' : at === 'along the inside of the steps' ? ': it would cut through the flight' : `: less than ${formatLength(600, d.units)} is left to step onto`}.`, [wall.id, stair.id], levelId);
    for (const e of overNothing(d)) say('fix', 'access.no-floor', `The ${label(e.id)} stands in the air: no floor is under it.`, [e.id], e.levelId);
    const ground = d.levels[0]!.id;
    const ways = facts.openings.filter((o) => o.outside && o.passage);
    if (!ways.some((o) => o.o.levelId === ground)) say('fix', 'access.no-exit', 'There is no door to the outside on the ground floor.');
    const cut = still ? [] : unreachable(d);
    const lost = cut.filter((id) => d.entities[id]!.kind === 'container');
    for (const id of lost) say('fix', 'access.container', `Nobody can walk into ${label(id)}: add a door, a cut-out or stairs, or clear the way.`, [id], d.entities[id]!.levelId);
    const shut = cut.filter((id) => d.entities[id]!.kind === 'furniture' && !lost.some((c) => containsPt(containerRect(d.entities[c] as never), d.entities[id] as never)));
    if (shut.length) say('fix', 'access.item', `Out of reach on foot: ${list(shut.map(label))}. Make room beside it, or add a door.`, shut);
    for (const r of still ? [] : facts.rooms) {
      if (r.room.areaMm2 < 1.5e6) continue;
      const linked = r.openings.some((o) => o.passage);
      const joined = facts.rooms.filter((x) => x.room.spaceKey === r.room.spaceKey).length === 1 || r.room.containerIds.length > 1;
      if (!linked && !lost.some((id) => r.room.containerIds.includes(id)) && !joined && !es.some((e) => e.kind === 'outdoor' && e.type === 'stairsInterior' && containsPt(r.room.bounds, { x: e.cx, y: e.cy }))) say('fix', 'access.no-door', `${r.name} has no door.`, r.room.wallIds, r.room.levelId, [r.room.key]);
    }
    for (const b of still ? [] : blockedRooms(facts)) {
      if (b.room.room.containerIds.every((id) => lost.includes(id))) continue;
      const names = [...new Set(b.items.map((e) => FURNITURE_DEFS[e.type].label.toLowerCase()))];
      const what = names.length ? `the ${list(names)} ${b.items.length > 1 ? 'stand' : 'stands'} in the way` : 'there is too little room to get through';
      const ids = b.items.map((e) => e.id);
      if (b.kind === 'in') say('fix', 'access.room', `There is no clear way into ${b.room.name}: ${what}.`, ids, b.room.room.levelId, [b.room.room.key]);
      else say('look', 'access.split', `${b.room.name} is cut in two, and one goes outdoors from one part to the other: ${what}.`, ids, b.room.room.levelId, [b.room.room.key]);
    }
    const swung = still ? [] : stairSwings(facts);
    for (const id of new Set(swung.map((q) => q.door))) {
      const at = swung.filter((q) => q.door === id);
      say('look', 'access.stair-door', `The ${label(id)} swings over the floor at the ${list(at.map((q) => q.end))} of the stairs.`, [id, ...at.map((q) => q.stair)], at[0]!.levelId);
    }
    // the courtyard is no hallway: which rooms hang together indoors
    const { main, apart } = still || d.outdoorRoutes ? { main: [], apart: [] } : outdoorsOnly(facts);
    for (const p of apart) {
      const names = list(p.map((r) => r.name));
      const one = p.length === 1;
      say('look', 'access.outdoors', `${names} ${one ? 'is' : 'are'} reached from ${main.length > 1 ? 'the rest of the home' : main[0]!.name} only by going outdoors.`, undefined, p[0]!.room.levelId, p.map((r) => r.room.key));
    }
    for (const o of ways) {
      if (o.o.levelId === ground || !o.beyond) continue;
      const onto = facts.decks.some((k) => k.levelId === o.o.levelId && containsPt(k.rect, o.beyond!)) || facts.decks.some((k) => d.levels.findIndex((l) => l.id === k.levelId) === d.levels.findIndex((l) => l.id === o.o.levelId) - 1 && containsPt(k.rect, o.beyond!));
      if (!onto) say('fix', 'access.drop', `The ${label(o.o.id)} opens onto a drop: nothing is drawn outside it. Add a deck, balcony or stairs, or make it a window.`, [o.o.id], o.o.levelId);
    }
    // on the ground floor it depends on how high the floor is, once both elevations are entered
    const rise = floorAboveGround(d);
    if (rise !== null && rise > STEP_MM)
      for (const o of ways) {
        if (o.o.levelId !== ground || !o.beyond) continue;
        const out = es.flatMap((e) => (e.kind === 'outdoor' && e.levelId === ground && (['deck', 'stairs'].includes(OUTDOOR_DEFS[e.type].kind) || e.type === 'ramp') ? [entityRect(d, e)!] : []));
        const [dx, dy] = [Math.sign(Math.round(o.beyond.x - o.at.x)), Math.sign(Math.round(o.beyond.y - o.at.y))];
        // how far one can step out of the door before the edge of what is drawn there
        let deep = 0;
        while (deep < LANDING_MM && out.some((r) => containsPt(expand(r, 1), { x: o.beyond!.x + dx * (deep - 450), y: o.beyond!.y + dy * (deep - 450) }))) deep += 50;
        if (deep >= LANDING_MM) continue;
        const high = formatLength(rise, d.units);
        say('look', 'access.step', deep ? `Outside the ${label(o.o.id)} is only ${formatLength(deep, d.units)} to stand on, ${high} above the ground. About ${formatLength(LANDING_MM, d.units)} lets a person open the door and turn.` : `The ${label(o.o.id)} is ${high} above the ground, and nothing is drawn outside it. Add a deck, steps or a ramp.`, [o.o.id], ground);
      }
  });

  area('Furniture and fixtures', 'Nothing stands through a wall, stair, door or other item, or in front of a window or doorway.', (say) => {
    const pairs = new Map<string, [string, string, string]>();
    for (const c of furnitureClashes(d)) {
      const m = /^(.+) × (.+) \((\w+)\)$/.exec(c)!;
      pairs.set([m[1]!, m[2]!].sort().join('|'), [m[1]!, m[2]!, m[3]!]);
    }
    for (const [a, b, part] of pairs.values()) say('fix', 'items.through', part === 'lining' ? `The ${label(a)} stands in the finished wall of ${label(b)}.` : `The ${label(a)} stands through the ${label(b)}.`, [a, b], d.entities[a]!.levelId);
    for (const e of outsideItems(facts)) say('fix', 'items.outside', `The ${label(e.id)} stands outside the home.`, [e.id], e.levelId);
    for (const r of facts.rooms) for (const e of noStanding(facts, r)) say('look', 'items.no-room', `Nowhere to stand at the ${label(e.id)}: it needs ${formatLength(STAND_MM, d.units)} of free floor ${/^bed/.test(e.type) ? 'beside it or at its foot' : 'in front'}.`, [e.id], e.levelId);
    const by = new Map<string, string[]>();
    for (const p of inTheWay(d)) by.set(p.openingId, [...(by.get(p.openingId) ?? []), p.furnitureId]);
    for (const [o, fs] of by) say('look', 'items.before-opening', `In front of the ${label(o)}: ${list(fs.map(label))}.`, [o, ...fs], d.entities[o]!.levelId);
  });

  area('Rooms', 'The rooms have what they need to be lived in.', (say) => {
    for (const p of homeProblems(d)) {
      const r = facts.rooms.find((x) => x.room.levelId === p.room?.levelId && x.room.key === p.room?.key);
      // a landing is for getting past: how much of it there is says findings.ts, as information
      if (p.text === 'large and nearly empty' && r && mostlyHall(r)) continue;
      say('look', `rooms.${p.rule ?? p.text.replace(/\d+ /g, '').replace(/\W+/g, '-').toLowerCase()}`, `${r ? `${r.name}: ` : ''}${p.text}.`, undefined, p.room?.levelId, p.room ? [p.room.key] : undefined);
    }
    // a bedroom closes with a door; a cut-out or a removed wall to another room leaves it open
    for (const r of facts.rooms) {
      if (r.kind !== 'bedroom' || facts.rooms.length < 2) continue;
      const open = r.openings.filter((o) => o.o.type === 'cutout' && !o.outside && o.a !== o.b);
      if (open.length) say('look', 'rooms.bedroom-open', `${r.name} cannot be closed: a cut-out without a door leads into it.`, open.map((o) => o.o.id), r.room.levelId, [r.room.key]);
    }
    const dark = bedsWithoutWindow(d).map((id) => d.entities[id]!);
    for (const r of new Set(dark.map((e) => facts.rooms.find((x) => x.furniture.some((f) => f.id === e.id))))) {
      if (!r) continue;
      const out = r.openings.filter((o) => o.outside);
      if (!out.length) say('fix', 'rooms.no-window', `${r.name} has no window and no door to the outside: no daylight, and no way out in a fire.`, undefined, r.room.levelId, [r.room.key]);
      else if (!out.some((o) => glassMm2(o.o) > 0)) say('look', 'rooms.no-daylight', `${r.name} has a door to the outside and no glass: no daylight while the door is shut.`, out.map((o) => o.o.id), r.room.levelId, [r.room.key]);
    }
  });

  const devices = es.filter((e): e is DeviceEntity => e.kind === 'device');
  const electrical = devices.filter((e) => isHouseWiring(e.type));
  area('Electrical', 'Every room has outlets and a light, appliances have an outlet or connection near them, every device is on a circuit, bedrooms and floors have alarms, and there is a panel.', (say) => {
    if (!electrical.length) return say('unknown', 'electrical.none', 'No outlets, switches or lights are placed: choose “Lay out electrical”, or place them from the library.');
    if (!electrical.some((e) => e.type === 'panel')) say('fix', 'electrical.no-panel', 'There is no electrical panel.');
    const used = facts.rooms.filter((r) => r.room.areaMm2 > 3e6 && !['storage', 'circulation', 'mudroom'].includes(r.room.tag.use));
    const no = (what: (e: DeviceEntity) => boolean, rs = used) => rs.filter((r) => !r.devices.some(what));
    const names = (rs: readonly RoomFacts[]) => list(rs.map((r) => r.name));
    const keys = (rs: readonly RoomFacts[]) => rs.map((r) => r.room.key);
    const dead = no((e) => deviceDef(e.type).group === 'outlet' && e.type !== 'network');
    const dark = no((e) => deviceDef(e.type).group === 'light');
    if (dead.length) say('look', 'electrical.no-outlet', `No outlet in ${names(dead)}.`, undefined, undefined, keys(dead));
    if (dark.length) say('look', 'electrical.no-light', `No light in ${names(dark)}.`, undefined, undefined, keys(dark));
    const unswitched = no((e) => deviceDef(e.type).group === 'switch', used.filter((r) => r.devices.some((e) => deviceDef(e.type).group === 'light')));
    if (unswitched.length) say('look', 'electrical.no-switch', `Lights but no switch in ${names(unswitched)}.`, undefined, undefined, keys(unswitched));
    const quiet = no((e) => e.type === 'smokeAlarm', facts.rooms.filter((r) => r.sleeps));
    if (quiet.length) say('look', 'electrical.no-smoke-alarm', `No smoke alarm in ${names(quiet)}.`, undefined, undefined, keys(quiet));
    for (const r of facts.rooms)
      for (const f of r.furniture) {
        const what = NEEDS_POWER[f.type];
        if (!what) continue;
        const reach: Rect = expand(furnitureRect(f), 1200);
        const near = r.devices.filter((e) => (deviceDef(e.type).group === 'outlet' || e.type === 'connection240') && e.type !== 'network' && containsPt(reach, { x: e.cx, y: e.cy }));
        const own = OWN_OUTLET[f.type];
        // its supply depends on the energy chosen: said below, once
        if (f.type === 'waterHeater') continue;
        if (!near.length) say('look', 'electrical.appliance', `No outlet or connection within reach of the ${what} in ${r.name}.`, [f.id], f.levelId);
        else if (own && d.energy?.[f.type === 'dryer' ? 'dryer' : 'range'] !== 'gas' && !near.some((e) => e.type === own || e.type === 'connection240')) say('look', 'electrical.appliance', `The ${what} in ${r.name} has only an ordinary outlet near it: an electric one needs its own 240 V circuit.`, [f.id], f.levelId);
      }
    for (const { device: e, why } of openCircuits(d))
      if (why === 'product') continue;
      else say('look', 'electrical.no-circuit', `The ${label(e.id)} is on no circuit of the panel schedule.`, [e.id], e.levelId);
    for (const q of equipment(d)) {
      const type = d.entities[q.id]!;
      const heater = (type.kind === 'furniture' && type.type === 'waterHeater') || (type.kind === 'device' && type.type === 'tanklessHeater');
      if (heater && q.energy === 'undecided') say('unknown', 'electrical.no-circuit', `The ${label(q.id)} ${q.supply ? 'has a 240 V circuit drawn as for an electric one, but' : 'has no circuit:'} whether it is electric or gas is not chosen. The supply it needs depends on that and on the product; an electric one can need a larger panel and service.`, [q.id], q.levelId);
      else if (heater && q.energy === 'electric' && type.kind === 'device') say('unknown', 'electrical.no-circuit', `The ${label(q.id)} is electric and has no circuit yet: breaker and wire follow from the data plate of the product, and it can need a larger panel and service.`, [q.id], q.levelId);
      else if (heater && q.energy === 'electric' && !q.supply) say('look', 'electrical.appliance', `No outlet or connection within reach of the water heater in ${q.place}.`, [q.id], q.levelId);
      if (q.mismatch && q.energy === 'gas') say('look', 'electrical.energy', `The ${label(q.id)} burns gas, and a 240 V circuit is drawn for it.`, [q.id], q.levelId);
    }
    const runs = new Map(d.levels.map((l) => [l.id, wallRuns(d, l.id)]));
    const adrift = devices.filter((e) => deviceDef(e.type).mount === 'wall' && e.type !== 'heatPump' && !['outletFloor', 'lightOutdoor', 'outletOutdoor'].includes(e.type) && !nearestRun(runs.get(e.levelId) ?? [], { x: e.cx, y: e.cy }, 260) && !boxes.some((c) => nearEdge(containerRect(c), e.cx, e.cy)));
    if (adrift.length) say('fix', 'electrical.adrift', `${plural(adrift.length, 'wall-mounted device hangs', 'wall-mounted devices hang')} on no wall: ${list(adrift.map((e) => label(e.id)))}. Lay out electrical again, or move them.`, adrift.map((e) => e.id));
    // one by one: each is moved by itself
    const loose = new Set(adrift.map((e) => e.id));
    for (const { device: e, fault, by } of devicePlaces(d)) {
      if (loose.has(e.id)) continue;
      const what = `The ${label(e.id)}`;
      const it = by ? label(by) : '';
      if (fault === 'opening' || fault === 'pocket') say('fix', 'electrical.in-opening', fault === 'pocket' ? `${what} is in the wall the ${it} slides into: no box can be put there.` : `${what} is where the ${it} is: there is no wall to hold it.`, [e.id], e.levelId);
      else if (fault === 'hidden') say('look', 'electrical.hidden', `${what} is behind the ${it}: it cannot be reached.`, [e.id], e.levelId);
      else say('look', 'electrical.off-surface', `${what} is not wholly on ${deviceDef(e.type).mount === 'ceiling' ? 'a ceiling' : 'its wall'}.`, [e.id], e.levelId);
    }
  });

  area('Water and drains', 'Fixtures that need hot water have a water heater.', (say) => {
    const w = plumbingPlan(d);
    if (!w.fixtures.length) return say('look', 'plumbing.none', 'There are no fixtures that need water: no kitchen or bathroom.');
    if (w.noHeater && w.fixtures.some((f) => f.hot)) say('fix', 'plumbing.no-heater', `${plural(w.fixtures.filter((f) => f.hot).length, 'fixture needs', 'fixtures need')} hot water, and there is no water heater. Add one from Furniture, or note where hot water comes from.`);
    const open = Math.max(0, ...(['cold', 'hot', 'drain'] as const).map((k) => w.runs.filter((r) => r.system === k).reduce((s, r) => s + (r.outdoorsMm ?? 0), 0)));
    if (open > 300) say('professional', 'plumbing.outdoors', `Pipes cross ${formatLength(open, d.units)} of open ground, for there is no way around it within the home: depth, protection from frost and where they pass the steel are not designed.`);
    say('professional', 'plumbing.design', 'Drain slopes, pipe sizes and the connections to water and sewer or septic are not checked: a licensed plumber designs them.');
  });

  area('Heating, cooling and air', 'Every bedroom, living room, kitchen and study has a unit or grille, and every bathroom has a fan. Bathrooms, laundries and stores without one are named in the build plans.', (say) => {
    const h = hvacPlan(d);
    if (!h.units.some((u) => ['miniSplit', 'supplyGrille', 'hvac'].includes(u.type))) say('fix', 'hvac.none', 'Nothing heats or cools this home: choose “Lay out heating and cooling”, or place units from the library.');
    else {
      if (h.unserved.length) say('look', 'hvac.unserved', `No heating or cooling unit in ${list(h.unserved.map((r) => facts.rooms.find((x) => x.room.key === r.key && x.room.levelId === r.levelId)?.name ?? 'a room'))}.`, undefined, undefined, h.unserved.map((r) => r.key));
      if (!h.units.some((u) => u.type === 'heatPump')) say('fix', 'hvac.no-outdoor', 'There is no outdoor unit for the indoor units.');
    }
    const fanless = facts.rooms.filter((r) => r.kind === 'bathroom' && !r.devices.some((e) => e.type === 'exhaustFan'));
    const airless = fanless.filter((r) => !r.openings.some((o) => o.outside));
    if (airless.length) say('fix', 'hvac.airless', `No window and no exhaust fan in ${list(airless.map((r) => r.name))}: moisture stays inside a steel box.`, undefined, undefined, airless.map((r) => r.room.key));
    if (fanless.length > airless.length) say('look', 'hvac.no-fan', `No exhaust fan in ${list(fanless.filter((r) => !airless.includes(r)).map((r) => r.name))}.`, undefined, undefined, fanless.filter((r) => !airless.includes(r)).map((r) => r.room.key));
    const hoodless = h.unvented.filter((v) => v.what === 'range');
    if (hoodless.length) say('look', 'hvac.no-hood', `${plural(hoodless.length, 'stove has', 'stoves have')} no range hood to the outside.`, undefined, undefined, hoodless.map((v) => v.roomKey));
    for (const e of h.ends) if (e.fromExhaustMm !== undefined && e.fromExhaustMm < HVAC_PLAN.intakeFromExhaust) say('look', 'hvac.intake', `${e.mark} would take in outside air ${formatLength(e.fromExhaustMm, d.units)} from where air is blown out; ${formatLength(HVAC_PLAN.intakeFromExhaust, d.units)} is planned with. Let the fan or hood blow out through another wall.`, h.units.filter((u) => u.mark === e.mark).map((u) => u.id), e.levelId);
    say('professional', 'hvac.design', 'Unit sizes are not checked: a contractor sizes them from a load calculation (ACCA Manual J) with the insulation chosen.');
  });
  return sortItems(out);
}

function nearEdge(r: Rect, x: number, y: number): boolean {
  if (!containsPt(expand(r, 200), { x, y })) return false;
  return Math.min(Math.abs(x - r.minX), Math.abs(x - r.maxX), Math.abs(y - r.minY), Math.abs(y - r.maxY)) < 260;
}

/** a group of rooms with its own bed, kitchen and toilet */
const ownHome = (g: readonly RoomFacts[]) => g.some((r) => r.sleeps) && g.some((r) => r.furniture.some((e) => e.type === 'stove')) && g.some((r) => r.furniture.some((e) => e.type === 'toilet'));

/** The main group of rooms, and those one reaches from it only by going outdoors. A guest house or the other half of a duplex is a home of its own and is not among them, nor is a storage container set apart on purpose. */
export function outdoorsOnly(f: Facts): { main: RoomFacts[]; apart: RoomFacts[][] } {
  const [main = [], ...rest] = roomsIndoors(f);
  return { main, apart: rest.filter((g) => !(ownHome(g) && ownHome(main)) && !g.every(isStorageRoom)) };
}

/** The rooms in groups that are connected indoors, the group with the kitchen first (else the largest). Rooms nobody can stand in are left out. */
export function roomsIndoors(f: Facts): RoomFacts[][] {
  const has = (r: RoomFacts, s: { levelId: string; x: number; y: number }) => s.levelId === r.room.levelId && r.room.rects.some((q) => containsPt(q, s));
  // a spot is nearly always in the room of the one before it, so the spots are gone through once, not once for every room
  const grouped = (home: ReturnType<typeof indoorParts>) =>
    home.map((p) => {
      const found = new Set<RoomFacts>();
      let last: RoomFacts | undefined;
      for (const s of p.spots) {
        if (last && has(last, s)) continue;
        for (const r of f.rooms) if (has(r, s)) found.add((last = r));
        if (found.size === f.rooms.length) break;
      }
      return f.rooms.filter((r) => found.has(r));
    });
  let groups = grouped(indoorParts(f.d));
  // before a room is called missing or apart: the usual steps miss a tight way, and a tight way is a way
  const joined = (gs: readonly (readonly RoomFacts[])[]) => {
    const all: RoomFacts[][] = [];
    for (const g of gs) {
      const hits = all.filter((o) => o.some((r) => g.includes(r)));
      const one = [...new Set([...hits.flat(), ...g])];
      for (const h of hits) all.splice(all.indexOf(h), 1);
      if (one.length) all.push(one);
    }
    return all.length;
  };
  if (joined(groups) > 1 || f.rooms.some((r) => r.room.areaMm2 >= 1.5e6 && !groups.some((g) => g.includes(r)))) groups = grouped(indoorPartsFine(f.d));
  // a room cut in two by its furniture is in the first of its groups; groups that share a room are one
  const out: RoomFacts[][] = [];
  for (const g of groups) {
    if (!g.length) continue;
    const at = out.find((o) => o.some((r) => g.includes(r)));
    if (at) at.push(...g.filter((r) => !at.includes(r)));
    else out.push([...g]);
  }
  const area = (g: readonly RoomFacts[]) => g.reduce((s, r) => s + r.areaMm2, 0);
  const cook = (g: readonly RoomFacts[]) => Number(g.some((r) => r.kind === 'kitchen'));
  return out.sort((a, b) => cook(b) - cook(a) || area(b) - area(a));
}
