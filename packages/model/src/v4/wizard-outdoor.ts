/**
 * Outside the wizard's homes: porch, back and side decks, a roof over the containers, and the yard
 * (owner request 2026-12-22: "deck, deck size, porch, etc. all options"). Sizes are what was chosen,
 * trimmed where another wing is in the way. Drawings, not engineered structures.
 */
import { OPENING_DEFS } from './catalog.js';
import { openingFrame } from './clearances.js';
import { rectOf } from './wizard-shapes.js';
import type { SampleBuilder } from './samples.js';
import type { Design, OutdoorEntity } from './types.js';

export const DECK_KINDS = {
  deck: { label: 'Open deck' },
  porch: { label: 'Covered porch' },
  patio: { label: 'Patio' },
} as const;
export type DeckKind = keyof typeof DECK_KINDS;
export const ROOF_KINDS = {
  container: { label: 'The containers’ own roofs' },
  flat: { label: 'Flat roof over the containers' },
  pitched: { label: 'Pitched roof over the containers' },
} as const;
export type RoofKind = keyof typeof ROOF_KINDS;
export const SIDE_DECKS = { none: 'None', W: 'Left side', E: 'Right side', both: 'Both sides' } as const;
export type SideDeck = keyof typeof SIDE_DECKS;
export const YARD_ITEMS = {
  walkway: 'Front walk',
  lights: 'Post lights',
  beds: 'Planting beds',
  trees: 'Trees and shrubs',
  driveway: 'Driveway',
} as const;
export type YardItem = keyof typeof YARD_ITEMS;
export const FENCES = { none: 'No fence', privacy: 'Privacy fence', picket: 'Picket fence' } as const;
export type Fence = keyof typeof FENCES;

/** feet; a width of 0 is the whole wall */
export const DECK_WIDTHS = [0, 8, 12, 16, 20, 24, 30, 40] as const;
export const DECK_DEPTHS = [4, 6, 8, 10, 12, 16, 20] as const;

export interface OutdoorOptions {
  /** a deck, covered porch or patio at the front door */
  porch: boolean;
  porchKind: DeckKind;
  /** along the wall, ft; 0: the whole front */
  porchWidth: number;
  porchDepth: number;
  /** the same at the back door */
  rearDeck: boolean;
  rearKind: DeckKind;
  rearWidth: number;
  rearDepth: number;
  /** a deck along the ends of the home, from the front corner; with a whole-front porch it wraps round */
  sideDeck: SideDeck;
  sideKind: DeckKind;
  sideWidth: number;
  sideDepth: number;
  roof: RoofKind;
  /** all of the yard at once (kept for older callers); `yard` and `fence` say which */
  landscaping: boolean;
  yard: YardItem[];
  fence: Fence;
}
export const OUTDOOR_DEFAULTS: OutdoorOptions = {
  porch: true,
  porchKind: 'deck',
  porchWidth: 12,
  porchDepth: 6,
  rearDeck: false,
  rearKind: 'deck',
  rearWidth: 24,
  rearDepth: 10,
  sideDeck: 'none',
  sideKind: 'deck',
  sideWidth: 0,
  sideDepth: 6,
  roof: 'container',
  landscaping: false,
  yard: [],
  fence: 'none',
};

export function normaliseOutdoor(given: Partial<OutdoorOptions>, pitched: boolean): OutdoorOptions {
  const m = { ...OUTDOOR_DEFAULTS, ...given };
  const near = (v: number, list: readonly number[], or: number) => (Number.isFinite(v) ? list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)) : or);
  const kind = (k: DeckKind): DeckKind => (k in DECK_KINDS ? k : 'deck');
  const all = m.landscaping && !given.yard?.length && (given.fence ?? 'none') === 'none';
  const yard = all ? (Object.keys(YARD_ITEMS) as YardItem[]) : (Object.keys(YARD_ITEMS) as YardItem[]).filter((k) => m.yard.includes(k));
  const fence = all ? 'privacy' : m.fence in FENCES ? m.fence : 'none';
  return {
    porch: m.porch === true,
    porchKind: kind(m.porchKind),
    porchWidth: near(m.porchWidth, DECK_WIDTHS, 12),
    porchDepth: near(m.porchDepth, DECK_DEPTHS, 6),
    rearDeck: m.rearDeck === true,
    rearKind: kind(m.rearKind),
    rearWidth: near(m.rearWidth, DECK_WIDTHS, 24),
    rearDepth: near(m.rearDepth, DECK_DEPTHS, 10),
    sideDeck: m.sideDeck in SIDE_DECKS ? m.sideDeck : 'none',
    sideKind: kind(m.sideKind),
    sideWidth: near(m.sideWidth, DECK_WIDTHS, 0),
    sideDepth: near(m.sideDepth, DECK_DEPTHS, 6),
    roof: m.roof === 'flat' || (m.roof === 'pitched' && pitched) ? m.roof : 'container',
    landscaping: yard.length > 0 || fence !== 'none',
    yard,
    fence,
  };
}

interface Rect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}
const FT = 304.8;
const TOUCH = 5;
const hits = (a: Rect, b: Rect) => a.minX < b.maxX - TOUCH && a.maxX > b.minX + TOUCH && a.minY < b.maxY - TOUCH && a.maxY > b.minY + TOUCH;
const boxes = (b: SampleBuilder, level: string) => Object.values(b.d.entities).flatMap((e) => (e.kind === 'container' && e.levelId === level ? [rectOf(b, e.id)] : []));
const area = (r: Rect) => Math.max(0, r.maxX - r.minX) * Math.max(0, r.maxY - r.minY);

function put(b: SampleBuilder, kind: DeckKind, r: Rect) {
  const g = b.lvl(0);
  b.outdoor(g, kind, r);
  // the porch item is the floor, ceiling and railing: its roof is an item of its own
  if (kind === 'porch') b.outdoor(g, 'roofFlat', r);
}

/** A door in an outside wall: its middle, and the way out. */
interface Way {
  cx: number;
  cy: number;
  nx: number;
  ny: number;
}

/** A deck at a door: `width` ft along the wall (0: all of it), `depth` ft out, trimmed where a wing is in the way. The door is always on it. */
function atDoor(door: Way, width: number, depth: number, solid: readonly Rect[]): Rect {
  // u along the wall, v out from it
  const upright = door.nx !== 0;
  const face = upright ? door.cx : door.cy;
  const out = upright ? door.nx : door.ny;
  const at = upright ? door.cy : door.cx;
  const uv = solid.map((r) => {
    const [a, z] = upright ? [r.minX, r.maxX] : [r.minY, r.maxY];
    const v = [out * (a - face), out * (z - face)];
    return { u0: upright ? r.minY : r.minX, u1: upright ? r.maxY : r.maxX, v0: Math.min(...v), v1: Math.max(...v) };
  });
  // the wall in line with the door, as far as it goes on
  let [u0, u1] = [at, at];
  const wall = uv.filter((r) => Math.abs(r.v1) < 60);
  for (let grew = true; grew; ) {
    grew = false;
    for (const r of wall)
      if (r.u0 <= u1 + 60 && r.u1 >= u0 - 60 && (r.u0 < u0 || r.u1 > u1)) {
        [u0, u1] = [Math.min(u0, r.u0), Math.max(u1, r.u1)];
        grew = true;
      }
  }
  const w = Math.round(width === 0 ? u1 - u0 : Math.min(width * FT, u1 - u0));
  const from = Math.round(Math.min(Math.max(at - w / 2, u0), u1 - w));
  let d = { u0: from, u1: from + w, v: Math.round(depth * FT) };
  for (const r of uv) {
    if (r.v1 <= TOUCH || r.v0 >= d.v - TOUCH || r.u0 >= d.u1 - TOUCH || r.u1 <= d.u0 + TOUCH) continue;
    const cuts = [{ ...d, v: Math.round(r.v0) - 40 }];
    if (r.u0 - 40 >= at + 500) cuts.push({ ...d, u1: Math.round(r.u0) - 40 });
    if (r.u1 + 40 <= at - 500) cuts.push({ ...d, u0: Math.round(r.u1) + 40 });
    d = cuts.reduce((a, c) => ((c.u1 - c.u0) * c.v > (a.u1 - a.u0) * a.v ? c : a));
  }
  const [v0, v1] = [Math.min(face, face + out * d.v), Math.max(face, face + out * d.v)];
  return upright ? { minX: v0, maxX: v1, minY: d.u0, maxY: d.u1 } : { minX: d.u0, maxX: d.u1, minY: v0, maxY: v1 };
}

/** The porch at the front door (`doorX`) and the deck at the back door of one home; `backY`: the wall behind the front row. */
export function decks(b: SampleBuilder, o: OutdoorOptions, frontY: number, backY: number, doorX: number) {
  const g = b.lvl(0);
  const solid = boxes(b, g);
  if (o.porch) put(b, o.porchKind, atDoor({ cx: doorX, cy: frontY, nx: 0, ny: -1 }, o.porchWidth, o.porchDepth, solid));
  if (!o.rearDeck) return;
  const ways = Object.values(b.d.entities).flatMap((e): Way[] => {
    if (e.kind !== 'opening' || !e.hostId || e.levelId !== g || b.d.entities[e.hostId]?.kind !== 'container' || OPENING_DEFS[e.type].kind !== 'door') return [];
    const f = openingFrame(b.d, e);
    return f && Math.abs(f.cy - frontY) > TOUCH ? [{ cx: f.cx, cy: f.cy, nx: Math.round(f.nx), ny: Math.round(f.ny) }] : [];
  });
  // the door in the back wall; else, where a wing takes its place, the one with the most room before it
  const straight = ways.find((f) => f.ny === 1 && Math.abs(f.cy - backY) < TOUCH);
  const fit = (f: Way) => atDoor(f, o.rearWidth, o.rearDepth, solid);
  const best = straight ?? ways.sort((p, q) => area(fit(q)) - area(fit(p)))[0] ?? { cx: 0, cy: backY, nx: 0, ny: 1 };
  put(b, o.rearKind, fit(best));
}

/** Decks along the ends of all the buildings, from the front corner. */
export function sideDecks(b: SampleBuilder, o: OutdoorOptions) {
  if (o.sideDeck === 'none') return;
  const solid = boxes(b, b.lvl(0));
  const front = Math.min(...solid.map((r) => r.minY));
  const row = solid.filter((r) => Math.abs(r.minY - front) < TOUCH);
  const depth = Math.round(o.sideDepth * FT);
  // a porch over the whole front goes round the corner
  const wrap = o.porch && o.porchWidth === 0 ? Math.round(o.porchDepth * FT) : 0;
  for (const side of ['W', 'E'] as const) {
    if (o.sideDeck !== side && o.sideDeck !== 'both') continue;
    const x = side === 'W' ? Math.min(...row.map((r) => r.minX)) : Math.max(...row.map((r) => r.maxX));
    // the wall from the front corner back
    let end = front;
    for (const r of solid.filter((q) => Math.abs((side === 'W' ? q.minX : q.maxX) - x) < TOUCH).sort((p, q) => p.minY - q.minY)) if (r.minY <= end + 60) end = Math.max(end, r.maxY);
    const len = o.sideWidth === 0 ? end - front : Math.min(o.sideWidth * FT, end - front);
    const r = { minX: side === 'W' ? x - depth : x, maxX: side === 'W' ? x : x + depth, minY: front, maxY: Math.round(front + len) };
    // as far as the first wing that stands out
    const stop = Math.min(r.maxY, ...solid.filter((q) => hits(q, r)).map((q) => q.minY - 40));
    put(b, o.sideKind, { ...r, minY: front - wrap, maxY: Math.round(stop) });
  }
}

/** A roof over the top floor of one building: over the whole of it, or a flat one over each container of a shaped home. */
export function roofOver(b: SampleBuilder, o: OutdoorOptions) {
  if (o.roof === 'container') return;
  const top = b.d.levels.at(-1)!.id;
  const rs = boxes(b, top);
  if (!rs.length) return;
  const whole = { minX: Math.min(...rs.map((r) => r.minX)), maxX: Math.max(...rs.map((r) => r.maxX)), minY: Math.min(...rs.map((r) => r.minY)), maxY: Math.max(...rs.map((r) => r.maxY)) };
  const full = rs.reduce((t, r) => t + area(r), 0) > area(whole) * 0.99;
  for (const r of full ? [whole] : rs) b.outdoor(top, o.roof === 'pitched' && full ? 'roofPitched' : 'roofFlat', r);
}

/** The yard round all the buildings, clear of the decks. `doors`: x of each front door. */
export function yard(b: SampleBuilder, o: OutdoorOptions, home: Rect, doors: readonly number[]) {
  const g = b.lvl(0);
  const has = (k: YardItem) => o.yard.includes(k);
  const decked = Object.values(b.d.entities).flatMap((e) =>
    e.kind === 'outdoor' && e.levelId === g && e.type in DECK_KINDS ? [{ minX: e.cx - e.widthMm / 2, maxX: e.cx + e.widthMm / 2, minY: e.cy - e.depthMm / 2, maxY: e.cy + e.depthMm / 2 }] : [],
  );
  const all = [home, ...decked];
  const west = Math.min(...all.map((r) => r.minX));
  const east = Math.max(...all.map((r) => r.maxX));
  const deckFront = Math.min(...all.map((r) => r.minY));
  const back = Math.max(home.maxY, ...decked.map((r) => r.maxY - 2000));
  // beds stand beside a small porch, and before a large one
  const beside = (x1: number, x2: number) => !decked.some((r) => hits(r, { minX: x1, maxX: x2, minY: home.minY - 3200, maxY: home.minY }));
  const bedY = (x1: number, x2: number) => (beside(x1, x2) ? home.minY : deckFront) - 1200;
  const bed = (x1: number) => b.outdoor(g, 'gardenBed', { minX: x1, maxX: x1 + 3048, minY: bedY(x1, x1 + 3048) - 1220, maxY: bedY(x1, x1 + 3048) });
  doors.forEach((x, i) => {
    const step = Math.min(home.minY, ...decked.filter((r) => r.minX < x && r.maxX > x && r.minY < home.minY).map((r) => r.minY));
    if (has('walkway')) b.outdoor(g, 'walkway', { minX: x - 533, maxX: x + 533, minY: deckFront - 5952, maxY: step });
    if (has('lights')) for (const dx of [-1050, 745]) b.outdoor(g, 'postLight', { minX: x + dx, maxX: x + dx + 305, minY: deckFront - 3152, maxY: deckFront - 2847 });
    if (has('beds')) bed(x + 2300);
    if (has('beds') && i === 0) bed(x - 5900);
  });
  if (has('trees')) {
    const x = doors[0]! - 2600;
    b.outdoor(g, 'shrub', { minX: x, maxX: x + 1219, minY: deckFront - 4600, maxY: deckFront - 3381 });
    b.outdoor(g, 'treeShade', { minX: west - 7500, maxX: west - 1404, minY: deckFront - 8281, maxY: deckFront - 2185 });
    b.outdoor(g, 'treeConifer', { minX: east + 1500, maxX: east + 4548, minY: Math.max(home.maxY - 3000, home.minY + 1200), maxY: Math.max(home.maxY - 3000, home.minY + 1200) + 3048 });
  }
  // beyond the last planting bed of a short home
  const drive = Math.max(east + 1200, has('beds') ? Math.max(...doors) + 5648 : -Infinity);
  if (has('driveway')) b.outdoor(g, 'driveway', { minX: drive, maxX: drive + 3658, minY: home.minY - 10781, maxY: home.minY - 781 });
  if (o.fence !== 'none') b.outdoor(g, o.fence === 'privacy' ? 'fencePrivacy' : 'fencePicket', { minX: west - 8000, maxX: east + 8000, minY: back + 6000, maxY: back + 6152 });
}

/** Decks, porches and patios of a design as built, for the wizard's plan: kind and size along and out from the wall, mm. */
export function builtDecks(d: Design): { kind: DeckKind; widthMm: number; depthMm: number }[] {
  const g = d.levels[0]!.id;
  return Object.values(d.entities)
    .filter((e): e is OutdoorEntity => e.kind === 'outdoor' && e.levelId === g && e.type in DECK_KINDS)
    .map((e) => ({ kind: e.type as DeckKind, widthMm: Math.max(e.widthMm, e.depthMm), depthMm: Math.min(e.widthMm, e.depthMm) }));
}
