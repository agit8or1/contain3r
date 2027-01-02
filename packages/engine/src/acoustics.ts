/**
 * Ways of noise between rooms (owner's brief 2026-12-30, section 5), read from the drawing: which quiet room lies beside,
 * under or over a loud one, what stands between, and what leads sound past it. Nothing here is a rating.
 */
import {
  PANEL_REVIEWS, SOUND_MEASURE_DEFS, deviceDef,
  type AcousticsDesign, type ContainerEntity, type Design, type DeviceEntity, type OpeningEntity, type PanelReview, type SoundChoice, type SoundTopic, type WallEntity,
} from '@contain3r/model/v4';
import { containerRect, containsPt, expand, facing, openingPlacement, sideNames, wallRect, type Pt, type Rect } from '@contain3r/geometry';
import { roomKind, roomOf, type RoomKind } from './electrical.js';
import { hvacPlan } from './hvac.js';
import { insulationSurvey } from './insulation.js';
import { atSteel, shellSurvey } from './shell.js';
import { designSnapshot } from './snapshot.js';

const LOUD: ReadonlySet<RoomKind> = new Set(['theater', 'laundry', 'kitchen', 'living', 'bathroom']);
/** the brief's own priorities, first */
const FIRST: readonly RoomKind[] = ['theater', 'laundry'];
/** rooms are this near when only a wall stands between them: two container walls with their linings and a margin */
const NEAR_MM = 420;
/** a boundary shorter than this is a corner */
const LEAST_MM = 300;
/** spacing of the studs: two boxes closer than this along a wall can share the space between two studs */
const STUD_MM = 406;
const SF = 92_903.04;

export interface SoundPath {
  id: string;
  topic: SoundTopic;
  loud: { key: string; name: string; kind: RoomKind };
  quiet: { key: string; name: string };
  /** boundaries between them; what is chosen is chosen for these */
  hosts: string[];
  /** how long the boundary is on the plan, mm; 0 for floors */
  lengthMm: number;
  /** drawn things that lead sound past the boundary */
  bridges: { text: string; ids: string[] }[];
  /** what nobody has entered */
  open: string[];
  /** test reports a person has compared with what is built here, for every boundary */
  reports: string[];
  /** failed: something was chosen against noise and a bridge defeats it */
  state: 'failed' | 'unverified' | 'documented';
  first: boolean;
}
export interface SoundSurvey {
  paths: SoundPath[];
  /** a quiet room right below a steel roof */
  rain: { host: 'roof'; rooms: string[] } | null;
  state: 'failed' | 'unverified' | 'not-applicable';
  text: string;
}

const between = (a: Rect, b: Rect): { rect: Rect; length: number } | null => {
  const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const oy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  if (ox >= LEAST_MM && oy <= 0 && -oy <= NEAR_MM) return { length: ox, rect: { minX: Math.max(a.minX, b.minX), maxX: Math.min(a.maxX, b.maxX), minY: Math.min(a.maxY, b.maxY), maxY: Math.max(a.minY, b.minY) } };
  if (oy >= LEAST_MM && ox <= 0 && -ox <= NEAR_MM) return { length: oy, rect: { minX: Math.min(a.maxX, b.maxX), maxX: Math.max(a.minX, b.minX), minY: Math.max(a.minY, b.minY), maxY: Math.min(a.maxY, b.maxY) } };
  return null;
};
const meets = (a: Rect, b: Rect, least = 0) => Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > least && Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > least;

const cache = new WeakMap<Design, SoundSurvey>();
export function soundSurvey(d: Design): SoundSurvey {
  const hit = cache.get(d);
  if (hit) return hit;
  const s = survey(d);
  cache.set(d, s);
  return s;
}

function survey(d: Design): SoundSurvey {
  const es = Object.values(d.entities);
  const boxes = es.filter((e): e is ContainerEntity => e.kind === 'container');
  const walls = es.filter((e): e is WallEntity => e.kind === 'wall');
  const rooms = designSnapshot(d).rooms.map((r) => ({ room: r.room, name: r.name, kind: roomKind(r.room, r.furniture), machines: r.furniture.filter((f) => /^(washer|dryer)/.test(f.type)).map((f) => f.id) }));
  const quiet = rooms.filter((r) => r.kind === 'bedroom');
  const loud = rooms.filter((r) => LOUD.has(r.kind) || (r.machines.length > 0 && r.kind !== 'bedroom'));
  const choices = d.acoustics?.choices ?? {};
  const level = new Map(d.levels.map((l, i) => [l.id, i]));
  const all = rooms.map((r) => r.room);
  const outlets = es.filter((e): e is DeviceEntity => e.kind === 'device' && deviceDef(e.type).mount === 'wall' && ['outlet', 'switch'].includes(deviceDef(e.type).group));
  const ducted = new Set(quiet.length && loud.length ? hvacPlan(d).zones.filter((z) => z.marks.some((m) => /^(SA|RA)/.test(m))).map((z) => z.room.key) : []);
  const screwed = new Set((shellSurvey(d)?.attachments ?? []).filter(atSteel).flatMap((a) => a.surfaces));
  const paths: SoundPath[] = [];

  const add = (l: (typeof rooms)[number], q: (typeof rooms)[number], topic: SoundTopic, hosts: string[], bridges: SoundPath['bridges'], more: string[], lengthMm = 0) => {
    const own = hosts.map((h) => choices[h]);
    const chosen = own.some((c) => c?.measures.some((m) => SOUND_MEASURE_DEFS[m].topics.includes(topic)));
    const matched = own.filter((c): c is SoundChoice => !!c?.evidence?.matches);
    const open = [
      ...(chosen ? [] : ['what is built against the noise']),
      ...(matched.length === hosts.length ? [] : ['a test report of the same build-up for every part of this boundary']),
      ...more,
    ];
    paths.push({
      id: `${topic}:${l.room.key}|${q.room.key}`, topic, hosts, lengthMm, bridges, open,
      loud: { key: l.room.key, name: l.name, kind: l.kind }, quiet: { key: q.room.key, name: q.name },
      reports: matched.length === hosts.length ? matched.map((c) => `${c.evidence!.report}${c.evidence!.rating ? `: ${c.evidence!.rating}` : ''}`) : [],
      state: bridges.length && chosen ? 'failed' : matched.length === hosts.length && chosen && !bridges.length ? 'documented' : 'unverified',
      first: FIRST.includes(l.kind) || topic === 'vibration',
    });
  };

  for (const q of quiet)
    for (const l of loud) {
      if (l.room.levelId === q.room.levelId) {
        const gaps = l.room.rects.flatMap((a) => q.room.rects.flatMap((b) => between(a, b) ?? []));
        if (!gaps.length) continue;
        const touches = (r: Rect) => gaps.some((g) => meets(expand(g.rect, 20), r));
        const inner = walls.filter((w) => w.levelId === q.room.levelId && gaps.some((g) => meets(expand(g.rect, 20), wallRect(w)) && along(g.rect, wallRect(w)) >= LEAST_MM));
        // where the gap crosses the line of two containers the steel stands there too, unless it is cut away and a framed wall fills it
        const steel = inner.length ? [] : boxes.flatMap((a, i) => boxes.slice(i + 1).flatMap((b) => (a.levelId === q.room.levelId && b.levelId === a.levelId && touches(containerRect(a)) && touches(containerRect(b)) ? [[a, b]] : [])));
        const hosts = [...inner.map((w) => w.id), ...steel.map(([a, b]) => [a!.id, b!.id].sort().join('|'))];
        if (!hosts.length) continue;
        const bridges: SoundPath['bridges'] = [];
        const doors = es.filter((o): o is OpeningEntity => o.kind === 'opening' && o.hostId !== null && o.levelId === q.room.levelId).filter((o) => {
          const host = d.entities[o.hostId!];
          const p = host && (host.kind === 'container' || host.kind === 'wall') ? openingPlacement(o, host) : null;
          if (!p) return false;
          const side = (s: number): Pt => ({ x: p.center.x + p.normal.x * s, y: p.center.y + p.normal.y * s });
          const [a, b] = [roomOf(all, o.levelId, side(300)), roomOf(all, o.levelId, side(-300))];
          return (a === q.room && b === l.room) || (a === l.room && b === q.room);
        });
        if (doors.length && !hosts.every((h) => choices[h]?.measures.includes('sealed-door'))) bridges.push({ text: 'A door leads straight from one room into the other.', ids: doors.map((o) => o.id) });
        const at = (r: (typeof rooms)[number]) => outlets.filter((o) => o.levelId === r.room.levelId && gaps.some((g) => containsPt(expand(g.rect, 60), { x: o.cx, y: o.cy })) && looksInto(o, r.room.rects));
        const [mine, theirs] = [at(q), at(l)];
        const pairs = mine.flatMap((a) => theirs.filter((b) => Math.max(Math.abs(a.cx - b.cx), Math.abs(a.cy - b.cy)) < STUD_MM).map((b) => [a.id, b.id]));
        if (pairs.length) bridges.push({ text: `${pairs.length === 1 ? 'An outlet or switch stands' : 'Outlets or switches stand'} opposite another one: both boxes can be in the same space between two studs.`, ids: [...new Set(pairs.flat())] });
        if (ducted.has(q.room.key) && ducted.has(l.room.key)) bridges.push({ text: 'Both rooms hang on the same air ducts, which carry sound from one to the other.', ids: [] });
        if (steel.length && screwed.has('shared-wall')) bridges.push({ text: 'The lining is fastened into the container steel, which passes vibration on.', ids: steel.flat().map((c) => c.id) });
        add(l, q, 'airborne', hosts, bridges, [
          inner.length ? 'whether the wall is closed up to the steel above the ceiling and down to the floor' : 'what the steel of roof and floor carries past the walls',
        ], gaps.reduce((t, g) => t + g.length, 0));
        if (l.machines.length) add(l, q, 'vibration', hosts, [], ['the weight and speed of the machines']);
      } else if (Math.abs(level.get(l.room.levelId)! - level.get(q.room.levelId)!) === 1 && l.room.rects.some((a) => q.room.rects.some((b) => meets(a, b, 500)))) {
        const over = level.get(l.room.levelId)! > level.get(q.room.levelId)!;
        const [up, low] = over ? [l.room, q.room] : [q.room, l.room];
        const hosts = up.containerIds.filter((id) => { const c = d.entities[id]; return c?.kind === 'container' && low.rects.some((r) => meets(r, containerRect(c), 500)); }).map((id) => `floor:${id}`);
        if (hosts.length) add(l, q, over ? 'impact' : 'airborne', hosts, [], ['how the ceiling below is held']);
        if (hosts.length && l.machines.length) add(l, q, 'vibration', hosts, [], ['the weight and speed of the machines']);
      }
    }
  paths.sort((a, b) => Number(b.state === 'failed') - Number(a.state === 'failed') || FIRST.length * (Number(b.first) - Number(a.first)) || a.id.localeCompare(b.id));

  const bare = quiet.filter((q) => q.room.containerIds.some((id) => { const c = d.entities[id]; return c?.kind === 'container' && !boxes.some((o) => (level.get(o.levelId) ?? 0) === (level.get(c.levelId) ?? 0) + 1 && meets(containerRect(o), containerRect(c), 500)); }));
  const rain = bare.length ? { host: 'roof' as const, rooms: bare.map((q) => q.name) } : null;
  const pairs = new Set(paths.map((p) => `${p.loud.key}|${p.quiet.key}`)).size;
  const failed = paths.filter((p) => p.state === 'failed').length;
  const state = !quiet.length ? 'not-applicable' : failed ? 'failed' : 'unverified';
  return {
    paths, rain, state,
    text: !quiet.length
      ? 'No bedroom is drawn whose quiet could be looked at.'
      : `${failed ? `In ${failed} ${failed === 1 ? 'place' : 'places'} something drawn leads sound past what was chosen against it. ` : ''}${pairs ? `${pairs} ${pairs === 1 ? 'boundary' : 'boundaries'} between a bedroom and a louder room. ` : ''}No sound rating is given: only a tested wall or floor has one, and ratings of parts cannot be added up.`,
  };
}
/** how far a wall runs along a gap */
const along = (g: Rect, w: Rect) => Math.max(Math.min(g.maxX, w.maxX) - Math.max(g.minX, w.minX), Math.min(g.maxY, w.maxY) - Math.max(g.minY, w.minY));
/** the room a wall device looks into */
function looksInto(o: DeviceEntity, rects: readonly Rect[]): boolean {
  const dir = facing(o.rot);
  return rects.some((r) => containsPt(expand(r, 60), { x: o.cx + dir.x * 200, y: o.cy + dir.y * 200 }));
}

/* ------------------------------------------------------------------ a mat on steel panels */

export interface PanelEstimate {
  /** steel covered, sq ft: inside face of the walls less openings and cuts, flat measure */
  areaSf: number;
  withWasteSf: number;
  packs: number;
  boughtSf: number;
  materialCents: number;
  weightLb: number | null;
  hours: number | null;
  labourCents: number | null;
  /** figures nobody has entered; the sums above are without them */
  open: string[];
  /** documents that are missing */
  missing: PanelReview[];
  /** what stands against using it here */
  refused: string[];
}
/** What a mat would take, beside the construction quantities and never in them. */
export function panelEstimate(d: Design, a: AcousticsDesign | undefined = d.acoustics): PanelEstimate | null {
  const p = a?.panel;
  if (!p) return null;
  const s = insulationSurvey(d).containers;
  let area = 0;
  const seen = new Map<string, number>();
  for (const x of p.spots) seen.set(`${x.containerId}|${x.at}`, Math.max(seen.get(`${x.containerId}|${x.at}`) ?? 0, x.sharePct));
  for (const [k, pct] of seen) {
    const [id, at] = [k.slice(0, k.lastIndexOf('|')), k.slice(k.lastIndexOf('|') + 1)];
    const c = d.entities[id];
    const sfc = s.find((x) => x.id === id)?.surfaces;
    if (c?.kind !== 'container' || !sfc) continue;
    const names = sideNames(c);
    const plan = (Object.keys(names) as (keyof typeof names)[]).find((x) => names[x] === at);
    const mm2 = at === 'roof' ? sfc.roofIn : plan ? Object.values(sfc.insideOf[plan]).reduce((n, v) => n + v, 0) : 0;
    area += (mm2 * pct) / 100 / SF;
  }
  const withWaste = area * (1 + (p.wastePct ?? 0) / 100);
  const packs = Math.ceil(withWaste / p.packSf - 1e-9);
  const hours = p.hoursPer100Sf === undefined ? null : (area / 100) * p.hoursPer100Sf;
  const missing = PANEL_REVIEWS.filter((r) => !p.documents?.[r] && !(r === 'overhead' && !p.spots.some((x) => x.at === 'roof')));
  return {
    areaSf: area, withWasteSf: withWaste, packs, boughtSf: packs * p.packSf, materialCents: packs * p.packCents,
    weightLb: p.lbPerSf === undefined ? null : area * p.lbPerSf,
    hours, labourCents: hours === null || p.hourCents === undefined ? null : Math.round(hours * p.hourCents),
    open: [
      ...(p.wastePct === undefined ? ['waste'] : []), ...(p.lbPerSf === undefined ? ['weight'] : []),
      ...(p.hoursPer100Sf === undefined ? ['hours of work'] : []), ...(p.hourCents === undefined ? ['hourly rate'] : []),
      'the ribs of the steel, which make its surface larger than this flat measure', 'tax and delivery',
    ],
    missing,
    refused: [
      ...(missing.length ? [`${missing.length} of ${PANEL_REVIEWS.length} documents are missing`] : []),
      ...(p.trial ? [] : ['no trial on one panel is recorded']),
      ...([...seen.values()].some((v) => v >= 100) ? ['a surface is covered all over: such a mat is for the panels that ring, found by the trial'] : []),
    ],
  };
}
