/**
 * Details of the walls, floor edge and ceiling, drawn from the layers of the insulation design (owner's brief 2026-12-30,
 * section 3). Every thickness shown is one that is entered; every hold is the one chosen. What is not known is written
 * on the drawing instead of being filled in with something usual.
 */
import {
  FACE_SIDES, HELD_KINDS, HOLD_LABELS, INSULATING_KINDS, JOINT_LABELS, SUPPORT_ITEMS, SUPPORT_LABELS, splitAtSteel, systemFor, systemForSide,
  type Design, type InsulationLayer, type InsulationSystem, type JointKind, type SurfaceClass,
} from '@contain3r/model/v4';
import { CONTROLS, CONTROL_LABELS, DRAIN_OD_MM, applicableLayers, assemblySchedule, backingPlaces, boardSeams, controlLayers, reachPlaces, insulationSurvey, layerName } from '@contain3r/engine';
import type { DrawingScale, Part, Prim } from '@contain3r/render2d';
import { serviceNotes } from './checks/service-space.js';
import type { Cell, Section } from './doc.js';
import { INK, line, text } from './sheetparts.js';

const NOTICE = 'Details for discussion, not for construction. Supports, fixings, fire and moisture have to be designed and approved.';
export const detailNotice = (d: Design) => `${NOTICE} ${d.weatherproofing?.wallProfile ? `Corrugation is drawn from the profile entered (${d.weatherproofing.wallProfile.source}).` : 'Corrugation is drawn at a typical size: measure the container.'}`;
export const DETAIL_SCALES: Readonly<Record<'imperial' | 'metric', readonly DrawingScale[]>> = {
  imperial: [{ ratio: 4, label: '3" = 1\'-0"' }, { ratio: 8, label: '1 1/2" = 1\'-0"' }, { ratio: 12, label: '1" = 1\'-0"' }],
  metric: [{ ratio: 5, label: '1:5' }, { ratio: 10, label: '1:10' }],
};
/** typical side wall of a container, for the drawing only */
const TYPICAL_RIB = { pitch: 278, crest: 72, slope: 69, depth: 36 };
type Rib = typeof TYPICAL_RIB;
/** the profile entered under Weatherproofing; `crest` is the flat toward the room */
const ribOf = (d: Design): Rib => {
  const p = d.weatherproofing?.wallProfile;
  return p ? { pitch: p.pitchMm, crest: p.innerFlatMm, slope: (p.pitchMm - p.outerFlatMm - p.innerFlatMm) / 2, depth: p.depthMm } : TYPICAL_RIB;
};
/** a layer without a thickness is drawn this wide, dashed */
const THIN = 6;
const FILL: Readonly<Partial<Record<InsulationLayer['kind'], string>>> = {
  siding: '#e7d7bf', 'rigid-board': '#fde9c8', 'spray-foam-closed': '#fbe3b0', 'spray-foam-open': '#fbe3b0', batt: '#fde2e2',
  'service-cavity': '#ffffff', 'ventilated-cavity': '#ffffff', drywall: '#eeeeee', 'thermal-barrier': '#eeeeee',
};
/** a design from before the holds could be chosen: its quantities count these screws */
const SCREWED = 'screwed into the container steel, as its quantities count it';
const WOOD = '#e2c799';
const STEEL_GREY = '#6b7280';
const OPEN = '#b45309';

interface Strip {
  layer: InsulationLayer | null;
  /** from the innermost face of the steel into the room, mm; outside is negative */
  from: number;
  to: number;
  words: string;
}
export interface DetailDef {
  id: string;
  title: string;
  /** what nobody has decided or documented, for this detail */
  open: string[];
  part: Part;
}

function strips(s: InsulationSystem, surface: SurfaceClass, len: (mm: number) => string, RIB: Rib): Strip[] {
  const { outside, inside } = applicableLayers(s, surface);
  const word = (l: InsulationLayer) => `${layerName(l)}, ${l.thicknessMm ? len(l.thicknessMm) : 'thickness not entered'}${HELD_KINDS.has(l.kind) && !(l.kind === 'service-cavity' && l.framing === 'none') ? `; ${l.held ? l.held === 'framing' && l.kind === 'service-cavity' ? 'on a second frame, not designed' : HOLD_LABELS[l.held].toLowerCase() : l.kind === 'service-cavity' ? SCREWED : 'how it is held is not decided'}` : ''}`;
  const out: Strip[] = [];
  let at = -RIB.depth;
  for (const l of [...outside].reverse()) {
    const t = l.thicknessMm || THIN;
    out.unshift({ layer: l, from: at - t, to: at, words: word(l) });
    at -= t;
  }
  out.push({ layer: null, from: -RIB.depth, to: 0, words: 'Container steel, corrugated' });
  at = 0;
  for (const l of inside) {
    const t = l.thicknessMm || THIN;
    out.push({ layer: l, from: at, to: at + t, words: word(l) });
    at += t;
  }
  return out;
}
const openLayer = (l: InsulationLayer): string[] => {
  if (!HELD_KINDS.has(l.kind) || (l.kind === 'service-cavity' && l.framing === 'none')) return l.thicknessMm ? [] : [`thickness of: ${layerName(l).toLowerCase()}`];
  if (!l.held && l.kind === 'service-cavity') return [`${layerName(l).toLowerCase()} is ${SCREWED}`];
  if (!l.held) return [`how it is held: ${layerName(l).toLowerCase()}`];
  if (l.held === 'shell-fastened' || l.held === 'shell-bonded') return [`${layerName(l).toLowerCase()} is ${HOLD_LABELS[l.held].toLowerCase()}`];
  const no = SUPPORT_ITEMS.filter((x) => !l.support?.[x]);
  return no.length ? [no.length === SUPPORT_ITEMS.length ? `support of ${layerName(l).toLowerCase()}: nothing is documented` : `support of ${layerName(l).toLowerCase()}: ${no.map((x) => SUPPORT_LABELS[x].toLowerCase()).join(', ')}`] : [];
};
const openOf = (s: InsulationSystem, surface: SurfaceClass): string[] => {
  const { outside, inside } = applicableLayers(s, surface);
  return [...new Set([...outside, ...inside].flatMap(openLayer))];
};

/** `flip`: depth runs up the sheet instead of across it (ceilings) */
type Place = (depth: number, along: number) => { x: number; y: number };
const poly = (pts: readonly { x: number; y: number }[], fill?: string, dash?: number[], w = 0.18, closed = true): Prim => ({ t: 'poly', pts: [...pts], closed, w, stroke: INK, ...(fill ? { fill } : {}), ...(dash ? { dash } : {}) });
const quad = (P: Place, d0: number, d1: number, a0: number, a1: number, fill?: string, dash?: number[], w?: number) => poly([P(d0, a0), P(d1, a0), P(d1, a1), P(d0, a1)], fill, dash, w);
const layerQuad = (P: Place, s: Strip, a0: number, a1: number): Prim => quad(P, s.from, s.to, a0, a1, FILL[s.layer!.kind] ?? '#f9fafb', s.layer!.thicknessMm ? undefined : [1, 1]);
/** the corrugated sheet cut across its ribs */
function ribsOf(RIB: Rib, P: Place, a0: number, a1: number): Prim {
  const pts: { x: number; y: number }[] = [];
  const at = (a: number) => {
    const t = ((a % RIB.pitch) + RIB.pitch) % RIB.pitch;
    const depth = t < RIB.crest ? 0 : t < RIB.crest + RIB.slope ? ((t - RIB.crest) / RIB.slope) * RIB.depth : t < RIB.pitch - RIB.slope ? RIB.depth : ((RIB.pitch - t) / RIB.slope) * RIB.depth;
    return P(-depth, a);
  };
  const stops = [a0, a1];
  for (let n = Math.floor(a0 / RIB.pitch); n * RIB.pitch <= a1; n++) for (const t of [0, RIB.crest, RIB.crest + RIB.slope, RIB.pitch - RIB.slope]) stops.push(n * RIB.pitch + t);
  for (const a of [...new Set(stops)].filter((x) => x >= a0 && x <= a1).sort((x, y) => x - y)) pts.push(at(a));
  return { t: 'poly', pts, closed: false, w: 0.6, stroke: STEEL_GREY };
}
/** one line of words for each layer, on rows above the drawing, each led to its layer */
function callouts(list: readonly { x: number; words: string; warn?: boolean }[], top: number, L: number): Prim[] {
  const row = 3.3 * L;
  return [...list].sort((a, b) => a.x - b.x).flatMap((c, i, all) => {
    const y = top - (all.length - i) * row;
    return [line(c.x, top + 0.6, c.x, y, 0.1), line(c.x, y, c.x + 1.5, y, 0.1), text(c.x + 2, y + 0.7 * L, c.words, 2 * L, 'start', false, c.warn ? OPEN : undefined)];
  });
}
/** a size across the layers, below the drawing */
const across = (x0: number, x1: number, y: number, words: string, L: number): Prim[] => [
  line(x0, y, x1, y, 0.13), line(x0, y - 1, x0, y + 1, 0.13), line(x1, y - 1, x1, y + 1, 0.13), text((x0 + x1) / 2, y + 3 * L, words, 2 * L),
];
const title = (s: string, x: number, y: number, L: number): Prim => text(x, y, s, 2.8 * L, 'start', true);
const mid = (s: Strip) => (s.from + s.to) / 2;
const undecided = (s: Strip) => !!s.layer && (!s.layer.thicknessMm || openLayer(s.layer).length > 0);

/** Every detail this design can show; none without an insulation design. */
export function wallDetails(d: Design, len: (mm: number) => string): DetailDef[] {
  const ins = d.insulation;
  if (!ins) return [];
  const { containers } = insulationSurvey(d);
  const own = containers.filter((c) => c.conditioned);
  const first = own[0];
  if (!first) return [];
  const RIB = ribOf(d);
  const ribs = (P: Place, a0: number, a1: number) => ribsOf(RIB, P, a0, a1);
  const wall = systemFor(ins, first.id, 'exterior-wall');
  if (!wall) return [];
  const W = strips(wall, 'exterior-wall', len, RIB);
  const roof = systemFor(ins, first.id, 'roof');
  const joint = own.find((c) => c.surfaces.sharedIn > 0);
  const shared = joint ? systemFor(ins, joint.id, 'shared-wall') : null;
  const out: DetailDef[] = [];
  const add = (id: string, name: string, open: string[], draw: (k: number, L: number) => Prim[]) => out.push({ id, title: name, open, part: { id, draw } });
  const inner = Math.max(...W.map((s) => s.to));
  // a size has only what is entered in it; a finish without a thickness is drawn, and named as extra
  const schedule = assemblySchedule(d);
  const mark = (s: InsulationSystem | null, surface: SurfaceClass) => {
    const m = s && schedule.find((b) => b.surface === surface && JSON.stringify(b.s.layers) === JSON.stringify(s.layers))?.mark;
    return m ? `: ${m}` : '';
  };
  const sized = (list: readonly Strip[]) => {
    const inside = list.filter((s) => s.from >= 0);
    const known = inside.filter((s) => s.layer?.thicknessMm);
    const mm = known.reduce((n, s) => n + s.layer!.thicknessMm!, 0);
    return { mm, to: Math.max(0, ...known.map((s) => s.to)), more: inside.length > known.length ? ' and the finish' : '' };
  };
  const w = sized(W);
  const M = mark(wall, 'exterior-wall');
  const outer = Math.min(...W.map((s) => s.from));
  const layers = (P: Place, list: readonly Strip[], a0: number, a1: number) => list.filter((s) => s.layer).map((s) => layerQuad(P, s, a0, a1));
  /** members of a cavity, cut across: 38 mm wide, at the spacing entered */
  const members = (P: Place, list: readonly Strip[], a0: number, a1: number) =>
    list.flatMap((s) => {
      if (s.layer?.kind !== 'service-cavity' || s.layer.framing === 'none') return [];
      const step = (s.layer.spacingIn ?? 16) * 25.4;
      const m: Prim[] = [];
      for (let a = a0 + 60; a < a1 - 38; a += step) m.push(quad(P, s.from, s.to, a, a + 38, s.layer.framing?.startsWith('wood') ? WOOD : '#d1d5db'));
      return m;
    });
  const labels = (list: readonly Strip[], X: (v: number) => number, top: number, L: number) => callouts(list.map((s) => ({ x: X(mid(s)), words: s.words, warn: undecided(s) })), top, L);
  const base = openOf(wall, 'exterior-wall');
  const spaced = (list: readonly Strip[]) => list.some((s) => s.layer?.kind === 'service-cavity' && s.layer.framing !== 'none' && !s.layer.spacingIn);

  // what the table of water, air, vapor and warmth leaves open where the steel is opened or ends
  const control = controlLayers(d)?.rows ?? [];
  const at = (k: JointKind) => control.find((r) => r.place === JOINT_LABELS[k]);
  const openAt = (k: JointKind, where: string) => {
    const r = at(k);
    return r ? CONTROLS.filter((c) => r[c].state === 'gap' || r[c].state === 'open').map((c) => `${CONTROL_LABELS[c].toLowerCase()} at the ${where}: ${r[c].text}`) : [];
  };
  const sealWords = (k: JointKind, where: string) => {
    const r = at(k);
    return r?.water.state === 'entered' ? { words: `${where}: ${r.water.text}`, warn: false } : { words: `${where}: not chosen`, warn: true };
  };

  add('plan', 'Wall, seen from above, through rib and valley', [...base, ...(spaced(W) ? ['spacing of the framing, drawn at 16 in'] : [])], (k, L) => {
    const P: Place = (v, a) => ({ x: v * k, y: a * k });
    const y1 = 560 * k;
    return [...layers(P, W, 0, 560), ribs(P, 0, 560), ...members(P, W, 0, 560), ...labels(W, (v) => v * k, 0, L), ...across(0, w.to * k, y1 + 4 * L, `${len(w.mm)}${w.more} inside the steel`, L), title(`Rib and valley, from above${M}`, outer * k, y1 + 13 * L, L)];
  });
  add('base', 'Foot of the wall at the floor', [...base, 'how far the board stays above the floor', 'seal between wall, floor and steel', 'floor finish and its thickness'], (k, L) => {
    const P: Place = (v, a) => ({ x: v * k, y: a * k });
    const H = 330;
    return [
      ...layers(P, W, 0, H), quad(P, -RIB.depth, 0, 0, H, '#e5e7eb'),
      quad(P, -RIB.depth, 0, H, H + 170, '#9ca3af'), quad(P, 0, inner + 260, H, H + 28, WOOD), quad(P, 40, 85, H + 28, H + 150, '#d1d5db'),
      ...labels(W, (v) => v * k, 0, L),
      text((inner + 268) * k, (H + 14) * k + 0.7 * L, 'Container floor: measure it', 1.8 * L, 'start'), text((inner + 10) * k, (H - 12) * k, 'Gap under the board: not decided', 1.8 * L, 'start', false, OPEN),
      title(`Foot of the wall${M}`, outer * k, (H + 170) * k + 6 * L, L),
    ];
  });
  if (roof) {
    const R = strips(roof, 'roof', len, RIB);
    const deep = Math.max(...R.map((s) => s.to));
    const up = Math.min(...R.map((s) => s.from));
    const c = sized(R);
    const MR = mark(roof, 'roof');
    add('head', 'Top of the wall at the ceiling', [...base, ...openOf(roof, 'roof'), 'gap at the top that lets the steel move', 'which of wall and ceiling carries the edge of the board'], (k, L) => {
      const P: Place = (v, a) => ({ x: v * k, y: a * k });
      const C: Place = (v, a) => ({ x: a * k, y: v * k });
      return [
        ...layers(P, W.filter((s) => s.from >= 0), deep, deep + 330), ...layers(P, W.filter((s) => s.to < 0), 0, deep + 330), quad(P, -RIB.depth, 0, 0, deep + 330, '#e5e7eb'),
        ...layers(C, R, 0, inner + 330), quad(C, -20, 0, -RIB.depth, inner + 330, '#e5e7eb'),
        ...across(0, w.to * k, (deep + 330) * k + 4 * L, `${len(w.mm)}${w.more}`, L),
        line((inner + 200) * k, 0, (inner + 200) * k, c.to * k, 0.13), text((inner + 206) * k, (deep + 14) * k + 1.5 * L, `${len(c.mm)}${c.more}`, 2 * L, 'start'),
        title(`Top of the wall${M}${MR.replace(':', ' and')}`, outer * k, (deep + 330) * k + 13 * L, L),
      ];
    });
    add('ceiling', 'Ceiling under the roof', [...openOf(roof, 'roof'), 'span and carrying frame of the ceiling: a ceiling is not hung on glue alone'], (k, L) => {
      const C: Place = (v, a) => ({ x: a * k, y: v * k });
      const right = 560 * k;
      const row = 3.4 * L;
      const mids = R.map((s) => ({ y: mid(s) * k, words: s.words, warn: undecided(s) }));
      const from = (up + deep) * k / 2 - ((mids.length - 1) * row) / 2;
      return [
        ...layers(C, R, 0, 560), quad(C, -20, 0, 0, 560, '#e5e7eb'), ...members(C, R, 0, 560),
        ...mids.flatMap((m, i) => [line(right, m.y, right + 7, from + i * row, 0.1), text(right + 8, from + i * row + 0.7 * L, m.words, 2 * L, 'start', false, m.warn ? OPEN : undefined)]),
        title(`Ceiling, ${len(c.mm)}${c.more} below the steel${MR}`, 0, Math.max(deep * k, from + mids.length * row) + 7 * L, L),
      ];
    });
  }
  add('corner', 'Corner of two outside walls, from above', [...base, 'how the two linings meet at the corner', 'corner post: insulation where it is thicker than the wall'], (k, L) => {
    const A: Place = (v, a) => ({ x: v * k, y: a * k });
    const B: Place = (v, a) => ({ x: a * k, y: v * k });
    const E = inner + 300;
    return [
      ...W.filter((s) => s.layer).flatMap((s) => [quad(A, s.from, s.to, s.from, E, FILL[s.layer!.kind] ?? '#f9fafb'), quad(B, s.from, s.to, s.from, E, FILL[s.layer!.kind] ?? '#f9fafb')]),
      quad(A, -RIB.depth, 0, 120, E, '#e5e7eb'), quad(B, -RIB.depth, 0, 120, E, '#e5e7eb'), quad(A, -RIB.depth, 120, -RIB.depth, 120, '#9ca3af'),
      text(42 * k, 46 * k, 'Post', 1.8 * L), title(`Outside corner, from above${M}`, outer * k, E * k + 7 * L, L),
    ];
  });
  add('opening', 'Edge of a window or door, from above', [...base, ...(at('window') ? [] : openAt('door', 'door')), 'frame, rough opening and flashing of the product chosen', 'steel frame round the cut, from the engineer', 'what holds the edge of the board at the opening'], (k, L) => {
    const P: Place = (v, a) => ({ x: v * k, y: a * k });
    return [
      ...layers(P, W, 0, 260), ribs(P, 0, 260), quad(P, -RIB.depth, 40, 210, 260, '#9ca3af'), quad(P, -45, 45, 275, 335, '#dbeafe'), quad(P, outer, inner, 262, 273, undefined, [1, 1]),
      ...labels(W, (v) => v * k, 0, L), text((Math.max(inner, 45) + 8) * k, 310 * k, 'Window or door frame', 1.8 * L, 'start'), text((Math.max(inner, 45) + 8) * k, 270 * k, 'Seal and flashing: not chosen', 1.8 * L, 'start', false, OPEN),
      title(`Edge of an opening, from above${M}`, outer * k, 335 * k + 7 * L, L),
    ];
  });
  if (at('window'))
    add('sill', 'Window, top and bottom, from the side', [...base, ...openAt('window', 'window'), 'frame, rough opening and slope of the sill of the window chosen', 'steel frame round the cut, from the engineer'], (k, L) => {
      const P: Place = (v, a) => ({ x: v * k, y: a * k });
      const X = Math.max(inner, 45) + 8;
      const seal = sealWords('window', 'Seal and flashing');
      const note = (a: number, words: string, warn: boolean) => text(X * k, a * k, words, 1.8 * L, 'start', false, warn ? OPEN : undefined);
      return [
        ...layers(P, W, 0, 170), quad(P, -RIB.depth, 0, 0, 170, '#e5e7eb'), quad(P, -RIB.depth, 40, 120, 170, '#9ca3af'), quad(P, outer, inner, 172, 183, undefined, [1, 1]),
        quad(P, -45, 45, 185, 235, '#dbeafe'), quad(P, -6, 6, 235, 345, '#eff6ff', [2, 1]), quad(P, -45, 45, 345, 395, '#dbeafe'),
        quad(P, outer, inner, 397, 408, undefined, [1, 1]), ...layers(P, W, 410, 580), quad(P, -RIB.depth, 0, 410, 580, '#e5e7eb'), quad(P, -RIB.depth, 40, 410, 460, '#9ca3af'),
        ...labels(W, (v) => v * k, 0, L),
        note(180, seal.words, seal.warn), note(215, 'Window frame', false), note(375, 'Window frame', false), note(405, 'Water at the sill has to run outward: slope and pan not designed', true),
        title(`Window, top and bottom${M}`, outer * k, 580 * k + 7 * L, L),
      ];
    });
  {
    // rails of a container are drawn at a typical size: 60 mm square on top, 160 mm high below
    const roofed = roof ? strips(roof, 'roof', len, RIB) : [];
    const top = Math.min(0, ...roofed.map((s) => s.from));
    const below = Math.max(0, ...roofed.map((s) => s.to));
    const covers = applicableLayers(wall, 'exterior-wall').outside.some((l) => INSULATING_KINDS.has(l.kind));
    const wallRow = control.find((r) => r.mark && M.endsWith(r.mark));
    add('rails', 'Rails at the roof and at the floor, from the side', [
      ...base, ...openAt('roof-intersection', 'edge of the roof'), ...openAt('floor-intersection', 'floor'),
      ...(wallRow && wallRow.vapor.state !== 'entered' ? [`vapor in the wall: ${wallRow.vapor.text}`] : []),
      covers ? 'how the insulation outside the wall meets that of the roof and ends below the floor' : 'what insulates the rails: they are steel from outside to inside', 'coating of the rails, and how it is looked at later behind the layers',
    ], (k, L) => {
      const P: Place = (v, a) => ({ x: v * k, y: a * k });
      const C: Place = (v, a) => ({ x: a * k, y: v * k });
      const X = Math.max(inner, 30) + 230;
      const note = (a: number, words: string, warn: boolean) => text(X * k + 2, a * k, words, 1.8 * L, 'start', false, warn ? OPEN : undefined);
      const r = sealWords('roof-intersection', 'Edge of the roof');
      const f = sealWords('floor-intersection', 'Wall at the floor');
      const y0 = Math.max(below, 60);
      return [
        ...layers(C, roofed, 30, X - 20), quad(C, 0, 6, 30, X - 20, '#e5e7eb'),
        ...layers(P, W.filter((s) => s.to <= 0), 0, 560), ...layers(P, W.filter((s) => s.from >= 0), y0, 382), quad(P, -RIB.depth, 0, 60, 390, '#e5e7eb'),
        quad(P, -RIB.depth, 60 - RIB.depth, 0, 60, '#9ca3af'), quad(P, -RIB.depth, 12, 390, 550, '#9ca3af'), quad(P, 12, X - 20, 390, 418, WOOD),
        ...labels(W, (v) => v * k, top * k, L),
        note(20, 'Top rail: typical size', false), note(50, r.words, r.warn), note(375, f.words, f.warn), note(408, 'Container floor', false), note(470, 'Bottom rail: typical size', false),
        note(500, covers ? 'End of the outside insulation: not decided' : 'No insulation outside: the rail is cold inside too', true),
        title(`Rails at roof and floor${M}`, outer * k, 560 * k + 7 * L, L),
      ];
    });
  }
  if (shared) {
    const S = strips(shared, 'shared-wall', len, RIB);
    const deep = Math.max(...S.map((s) => s.to));
    const j = sized(S);
    add('joint', 'Joint of two containers, from above', [...openOf(shared, 'shared-wall'), 'gap between the containers as set, and how it moves', 'cover and seal of the joint from outside'], (k, L) => {
      const R: Place = (v, a) => ({ x: (v + RIB.depth) * k, y: a * k });
      const Q: Place = (v, a) => ({ x: -(v + RIB.depth) * k, y: a * k });
      return [...layers(R, S, 0, 420), ...layers(Q, S, 0, 420), ribs(R, 0, 420), ribs(Q, 0, 420), ...members(R, S, 0, 420), ...members(Q, S, 0, 420), ...labels(S, (v) => (v + RIB.depth) * k, 0, L), ...across(RIB.depth * k, (j.to + RIB.depth) * k, 420 * k + 4 * L, `${len(j.mm)}${j.more} on each side`, L), title(`Two containers side by side${mark(shared, 'shared-wall')}`, -(deep + RIB.depth) * k, 420 * k + 13 * L, L)];
    });
  }
  const cavityOf = (list: readonly Strip[]) => list.find((s) => s.from >= 0 && s.layer?.kind === 'service-cavity' && s.layer.framing !== 'none');
  const hung = backingPlaces(d);
  const places = hung.filter((p) => p.under === 'wall' && p.why !== 'grab');
  if (places.length) {
    const room = cavityOf(W);
    add('backing', 'Behind a cabinet, screen or rail, from the side', [...base, `backing for ${places.filter((p) => !p.document).length} of ${places.length} things on walls`, ...(room ? [] : ['a cavity the backing could sit in'])], (k, L) => {
      const P: Place = (v, a) => ({ x: v * k, y: a * k });
      return [
        ...layers(P, W, 0, 420), quad(P, -RIB.depth, 0, 0, 420, '#e5e7eb'),
        ...(room ? [quad(P, Math.max(room.from, room.to - 18), room.to, 110, 310, WOOD, [1.5, 1])] : []),
        quad(P, inner, inner + 120, 130, 290, '#f3f4f6'), ...labels(W, (v) => v * k, 0, L),
        text((inner + 60) * k, 212 * k, 'Hung', 1.8 * L), text((inner + 8) * k, 330 * k, room ? 'Backing between the framing: not designed' : 'No room for backing in this wall', 1.8 * L, 'start', false, OPEN),
        title(`Behind something heavy${M}`, outer * k, 420 * k + 7 * L, L),
      ];
    });
  }
  // the wall a drain runs in: the deepest one there is
  let wet: { s: InsulationSystem; surface: SurfaceClass; deep: number } | null = null;
  for (const c of own) for (const side of FACE_SIDES) for (const k of ['exterior-wall', 'shared-wall'] as const) {
    if (!ins.faces?.[c.id]?.[side] || !schedule.some((b) => b.own && b.surface === k && b.at.some((x) => x.containerId === c.id && x.side === side))) continue;
    const s = systemForSide(ins, c.id, side, k);
    const deep = splitAtSteel(s?.layers ?? []).inside.filter((l) => l.kind === 'service-cavity').reduce((n, l) => n + (l.thicknessMm ?? 0), 0);
    if (s && (!wet || deep > wet.deep)) wet = { s, surface: k, deep };
  }
  const V = strips(wet?.s ?? wall, wet?.surface ?? 'exterior-wall', len, RIB);
  const wetMark = mark(wet?.s ?? wall, wet?.surface ?? 'exterior-wall');
  const room = cavityOf(V);
  const od = DRAIN_OD_MM['1.5']!;
  const clear = room ? room.to - room.from : 0;
  const face = Math.max(...V.map((s) => s.to));
  add('wet', 'Wall behind a sink or shower, from above', [
    ...openOf(wet?.s ?? wall, wet?.surface ?? 'exterior-wall'), 'backing board for wet places, and the waterproofing that goes with it', 'a panel that opens, where a joint of the pipe has to be reached',
    ...(clear < od ? [`a 1 1/2 in drain is ${len(od)} across and the wall has ${len(clear)}: it does not fit`] : ['fittings, slope and vent of the drain in this depth']),
  ], (k, L) => {
    const P: Place = (v, a) => ({ x: v * k, y: a * k });
    const c = { v: (room ? (room.from + room.to) / 2 : od / 2), a: 230 };
    return [
      ...layers(P, V, 0, 420), ribs(P, 0, 420), ...members(P, V, 0, 420),
      poly(Array.from({ length: 28 }, (_, i) => P(c.v + (Math.cos((i * Math.PI) / 14) * od) / 2, c.a + (Math.sin((i * Math.PI) / 14) * od) / 2)), clear < od ? '#fecaca' : '#ffffff', undefined, 0.3),
      quad(P, face, face + 10, 0, 420, '#bae6fd', [1, 1]), ...labels(V, (v) => v * k, 0, L),
      text((face + 18) * k, 120 * k, 'Waterproofing and tile: not chosen', 1.8 * L, 'start', false, OPEN),
      text((face + 18) * k, (c.a + 5) * k, clear < od ? `Drain ${len(od)}: does not fit in ${len(clear)}` : `Drain ${len(od)} in ${len(clear)}`, 1.8 * L, 'start', false, clear < od ? '#b91c1c' : undefined),
      title(`Behind a sink or shower, from above${wetMark}`, Math.min(...V.map((s) => s.from)) * k, 420 * k + 7 * L, L),
    ];
  });
  return out;
}

/** The list beside the details: what is open in each, and what hangs on the walls and ceilings. */
export function detailSections(d: Design, defs: readonly DetailDef[], heading: string, levelName: (id: string) => string, hostName: (id: string) => string): Section[] {
  const places = backingPlaces(d);
  const seams = boardSeams(d);
  const reach = reachPlaces(d);
  const notes = defs.length ? serviceNotes(d) : [];
  const rows = (list: typeof places): Cell[][] => list.map((p) => [p.label, levelName(p.levelId), p.under === 'ceiling' ? 'ceiling' : p.hostId ? hostName(p.hostId) : 'no wall', p.document ?? 'open', p.text]);
  // what is open for the wall itself is written once, not again for every detail of that wall
  const said = new Set<string>();
  const opens = defs.map((x) => {
    const fresh = x.open.filter((o) => !said.has(o));
    const again = fresh.length < x.open.length;
    for (const o of fresh) said.add(o);
    return [x.title, [...fresh, ...(again ? ['and what is open above for the same layers'] : [])].join('; ')];
  });
  const c = (key: string, label: string, width: number) => ({ key, label, width, kind: 'text' as const });
  return [
    {
      heading, pageBreak: true,
      paragraphs: [
        detailNotice(d),
        ...(defs.length ? ['Orange words on the drawings are decisions nobody has made or documented. Nothing usual has been put in their place.'] : ['No details are drawn: no insulation is designed, so the layers of the walls are not known.']),
        'Not given here, because they belong to the tested or published assembly that is chosen: direction and staggering of the boards, spacing and length of their screws, movement joints, and what is needed for fire.',
      ],
      ...(defs.length ? { table: { columns: [c('d', 'Detail', 28), c('o', 'Still open', 72)], rows: opens } } : {}),
    },
    ...(places.length
      ? [{ heading: 'What needs something solid behind it', level: 2 as const, paragraphs: ['Gypsum board carries none of these by itself. Backing has to be in place, and looked at, before the board is closed.'], table: { columns: [c('w', 'What', 22), c('l', 'Floor', 10), c('h', 'On', 10), c('b', 'Backing', 14), c('t', 'What it needs', 44)], rows: rows(places) } }]
      : []),
    ...(seams.length || reach.length || notes.length
      ? [{
          heading: 'Before the walls are closed', level: 2 as const,
          paragraphs: [...seams.map((x) => x.text), ...notes, ...(reach.length ? ['Each of these needs a panel that opens, or another way to reach it. None is drawn.'] : [])],
          ...(reach.length ? { table: { columns: [c('m', 'Mark', 8), c('f', 'Fixture', 28), c('l', 'Floor', 14), c('w', 'What has to be reached', 50)], rows: reach.map((x): Cell[] => [x.mark, x.label, levelName(x.levelId), x.what]) } } : {}),
        }]
      : []),
  ];
}
