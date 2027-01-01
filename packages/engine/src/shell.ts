/**
 * What is fastened to the container, layer by layer (owner's brief 2026-12-30, sections 1 and 2).
 *
 * The rule for new designs: nothing is drilled, screwed, pinned, welded or glued to the steel to hold a
 * finish. This file says of every layer of every system in use how it is held and whether that is known:
 *
 * - failed: it goes into the steel or hangs on glue, without a reviewed exception or an approval; or the
 *   tip of a screw reaches the steel.
 * - unverified: it spares the steel, but part of what holds it is not documented; or nobody has said how
 *   it is held.
 * - verified: every part of its support names where it is documented. That is a record of what was entered,
 *   not a calculation made here and not an engineer's approval.
 * - not-applicable: paint and layers that rest between others.
 *
 * It reads the design and changes nothing. Openings and steel cut out of the walls are counted elsewhere.
 */
import {
  attachmentRule,
  HOLD_LABELS,
  SUPPORT_LABELS,
  SURFACE_CLASSES,
  SURFACE_LABELS,
  WALL_SURFACES,
  freeOfShell,
  systemFor,
  systemForSide,
  type AttachmentRule,
  type AttachmentTrade,
  type Design,
  type FaceSide,
  type InsulationDesign,
  type InsulationLayer,
  type InsulationSystem,
  type LayerHold,
  type ShellException,
  type SupportItem,
  type SurfaceClass,
} from '@contain3r/model/v4';
import { sideNames } from '@contain3r/geometry';
import { applicableLayers, insulationSurvey, layerName } from './insulation.js';

export type ShellState = 'verified' | 'failed' | 'unverified' | 'not-applicable';
export interface ShellAttachment {
  systemId: string;
  system: string;
  layerId: string;
  layer: string;
  surfaces: SurfaceClass[];
  /** whose work it is, by where it is used */
  trades: AttachmentTrade[];
  /** null: nobody has said */
  held: LayerHold | null;
  /** the same in words, also where another layer carries it */
  how: string;
  state: ShellState;
  /** what is wrong or missing, in one sentence; empty when verified or not applicable */
  text: string;
  /** parts of the support without a document */
  missing: SupportItem[];
  /** the tips of its screws reach the steel */
  tips?: boolean;
  exceptionId?: string;
}
/** It goes into the steel, or hangs on glue, whatever the policy of the project says of that. */
export const atSteel = (a: Pick<ShellAttachment, 'held' | 'state' | 'tips'>): boolean => a.state === 'failed' || a.held === 'shell-fastened' || !!a.tips;
export interface ShellSurvey {
  attachments: ShellAttachment[];
  /** the worst of them; not-applicable without any */
  state: ShellState;
  counts: Record<ShellState, number>;
}

/** clearance kept between the tip of a screw and the steel: boards and members are never exactly as drawn */
export const TIP_TOLERANCE_MM = 3;

const INSULATING: ReadonlySet<InsulationLayer['kind']> = new Set(['rigid-board', 'spray-foam-closed', 'spray-foam-open', 'batt', 'vapor-retarder', 'air-water-barrier']);
/** whose work a layer is, for the policy of the project */
export function layerTrade(l: InsulationLayer, surface: SurfaceClass, outside: boolean): AttachmentTrade {
  if (INSULATING.has(l.kind)) return 'insulation';
  if (outside) return surface === 'roof' ? 'roofing' : l.kind === 'ventilated-cavity' || l.kind === 'service-cavity' ? 'exterior-framing' : 'siding';
  if (surface === 'floor' || surface === 'floor-shared') return 'flooring';
  if (!WALL_SURFACES.has(surface)) return 'ceilings';
  return l.kind === 'service-cavity' ? 'interior-framing' : 'finishes';
}

const RESTS: ReadonlySet<InsulationLayer['kind']> = new Set(['interior-finish', 'exterior-coating', 'container-steel', 'air-water-barrier', 'vapor-retarder', 'spray-foam-closed', 'spray-foam-open', 'batt']);
const OVERHEAD: ReadonlySet<SurfaceClass> = new Set(['roof', 'ceiling-shared', 'floor']);

/** what the support of a layer has to show, by where it is */
export function supportItems(held: LayerHold, wall: boolean, outside: boolean): SupportItem[] {
  if (held === 'shell-bonded') return ['bond', 'movement'];
  if (held === 'clamped') return ['base', 'lateral', 'movement'];
  if (outside) return ['base', 'head', 'lateral', 'movement'];
  return wall ? ['base', 'head', 'corners', 'lateral', 'span', 'movement'] : ['base', 'lateral', 'span', 'movement'];
}
const listed = (xs: readonly SupportItem[]) => xs.map((x) => SUPPORT_LABELS[x]).join('; ');

/** what an exception still lacks; empty = complete and reviewed */
export const exceptionGaps = (e: ShellException): string[] => [...(e.sealing ? [] : ['how it is sealed']), ...(e.corrosion ? [] : ['protection against corrosion']), ...(e.reviewedBy ? [] : ['a review'])];

/**
 * How far the tip of a screw stays from the steel, mm: negative = it reaches it. `behindMm` is all that lies
 * between the back of the screwed layer and the innermost steel, the ribs and not the valleys.
 */
export const tipClearanceMm = (screwMm: number, throughMm: number, behindMm: number): number => behindMm - (screwMm - throughMm) - TIP_TOLERANCE_MM;

function judge(d: InsulationDesign, s: InsulationSystem, l: InsulationLayer, surface: SurfaceClass, side: readonly InsulationLayer[], outside: boolean, rule: AttachmentRule): Pick<ShellAttachment, 'held' | 'state' | 'text' | 'missing' | 'tips' | 'exceptionId'> & { how?: string } {
  const at = side.indexOf(l);
  const wall = WALL_SURFACES.has(surface);
  const none = { missing: [] as SupportItem[] };
  const carried = { held: l.held ?? null, how: 'screwed to the framing behind it', ...none };
  const rests = { held: null, how: 'carried by the layers beside it', state: 'not-applicable' as const, text: '', ...none };
  if (RESTS.has(l.kind) && !l.held) return rests;
  // a board inside is screwed to the framing behind it: what counts is where its screws end
  const framing = !outside ? side.slice(0, at).filter((x) => x.kind === 'service-cavity' && x.framing !== 'none').at(-1) : undefined;
  const board = l.kind === 'drywall' || l.kind === 'thermal-barrier' || l.kind === 'custom';
  if (board && !outside && framing && (!l.held || l.held === 'framing')) {
    if (l.screwMm === undefined) return { ...carried, state: 'unverified', text: 'The length of its screws is not entered, so it is not known whether their tips stay clear of the steel.' };
    const over = side.slice(side.indexOf(framing) + 1, at).reduce((n, x) => n + (x.thicknessMm ?? 0), 0);
    const clear = tipClearanceMm(l.screwMm, (l.thicknessMm ?? 0) + over, framing.thicknessMm ?? 0);
    return clear < 0
      ? { ...carried, state: rule === 'allowed' ? 'unverified' : 'failed', tips: true, text: `Its screws are ${Math.round(-clear)} mm too long: with ${TIP_TOLERANCE_MM} mm for tolerances their tips reach the ribs of the container.${rule === 'allowed' ? ' The policy allows holes, but these would be made by accident and not sealed.' : ''}` }
      : { ...carried, state: 'verified', text: '' };
  }
  const held = l.held ?? (l.kind === 'service-cavity' && (l.framing ?? 'wood-furring').endsWith('furring') ? 'shell-fastened' : null);
  if (l.kind === 'service-cavity' && l.framing === 'none') return rests;
  if (!held) return { held, state: 'unverified', text: 'Nobody has said what holds it: through the layers behind it, that would be the container steel.', ...none };
  if (held === 'shell-fastened') {
    const mine = Object.entries(d.shellExceptions ?? {}).find(([, e]) => e.systemId === s.id && e.layerId === l.id);
    if (rule === 'never') return { held, state: 'failed', text: `It is screwed into the container steel. The policy of this project allows no such hole${mine ? ', and the exception entered for it does not count' : ''}.`, ...(mine ? { exceptionId: mine[0] } : {}), ...none };
    if (!mine) return rule === 'allowed' ? { held, state: 'unverified', text: 'It is screwed into the container steel, which the policy of this project allows. How the holes are sealed and protected against corrosion is not documented.', ...none } : { held, state: 'failed', text: 'It is screwed into the container steel.', ...none };
    const gaps = exceptionGaps(mine[1]);
    return gaps.length ? { held, state: rule === 'allowed' ? 'unverified' : 'failed', text: `It is screwed into the container steel. The exception for it lacks ${gaps.join(', ')}.${rule === 'allowed' ? ' The policy of this project allows the screws.' : ''}`, exceptionId: mine[0], ...none } : { held, state: 'verified', text: '', exceptionId: mine[0], ...none };
  }
  const missing = supportItems(held, wall, outside).filter((x) => !l.support?.[x]?.trim());
  if (held === 'shell-bonded' && missing.includes('bond')) return { held, state: 'failed', text: `It hangs on glue alone${OVERHEAD.has(surface) ? ', overhead' : ''}, with no approval for this coating and load.`, missing };
  return missing.length ? { held, state: 'unverified', text: `Its support is not designed yet. Not documented: ${listed(missing)}.`, missing } : { held, state: 'verified', text: '', missing };
}

const howText = (j: { how?: string; held: LayerHold | null }): string => j.how ?? (j.held ? HOLD_LABELS[j.held].toLowerCase() : 'not decided');

const WALL_KINDS = [['exterior-wall', 'exterior'], ['courtyard-wall', 'courtyard'], ['shared-wall', 'shared'], ['unconditioned-wall', 'unconditioned']] as const;
const FLAT_AREAS = { roof: 'roofIn', 'ceiling-shared': 'ceilingSharedIn', floor: 'floorIn', 'floor-shared': 'floorSharedIn' } as const;
const RANK: Readonly<Record<ShellState, number>> = { failed: 3, unverified: 2, verified: 1, 'not-applicable': 0 };
interface Use {
  surface: SurfaceClass;
  s: InsulationSystem;
  /** this side has framing of its own */
  own: boolean;
  areaMm2: number;
  at: { containerId: string; side?: FaceSide }[];
}
/** The build-ups in use, in the order of the surfaces: walls side by side, for one side can have framing of its own. */
function usesOf(doc: Design, d: InsulationDesign): Use[] {
  const uses = new Map<string, Use>();
  const use = (surface: SurfaceClass, sys: InsulationSystem | null, areaMm2: number, at: Use['at'][number], own = '') => {
    if (!sys) return;
    const key = `${surface}|${sys.id}|${own}`;
    const u = uses.get(key) ?? { surface, s: sys, own: own !== '', areaMm2: 0, at: [] };
    u.areaMm2 += areaMm2;
    u.at.push(at);
    uses.set(key, u);
  };
  for (const c of insulationSurvey(doc).containers) {
    const e = doc.entities[c.id];
    if (!c.conditioned || e?.kind !== 'container') continue;
    for (const [at, side] of Object.entries(sideNames(e)) as [keyof typeof c.surfaces.sides, FaceSide][]) {
      const face = d.faces?.[c.id]?.[side];
      for (const [surface, kind] of WALL_KINDS) if (c.surfaces.sides[at][kind] > 0) use(surface, systemForSide(d, c.id, side, surface), c.surfaces.insideOf[at][kind], { containerId: c.id, side }, face ? JSON.stringify(face) : '');
    }
    for (const surface of SURFACE_CLASSES) {
      const area = WALL_SURFACES.has(surface) ? 0 : c.surfaces[FLAT_AREAS[surface as keyof typeof FLAT_AREAS]];
      if (area > 0) use(surface, systemFor(d, c.id, surface), area, { containerId: c.id });
    }
  }
  return [...uses.values()].sort((x, y) => SURFACE_CLASSES.indexOf(x.surface) - SURFACE_CLASSES.indexOf(y.surface));
}

export interface AssemblyLayer {
  layer: InsulationLayer;
  name: string;
  where: 'outside' | 'steel' | 'inside';
  how: string;
  state: ShellState;
  text: string;
  /** thin by nature: no depth is asked for */
  thin: boolean;
}
/** One build-up as it stands at one kind of surface, for a schedule. */
export interface BuildUp extends Use {
  /** BU1, BU2 … in the order of the schedule */
  mark: string;
  /** from the outside in, with the steel */
  layers: AssemblyLayer[];
  /** what the layers inside the steel take from the room, mm; null where a depth is not entered */
  insideMm: number | null;
}
/** depth of layers that take none worth naming is left empty in a design; every other one has to be entered */
const THIN: ReadonlySet<InsulationLayer['kind']> = new Set(['interior-finish', 'exterior-coating', 'air-water-barrier', 'vapor-retarder']);
/** Every build-up in use, layer by layer. Empty without an insulation design. */
export function assemblySchedule(doc: Design): BuildUp[] {
  const d = doc.insulation;
  if (!d) return [];
  return usesOf(doc, d).map((u, i): BuildUp => {
    const { outside, inside, steel } = applicableLayers(u.s, u.surface);
    const row = (l: InsulationLayer, side: readonly InsulationLayer[], where: 'outside' | 'inside'): AssemblyLayer => {
      const j = judge(d, u.s, l, u.surface, side, where === 'outside', attachmentRule(doc.attachmentPolicy, layerTrade(l, u.surface, where === 'outside')));
      return { layer: l, name: layerName(l), where, how: howText(j), state: j.state, text: j.text, thin: THIN.has(l.kind) };
    };
    const open = inside.some((l) => l.thicknessMm === undefined && !THIN.has(l.kind));
    return {
      ...u,
      mark: `BU${i + 1}`,
      layers: [
        ...outside.map((l) => row(l, outside, 'outside')),
        ...(steel ? [{ layer: steel, name: layerName(steel), where: 'steel' as const, how: 'the container itself', state: 'not-applicable' as const, text: '', thin: true }] : []),
        ...inside.map((l) => row(l, inside, 'inside')),
      ],
      insideMm: open ? null : inside.reduce((n, l) => n + (l.thicknessMm ?? 0), 0),
    };
  });
}

const cache = new WeakMap<Design, ShellSurvey>();
/** Every layer of the systems in use and how it is held; null without a container. Without an insulation design the finish the takeoff assumes is named, as unverified. */
export function shellSurvey(doc: Design): ShellSurvey | null {
  const hit = cache.get(doc);
  if (hit) return hit;
  if (!Object.values(doc.entities).some((e) => e.kind === 'container')) return null;
  const d = doc.insulation;
  if (!d) {
    const assumed: ShellAttachment = { systemId: '', system: 'No insulation design', layerId: '', layer: 'Inner lining', surfaces: ['exterior-wall', 'shared-wall', 'roof'], trades: ['interior-framing'], held: null, how: 'not decided', state: 'unverified', text: 'No insulation design is entered. The quantities assume strips screwed and glued to the container steel until one is.', missing: [] };
    const out: ShellSurvey = { attachments: [assumed], state: 'unverified', counts: { verified: 0, failed: 0, unverified: 1, 'not-applicable': 0 } };
    cache.set(doc, out);
    return out;
  }
  const rows = new Map<string, ShellAttachment>();
  for (const { surface, s } of usesOf(doc, d)) {
    const { outside, inside } = applicableLayers(s, surface);
    for (const side of [outside, inside])
      for (const l of side) {
        const trade = layerTrade(l, surface, side === outside);
        const j = judge(d, s, l, surface, side, side === outside, attachmentRule(doc.attachmentPolicy, trade));
        const key = `${s.id}|${l.id}|${j.held}|${j.state}|${j.text}`;
        const row = rows.get(key);
        if (row) {
          if (!row.surfaces.includes(surface)) row.surfaces.push(surface);
          if (!row.trades.includes(trade)) row.trades.push(trade);
        } else rows.set(key, { systemId: s.id, system: s.name, layerId: l.id, layer: layerName(l), surfaces: [surface], trades: [trade], ...j, how: howText(j) });
      }
  }
  const attachments = [...rows.values()];
  const counts: Record<ShellState, number> = { verified: 0, failed: 0, unverified: 0, 'not-applicable': 0 };
  for (const a of attachments) counts[a.state]++;
  const state = attachments.reduce<ShellState>((w, a) => (RANK[a.state] > RANK[w] ? a.state : w), 'not-applicable');
  const out = { attachments, state, counts };
  cache.set(doc, out);
  return out;
}

export interface ShellPreview {
  before: ShellSurvey;
  after: ShellSurvey;
  /** the insulation design as it would be */
  design: InsulationDesign;
}
/** What changes when nothing is fastened to the steel any more; null when there is nothing to change. Changes nothing itself. */
export function shellPreview(doc: Design): ShellPreview | null {
  if (!doc.insulation) return null;
  const design = freeOfShell(doc.insulation);
  if (JSON.stringify(design) === JSON.stringify(doc.insulation)) return null;
  const before = shellSurvey(doc);
  const after = shellSurvey({ ...doc, insulation: design });
  return before && after ? { before, after, design } : null;
}

/** one line for a list: where, what, how, and what is wrong */
export const attachmentText = (a: ShellAttachment): string => `${a.layer}, ${a.surfaces.map((s) => SURFACE_LABELS[s].toLowerCase()).join(', ')}: ${a.how}.${a.text ? ` ${a.text}` : ''}`;
