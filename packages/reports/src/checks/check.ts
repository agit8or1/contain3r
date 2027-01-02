/** One look at a design for the Checks panel: what was found, what was looked at and in order, and what to draw for it. */
import { inText, FURNITURE_DEFS, OPENING_DEFS, frontSize, furnitureFront, levelElevationsMm, levelHeightsMm, type Design, type Entity } from '@contain3r/model/v4';
import { containsPt, entityRect, expand, openingHost, openingPlacement, type Rect } from '@contain3r/geometry';
import { ROUTE_ENDS, walkingRoutes, type ConstructionOverlay, type OverlayPart, type Route, type RouteEnd } from '@contain3r/render3d';
import { circuits, computeTakeoffV2, designSnapshot, wiringRuns, type ItemTotal } from '@contain3r/engine';
import type { TakeoffUnit } from '@contain3r/model/v4';
import { planCost } from '../costs.js';
import { codeCheck, editionFor } from './code.js';
import { designFacts, type OpeningFacts } from './facts.js';
import { findings, type Finding, type FindingOptions } from './findings.js';
import { designHealth, type HealthArea } from './health.js';
import { areaStates, type AreaState } from './states.js';
import { needStates, type AskedState } from './intent.js';
import { planCheck } from './plan.js';
import { paperIssues, type PaperIssue } from './subjects.js';
import type { CheckItem } from './types.js';
import { easyRoutes, narrowPlaces, swingClashes } from './ways.js';

export interface DesignCheck {
  doc: Design;
  findings: Finding[];
  /** one status for each part of the design, from these findings */
  health: HealthArea[];
  /** eight separate answers: what is seen on the drawing, and what someone else has to say */
  states: AreaState[];
  /** what is open and on no drawing: prices, rules of the code, papers */
  papers: PaperIssue[];
  /** areas looked at where nothing was found */
  passed: CheckItem[];
  /** what the owner asked for, and what there is of it */
  needs: AskedState[];
  /** code rules by what they gave; draft rules give no result */
  rules: { unverified: number; meets: number; none: number; short: { section: string; topic: string; text: string; url: string; places: { text: string; ids: string[] }[] }[] };
}
export function designCheck(d: Design, o: FindingOptions = {}): DesignCheck {
  const facts = designFacts(d);
  const rows = codeCheck(d, editionFor(o.permitDate ?? '9999-12-31'), o.reviews, facts);
  const n = (r: string) => rows.filter((x) => x.result === r).length;
  const list = findings(d, { ...o, facts });
  return { doc: d, needs: needStates(facts), findings: list, papers: paperIssues(d, list, rows), health: designHealth(d, { ...o, facts, findings: list }), states: areaStates(d, list), passed: planCheck(d, facts).filter((i) => i.status === 'clear'), rules: { unverified: n('compare'), meets: n('meets'), none: n('none'), short: rows.filter((r) => r.screening === 'short').map((r) => ({ section: r.rule.section, topic: r.rule.topic, text: r.rule.text, url: r.rule.sourceUrl, places: r.measured.filter((m) => m.short).map((m) => ({ text: m.text, ids: m.ids ?? [] })) })) } };
}

export interface CostDifference {
  cents: number;
  lowCents: number;
  highCents: number;
  /** what one of the two has and the figures do not cover */
  without: string[];
  /** usable floor between the finished walls gained (or lost), all rooms */
  floorMm2: number;
  /** quantities to buy that differ, waste included, as in the takeoff */
  materials: { label: string; unit: TakeoffUnit; before: number; after: number }[];
}
const usableFloor = (d: Design) => designSnapshot(d).rooms.reduce((n, r) => n + r.usableMm2, 0);
function materialsOf(base: Design, next: Design): CostDifference['materials'] {
  const [a, b] = [base, next].map((d) => new Map(computeTakeoffV2(d).items.map((i) => [i.itemKey, i]))) as [Map<string, ItemTotal>, Map<string, ItemTotal>];
  return [...new Set([...a.keys(), ...b.keys()])]
    .map((k) => ({ label: (b.get(k) ?? a.get(k)!).label, unit: (b.get(k) ?? a.get(k)!).unit, before: a.get(k)?.withWaste ?? 0, after: b.get(k)?.withWaste ?? 0 }))
    .filter((m) => Math.abs(m.after - m.before) >= 0.05)
    .sort((p, q) => p.label.localeCompare(q.label));
}
/** What a corrected design adds to the estimate of the build plans: the same quantities at the same rates. */
export function costDifference(base: Design, next: Design): CostDifference {
  const more = { floorMm2: Math.round(usableFloor(next) - usableFloor(base)), materials: materialsOf(base, next) };
  const [a, b] = [planCost(base), planCost(next)];
  const had = new Set(a.excluded.map((x) => `${x.label}|${x.what}`));
  return { ...more, cents: b.totalCents - a.totalCents, lowCents: b.lowCents - a.lowCents, highCents: b.highCents - a.highCents, without: b.excluded.filter((x) => !had.has(`${x.label}|${x.what}`)).map((x) => x.label) };
}

/* ------------------------------------------------------------------ what to draw */

const RED = '#dc2626';
const GREEN = '#16a34a';
const AMBER = '#d97706';

function part(d: Design, e: Entity, id: string, color: string): OverlayPart | null {
  const i = d.levels.findIndex((l) => l.id === e.levelId);
  const z = levelElevationsMm(d)[i] ?? 0;
  const H = levelHeightsMm(d)[i] ?? 2896;
  if (e.kind === 'opening' && e.hostId !== null) {
    const p = openingPlacement(e, openingHost(d, e));
    return p && { id, levelId: e.levelId, color, boxes: [{ cx: p.center.x, cy: p.center.y, hx: Math.abs(p.dir.x) > 0.5 ? e.widthMm / 2 : 110, hy: Math.abs(p.dir.x) > 0.5 ? 110 : e.widthMm / 2, rot: 0, z0: z + e.sillMm, z1: z + e.sillMm + e.heightMm }] };
  }
  const r = entityRect(d, e);
  if (!r) return null;
  const [z0, z1] = e.kind === 'device' ? [z + Math.max(0, e.heightMm - 80), z + e.heightMm + 80] : e.kind === 'furniture' ? [z, z + FURNITURE_DEFS[e.type].heightMm] : [z, z + H];
  const q = e.kind === 'device' ? expand({ minX: e.cx, maxX: e.cx, minY: e.cy, maxY: e.cy }, 90) : r;
  return { id, levelId: e.levelId, color, boxes: [box(q, z0, z1)] };
}
const box = (r: Rect, z0: number, z1: number) => ({ cx: (r.minX + r.maxX) / 2, cy: (r.minY + r.maxY) / 2, hx: (r.maxX - r.minX) / 2, hy: (r.maxY - r.minY) / 2, rot: 0, z0, z1 });

/** What a finding is about in red, and the floor it needs in amber. */
export function findingOverlay(d: Design, x: Finding): ConstructionOverlay {
  const parts = x.ids.flatMap((id) => {
    const e = d.entities[id];
    return (e && part(d, e, `now-${id}`, RED)) ?? [];
  });
  const e = d.entities[x.ids[0] ?? ''];
  if (x.category === 'fixtures' && x.measured && e?.kind === 'furniture') {
    const f = furnitureFront(e.type, e.rot);
    const { acrossMm: w, deepMm: dp } = frontSize(e.type);
    const need = x.measured.requiredMm;
    const z = levelElevationsMm(d)[d.levels.findIndex((l) => l.id === e.levelId)] ?? 0;
    const front = x.rule === 'fixture.toilet-front';
    const [along, half, across] = front ? [dp / 2 + need / 2, need / 2, w / 2] : [0, dp / 2, need];
    parts.push({ id: `needs-${e.id}`, levelId: e.levelId, color: AMBER, boxes: [{ cx: e.cx + f.x * along, cy: e.cy + f.y * along, hx: f.x ? half : across, hy: f.x ? across : half, rot: 0, z0: z, z1: z + 20 }] });
  }
  // the pipe or duct itself
  for (const [i, p] of (x.paths ?? []).entries()) {
    const l = d.levels.findIndex((q) => q.id === p.levelId);
    const z = (levelElevationsMm(d)[l] ?? 0) + (p.high ? (levelHeightsMm(d)[l] ?? 2896) - 450 : 40);
    const boxes = p.pts.slice(1).map((b, k) => ({ minX: Math.min(p.pts[k]!.x, b.x), maxX: Math.max(p.pts[k]!.x, b.x), minY: Math.min(p.pts[k]!.y, b.y), maxY: Math.max(p.pts[k]!.y, b.y) })).map((r) => box(expand(r, 50), z, z + 100));
    if (boxes.length) parts.push({ id: `run-${i}`, levelId: p.levelId, color: RED, boxes });
  }
  // rooms and ways: how one walks from there now
  const ends = ROUTED.find(([re]) => re.test(x.rule))?.[1];
  if (ends) parts.push(...walkingRoutes(d, x.rooms.map((r) => r.key), ends).flatMap((r) => routeParts(r)));
  return { parts, selected: [], opacity: parts.some((p) => p.id.startsWith('route-')) ? 0.7 : 0.45 };
}
const ROUTED: readonly [RegExp, readonly RouteEnd[]][] = [
  [/^access\.(outdoors|split)/, ['kitchen', 'toilet']],
  [/^rooms\..*toilet/, ['toilet']],
  [/^rooms\.reached-only-through/, ['out']],
];
/** A way as a dotted line on the floor: green indoors, amber outdoors. */
function routeParts(r: Route, what = ''): OverlayPart[] {
  if (!r.points) return [];
  const out: OverlayPart[] = [];
  for (const outdoors of [false, true])
    for (const levelId of new Set(r.points.map((p) => p.levelId))) {
      const boxes = r.points.filter((p, i) => i % 2 === 0 && p.levelId === levelId && p.outdoors === outdoors).map((p) => ({ cx: p.x, cy: p.y, hx: 60, hy: 60, rot: 0, z0: p.feetMm + 5, z1: p.feetMm + 25 }));
      if (boxes.length) out.push({ id: `route-${what}${outdoors ? 'out' : 'in'}-${r.to}-${levelId}-${r.from.key}`, levelId, color: outdoors ? AMBER : GREEN, boxes });
    }
  return out;
}

/** serviced, and one day carried out */
const EQUIPMENT = /^(waterHeater|hvac)$/;
/** a way this near a burning stove is no way, a planning value */
const NEAR_STOVE_MM = 1500;

export interface RouteLine {
  from: string;
  to: string;
  /** null: no way */
  lengthMm: number | null;
  outdoors: boolean;
  through: string[];
  /** worth knowing about it, in words */
  notes: string[];
}
export interface WalkingRoutes {
  lines: RouteLine[];
  /** from equipment that is serviced and one day replaced, to the way out */
  service: RouteLine[];
  /** places on them less than NARROW_WAY_MM wide, the narrowest first */
  narrow: { widthMm: number; room: string | null }[];
  /** hinged doors that swing into each other or into something, in words */
  swings: string[];
  overlay: ConstructionOverlay;
}
/** The ways from every room someone sleeps in to a toilet, the kitchen, the laundry and out, with what is tight on them, as a list and to draw. */
export function routesOf(d: Design): WalkingRoutes {
  const facts = designFacts(d);
  const names = new Map(facts.rooms.map((r) => [r.room.key, r.name]));
  const routes = easyRoutes(facts);
  const equipped = facts.rooms.map((r) => ({ r, es: r.furniture.filter((e) => EQUIPMENT.test(e.type)) })).filter((q) => q.es.length);
  const service = equipped.length ? easyRoutes(facts, equipped.map((q) => q.r.room.key), ['out'], EQUIPMENT) : [];
  const narrow = narrowPlaces(facts, [...routes, ...service]);
  const swings = swingClashes(facts);
  const elevations = levelElevationsMm(d);
  /** the floor people walk on, on each level */
  const feet = (id: string) => routes.flatMap((r) => r.points ?? []).find((p) => p.levelId === id && !p.outdoors)?.feetMm ?? elevations[d.levels.findIndex((l) => l.id === id)] ?? 0;
  const roomAt = (id: string, p: { x: number; y: number }) => facts.rooms.find((r) => r.room.levelId === id && r.room.rects.some((q) => containsPt(q, p)))?.name ?? null;
  const word = (id: string): string => {
    const e = d.entities[id]!;
    if (e.kind === 'furniture') return `the ${inText(FURNITURE_DEFS[e.type].label)}`;
    const o = facts.openings.find((x) => x.o.id === id) as OpeningFacts;
    const sides = [o.a, o.b].flatMap((r) => (r ? [names.get(r.key) ?? ''] : [])).filter(Boolean);
    return `the ${inText(OPENING_DEFS[o.o.type].label)}${sides.length > 1 ? ` between ${sides.join(' and ')}` : sides.length ? ` of ${sides[0]}` : ''}`;
  };
  const tight: OverlayPart[] = [
    ...narrow.map((n, i) => ({ id: `narrow-${i}`, levelId: n.levelId, color: RED, boxes: [box(n.rect, feet(n.levelId) + 26, feet(n.levelId) + 40)] })),
    ...swings.map((s, i) => ({ id: `swing-${i}`, levelId: s.levelId, color: RED, boxes: s.at.map((p) => ({ cx: p.x, cy: p.y, hx: 25, hy: 25, rot: 0, z0: feet(s.levelId) + 26, z1: feet(s.levelId) + 40 })) })),
  ];
  const line = (r: Route, from: string, notes: string[]): RouteLine => ({ from, to: ROUTE_ENDS[r.to], lengthMm: r.points ? r.lengthMm : null, outdoors: r.outdoors, through: r.through.map((q) => names.get(q.key) ?? '').filter(Boolean), notes });
  /** what matters in a fire: whether the way passes the stove, and what else leads out of the room itself */
  const escape = (r: Route): string[] => {
    if (r.to !== 'out') return [];
    const own = facts.rooms.find((q) => q.room.key === r.from.key)?.openings.filter((o) => o.outside) ?? [];
    const stoves = facts.rooms.flatMap((q) => q.furniture.filter((e) => e.type === 'stove'));
    return [
      ...(r.points?.some((p) => !p.outdoors && stoves.some((e) => e.levelId === p.levelId && Math.hypot(e.cx - p.x, e.cy - p.y) < NEAR_STOVE_MM)) ? ['past the stove'] : []),
      own.some((o) => o.passage) ? 'the room has a door to the outside' : own.length ? `the room has a window as well${r.from.levelId === d.levels[0]?.id ? '' : ', above the ground'}; whether one gets out by it depends on the product` : 'no other way out of the room is drawn',
    ];
  };
  return {
    service: service.map((r) => line(r, [...new Set(equipped.find((q) => q.r.room.key === r.from.key)!.es.map((e) => FURNITURE_DEFS[e.type].label))].join(' and ') + ` in ${names.get(r.from.key) ?? ''}`, [])),
    narrow: narrow.map((n) => ({ widthMm: n.widthMm, room: roomAt(n.levelId, n.at) })),
    swings: swings.map((s) => { const t = `${word(s.ids[0])} swings into ${word(s.ids[1])}`; return `${t[0]!.toUpperCase()}${t.slice(1)}.`; }),
    lines: routes.map((r) => line(r, names.get(r.from.key) ?? '', escape(r))),
    overlay: { parts: [...routes.flatMap((r) => routeParts(r)), ...service.flatMap((r) => routeParts(r, 'service-')), ...tight], selected: [], opacity: 0.7 },
  };
}

export interface WiringSketch {
  circuits: { name: string; cable: string; lengthMm: number; devices: number; color: string }[];
  /** no panel is drawn: the runs start at the first device of each circuit */
  noPanel: boolean;
  overlay: ConstructionOverlay;
}
const WIRE_COLORS = ['#f97316', '#0ea5e9', '#a855f7', '#22c55e', '#eab308', '#ec4899', '#14b8a6', '#6366f1'] as const;
/** The circuits as they could run over the ceiling, each in a colour, as a list and to draw. */
export function wiringSketch(d: Design): WiringSketch {
  const cs = circuits(d).filter((c) => c.name !== 'Unassigned');
  const color = new Map(cs.map((c, i) => [c.name, WIRE_COLORS[i % WIRE_COLORS.length]!]));
  const [hs, ev] = [levelHeightsMm(d), levelElevationsMm(d)];
  const parts = wiringRuns(d, cs).filter((w) => w.pts.length > 1).map((w, i): OverlayPart => {
    const l = d.levels.findIndex((x) => x.id === w.levelId);
    const z = (ev[l] ?? 0) + (hs[l] ?? 2896) - 300;
    return { id: `wire-${i}`, levelId: w.levelId, color: color.get(w.circuit)!, boxes: w.pts.slice(1).map((p, k) => { const q = w.pts[k]!; return { cx: (p.x + q.x) / 2, cy: (p.y + q.y) / 2, hx: Math.abs(p.x - q.x) / 2 + 15, hy: Math.abs(p.y - q.y) / 2 + 15, rot: 0, z0: z, z1: z + 30 }; }) };
  });
  return {
    circuits: cs.map((c) => ({ name: c.name, cable: c.cable, lengthMm: c.cableMm, devices: c.devices.length, color: color.get(c.name)! })),
    noPanel: !Object.values(d.entities).some((e) => e.kind === 'device' && e.type === 'panel'),
    overlay: { parts, selected: [], opacity: 0.85 },
  };
}

/** Where parts were in red, where they are in the corrected design in green. */
export function changeOverlay(base: Design, next: Design): ConstructionOverlay {
  const parts: OverlayPart[] = [];
  for (const id of new Set([...Object.keys(base.entities), ...Object.keys(next.entities)])) {
    const [a, b] = [base.entities[id], next.entities[id]];
    if (a === b || JSON.stringify(a) === JSON.stringify(b)) continue;
    const was = a && part(base, a, `was-${id}`, RED);
    const now = b && part(next, b, `new-${id}`, GREEN);
    if (was) parts.push(was);
    if (now) parts.push(now);
  }
  return { parts, selected: [], opacity: 0.45 };
}
