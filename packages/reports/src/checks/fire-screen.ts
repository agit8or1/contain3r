/**
 * Fire and life safety, subject by subject (cost directive, section 55): what is drawn or entered for each, and what is not
 * known. It looks at places and says where to look first. It is no code check: limits are in the code check, with their
 * sources, and the word of the building department and of the designer stands above both.
 */
import { clearOf, isFixedUnit, formatLength, inText, ENERGY_USES, FURNITURE_DEFS, OPENING_DEFS, OUTDOOR_DEFS, energyUse, levelHeightsMm, stairRisers, type Design } from '@contain3r/model/v4';
import { designSnapshot, insulationWarnings, insulationSurvey, propertyCheck } from '@contain3r/engine';
import { containsPt } from '@contain3r/geometry';
import { ROUTE_ENDS } from '@contain3r/render3d';
import { designFacts, isSideHinged, type Facts } from './facts.js';
import { routesOf } from './check.js';

/** look: something drawn to look at first; open: not entered; seen: nothing stands out in the drawing, which is no pass */
export type FireState = 'look' | 'open' | 'seen' | 'none';
export const FIRE_WORDS: Readonly<Record<FireState, string>> = { look: 'Look at this first', open: 'Information missing', seen: 'Nothing stands out', none: 'Not in the design' };
export interface FireItem { id: string; subject: string; state: FireState; found: string[]; missing: string[]; ids: string[] }
/** glass this near a tub, a shower or a door is named: a distance to look at, not a limit */
export const GLASS_NEAR_MM = 1500;
export const GLASS_DOOR_MM = 600;

export function fireScreen(d: Design, f: Facts = designFacts(d)): FireItem[] {
  const all = Object.values(d.entities);
  const out: FireItem[] = [];
  const put = (id: string, subject: string, state: FireState, found: string[], missing: string[] = [], ids: string[] = []) => out.push({ id, subject, state: state === 'seen' && missing.length ? 'open' : state, found, missing, ids });
  const beds = f.rooms.filter((r) => r.sleeps);
  const yards = designSnapshot(d).courtyards;
  const len = (mm: number) => formatLength(mm, d.units);
  const name = (t: keyof typeof OPENING_DEFS) => inText(OPENING_DEFS[t].label);

  // windows and doors out of the rooms people sleep in
  if (!beds.length) put('escape', 'Emergency escape openings', 'none', []);
  else {
    const found: string[] = [], missing: string[] = [], ids: string[] = [];
    let bad = false;
    for (const r of beds) {
      const ways = r.openings.filter((o) => o.outside && o.o.type !== 'cutout' && !isFixedUnit(o.o));
      const shut = ways.filter((o) => o.beyond && yards.some((y) => y.levelId === o.o.levelId && y.rects.some((q) => containsPt(q, o.beyond!))));
      if (!ways.length) { bad = true; found.push(`${r.name} has no window that opens and no door to the outside.`); }
      else if (shut.length === ways.length) { bad = true; found.push(`${r.name} opens only into the closed courtyard.`); ids.push(...shut.map((o) => o.o.id)); }
      else if (!ways.some((o) => clearOf(o.o)?.widthMm !== undefined || OPENING_DEFS[o.o.type].kind === 'door')) missing.push(`clear opening of the window of ${r.name}, from its data sheet: the size drawn is the whole unit`);
    }
    put('escape', 'Emergency escape openings', bad ? 'look' : 'seen', found, missing, ids);
  }
  const ground = d.levels[0]?.id;
  const exits = f.openings.filter((o) => o.outside && o.o.levelId === ground && isSideHinged(o.o));
  put('exits', 'Exit doors', exits.length ? 'seen' : 'look', [exits.length ? `${exits.length} hinged ${exits.length === 1 ? 'door' : 'doors'} to the outside on the ground floor.` : 'No hinged door to the outside is on the ground floor.'], exits.some((o) => clearOf(o.o)?.widthMm !== undefined) || !exits.length ? [] : ['clear width of an exit door, from its data sheet'], exits.map((o) => o.o.id));

  const routes = routesOf(d).lines.filter((l) => l.to === ROUTE_ENDS.out);
  const none = routes.filter((l) => l.lengthMm === null);
  const far = [...routes].filter((l) => l.lengthMm !== null).sort((a, b) => b.lengthMm! - a.lengthMm!)[0];
  const stove = routes.filter((l) => l.notes.includes('past the stove'));
  put('travel', 'Ways out', !routes.length ? 'none' : none.length || stove.length ? 'look' : 'seen', [
    ...none.map((l) => `No way from ${l.from} to the outside could be found.`),
    ...(far ? [`The longest way out starts in ${far.from}: ${len(far.lengthMm!)}${far.through.length ? `, through ${far.through.join(', ')}` : ''}.`] : []),
    ...stove.map((l) => `The way from ${l.from} leads past the stove.`),
  ]);
  const through = routes.filter((l) => l.through.some((n) => beds.some((b) => b.name === n && b.name !== l.from)));
  put('bedroom-way', 'Way to the bedrooms', !beds.length ? 'none' : through.length ? 'look' : 'seen', through.map((l) => `${l.from} is left only through another room people sleep in.`));

  const alarms = all.filter((e) => e.kind === 'device' && e.type === 'smokeAlarm');
  const without = beds.filter((r) => !r.devices.some((e) => e.type === 'smokeAlarm'));
  const floors = [...new Set(f.rooms.map((r) => r.room.levelId))].filter((l) => !alarms.some((e) => e.kind === 'device' && e.levelId === l));
  put('smoke', 'Smoke alarms', !f.rooms.length ? 'none' : !alarms.length ? 'open' : without.length || floors.length ? 'look' : 'seen', alarms.length ? [...without.map((r) => `No alarm is in ${r.name}.`), ...floors.map((l) => `No alarm is on ${f.levelName(l)}.`)] : [], [...(alarms.length ? [] : ['alarms: none are drawn yet']), ...(alarms.length ? ['that the alarms sound together'] : [])], alarms.map((e) => e.id));

  const uses = [...new Set(all.flatMap((e) => (e.kind === 'furniture' || e.kind === 'device' ? (energyUse(e.type) ?? []) : [])))];
  const gas = uses.filter((u) => d.energy?.[u] === 'gas').map((u) => ENERGY_USES[u].toLowerCase());
  const open = uses.filter((u) => !d.energy?.[u]).map((u) => ENERGY_USES[u].toLowerCase());
  const garages = f.rooms.filter((r) => d.spaces?.[r.room.key]?.sort === 'garage');
  put('co', 'Carbon monoxide alarms', gas.length || garages.length ? (alarms.length ? 'seen' : 'look') : open.length ? 'open' : 'none', gas.length || garages.length ? [`${[...(gas.length ? [`Gas is chosen for ${gas.join(', ')}`] : []), ...(garages.length ? ['a garage is in the home'] : [])].join(', and ')}.`, ...(alarms.length ? [] : ['No smoke and CO alarm is drawn.'])] : [], open.length && !gas.length ? [`electric or gas for ${open.join(', ')}`] : []);

  // glass beside water, doors and the floor
  const wet = f.rooms.flatMap((r) => r.furniture.filter((e) => /^(bathtub|shower|tub)/i.test(e.type)).map((e) => ({ r, e })));
  const doors = f.openings.filter((o) => OPENING_DEFS[o.o.type].kind === 'door');
  const glass = f.openings.filter((o) => o.o.type !== 'cutout').flatMap((o) => {
    const why = [
      ...(/glass|french|sliding|patio/i.test(o.o.type) && OPENING_DEFS[o.o.type].kind === 'door' ? ['a door with glass'] : []),
      ...(OPENING_DEFS[o.o.type].kind === 'window' && wet.some((w) => w.e.levelId === o.o.levelId && Math.hypot(w.e.cx - o.at.x, w.e.cy - o.at.y) < GLASS_NEAR_MM) ? ['near a tub or shower'] : []),
      ...(OPENING_DEFS[o.o.type].kind === 'window' && doors.some((q) => q.o.levelId === o.o.levelId && Math.hypot(q.at.x - o.at.x, q.at.y - o.at.y) < GLASS_DOOR_MM + (q.o.widthMm + o.o.widthMm) / 2) ? ['beside a door'] : []),
      ...(OPENING_DEFS[o.o.type].kind === 'window' && o.o.sillMm < 450 ? ['close to the floor'] : []),
    ];
    return why.length ? [{ o, why }] : [];
  });
  const unsaid = glass.filter((g) => !clearOf(g.o.o)?.safetyGlass);
  put('glazing', 'Safety glass', !glass.length ? 'none' : unsaid.length ? 'open' : 'seen', [], unsaid.map((g) => `safety glass for the ${name(g.o.o.type)}${g.o.a || g.o.b ? ` of ${f.rooms.find((r) => r.room === (g.o.a ?? g.o.b))?.name ?? 'the home'}` : ''} (${g.why.join(', ')})`), unsaid.map((g) => g.o.o.id));

  const hs = levelHeightsMm(d);
  const stairs = all.flatMap((e) => { const i = e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'stairs' ? d.levels.findIndex((l) => l.id === e.levelId) : -1; return e.kind === 'outdoor' && i >= 0 ? [{ e, i }] : []; });
  put('stairs', 'Stairways', stairs.length ? 'seen' : 'none', stairs.flatMap(({ e, i }) => (i < d.levels.length - 1 ? [`${OUTDOOR_DEFS[e.type].label}: ${stairRisers(e, hs[i]!).risers} risers of ${len(stairRisers(e, hs[i]!).riserMm)}, ${len(e.widthMm)} wide. The code check compares them.`] : [])), [], stairs.map((s) => s.e.id));
  const rails = stairs.filter((s) => s.e.railMm === undefined);
  put('handrails', 'Handrails', !stairs.length ? 'none' : rails.length ? 'open' : 'seen', [], rails.map((s) => `handrail of the ${inText(OUTDOOR_DEFS[s.e.type].label)}`), rails.map((s) => s.e.id));
  const high = all.flatMap((e) => (e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'deck' && e.type !== 'framedFloor' && e.levelId !== ground ? [e] : []));
  const bare = high.filter((e) => e.guardMm === undefined);
  put('guards', 'Guards at drops', !high.length ? 'none' : bare.length ? 'open' : 'seen', [], bare.map((e) => `height of the guard at the ${inText(OUTDOOR_DEFS[e.type].label)} on ${f.levelName(e.levelId)}`), bare.map((e) => e.id));

  const intoBed = f.openings.filter((o) => garages.some((g) => g.room === o.a || g.room === o.b) && beds.some((b) => b.room === o.a || b.room === o.b));
  put('garage', 'Garage next to rooms', !garages.length ? 'none' : intoBed.length ? 'look' : 'open', intoBed.length ? ['A door leads from the garage straight into a room people sleep in.'] : [], garages.length ? ['what separates the garage from the home: board, door and how it closes'] : [], intoBed.map((o) => o.o.id));
  const machines = f.rooms.flatMap((r) => r.furniture.filter((e) => /^(waterHeater|hvac)$/.test(e.type)).map((e) => ({ r, e })));
  const asleep = machines.filter((m) => m.r.sleeps);
  put('machines', 'Mechanical spaces', !machines.length ? 'none' : asleep.length ? 'look' : 'seen', asleep.map((m) => `${FURNITURE_DEFS[m.e.type].label} stands in ${m.r.name}, where people sleep.`), [], asleep.map((m) => m.e.id));
  put('fuel', 'Equipment that burns fuel', gas.length ? 'open' : open.length ? 'open' : 'none', gas.length ? [`Gas is chosen for ${gas.join(', ')}.`] : [], gas.length ? ['air to burn and way out for the fumes', 'distance to what can burn, from the maker', 'shut-off'] : open.length ? [`electric or gas for ${open.join(', ')}`] : []);

  const warns = d.insulation ? insulationWarnings(d.insulation, insulationSurvey(d).present).filter((w) => w.code === 'missing-thermal-barrier' || w.code === 'exposed-foam') : [];
  const foam = Object.values(d.insulation?.systems ?? {}).some((s) => s.layers.some((l) => l.enabled && (l.kind.startsWith('spray-foam') || (l.kind === 'rigid-board' && l.board !== 'mineral-wool'))));
  put('foam', 'Cover of foam insulation', !d.insulation ? 'open' : !foam ? 'none' : warns.length ? 'look' : 'seen', warns.map((w) => w.text), d.insulation ? [] : ['insulation: none is chosen']);
  const boxes = all.filter((e) => e.kind === 'container').length;
  const pairs = boxes > 1 ? designSnapshot(d).rooms.length > 0 : false;
  put('hidden', 'Hidden spaces', pairs || d.levels.length > 1 ? 'open' : 'none', [], pairs || d.levels.length > 1 ? [`how the gaps between containers${d.levels.length > 1 ? ' and floors' : ''} are stopped, and the holes for pipes and cables through them`] : []);

  const lot = propertyCheck(d);
  const gaps = lot ? lot.edges.map((e) => e.haveMm).filter(Number.isFinite) : [];
  put('distance', 'Distance to the lot line', gaps.length ? 'seen' : 'open', gaps.length ? [`The nearest lot line is ${len(Math.min(...gaps))} from the home. Near a line, walls and openings have to resist fire: the building department says from what distance.`] : [], gaps.length ? [] : ['the lot: it is not drawn']);
  const near = all.filter((e) => e.kind === 'outdoor' && ['deck', 'roof'].includes(OUTDOOR_DEFS[e.type].kind) && e.type !== 'framedFloor');
  put('attached', 'What is built onto the home', near.length ? 'open' : 'none', near.length ? [`${near.length} ${near.length === 1 ? 'deck or roof is' : 'decks or roofs are'} drawn at the home.`] : [], near.length ? ['what they are made of, and that they leave windows and ways out free'] : [], near.map((e) => e.id));
  return out;
}
