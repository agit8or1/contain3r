/**
 * Structural reinforcement, connections and engineering documents (construction estimating
 * directive 2026-12-18 §4 and §5, milestone 6; MATERIAL-ESTIMATING.md §22). Pure.
 *
 * - Member lengths follow the element's geometry by the member's length rule; sections, weights,
 *   bearing lengths and stock lengths are what the user entered. Nothing is sized here.
 * - Weld quantities come only from a connection detail (joints × segments × segment length) or an
 *   explicit estimating allowance; cut length never stands in for weld length.
 * - An element is ENGINEERED when an engineering document covering it is approved and its
 *   fingerprint (the element's geometry, its host containers, its members, connections and their
 *   sections) still matches; any change invalidates the approval.
 */
import { counted,
  PROJECT_ELEMENT,
  documentStatus,
  engineeredElements,
  BEARING_ROLES,
  BOLTED_METHODS,
  CONNECTION_CATEGORY_LABELS,
  LARGE_OPENING_FT,
  MEMBER_ROLE_LABELS,
  OPENING_DEFS,
  SAFETY_ITEMS,
  SAFETY_LABELS,
  SCHEMES,
  SCHEME_LABELS,
  WELDED_METHODS,
  type Connection,
  type Design,
  type Scheme,
  type SteelSection,
  type StructuralMember,
  type StructureDesign,
} from '@contain3r/model/v4';
import { containerRect, interiorRect, intersectionArea, openingPlacement, type SteelCut } from '@contain3r/geometry';
import type { FactValue } from './takeoff2/engine.js';

const FT = 304.8;
const ft = (mm: number) => mm / FT;
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;


/* ------------------------------------------------------------------ element geometry */

export interface ElementGeometry {
  spanMm: number;
  heightMm: number;
  /** steel walls the element cuts */
  panels: number;
  containerIds: string[];
}

/** span, height and walls of a steel cut (the largest piece: both walls of a passage are cut alike) */
export function cutGeometry(c: SteelCut | undefined): ElementGeometry | null {
  if (!c || !c.pieces.length) return null;
  let span = 0;
  let h = 0;
  for (const p of c.pieces) {
    span = Math.max(span, p.rect.to - p.rect.from);
    h = Math.max(h, p.rect.h1 - p.rect.h0);
  }
  return { spanMm: span, heightMm: h, panels: c.pieces.length, containerIds: [...new Set(c.pieces.map((p) => p.containerId))] };
}

/** item-key slug of a section designation ("HSS 4×4×1/4" → "hss-4x4x1-4") */
export function sectionSlug(s: Pick<SteelSection, 'designation' | 'id'>): string {
  const t = s.designation
    .toLowerCase()
    .replace(/[×x*]/g, 'x')
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return t || s.id.toLowerCase();
}

const fv = (value: number, unit: string, from: string): FactValue => ({ value: r6(value), unit, from });

export interface StructureFacts {
  values: Record<string, FactValue>;
  /** absent inputs a line needs, with what to enter */
  missing: Record<string, string>;
  names: Record<string, string>;
  assumptions: string[];
  gap?: string;
}

/** Facts of one member for its takeoff lines. */
export function memberFacts(m: StructuralMember, s: SteelSection | undefined, g: ElementGeometry | null, elementLabel: string): StructureFacts {
  const role = MEMBER_ROLE_LABELS[m.role];
  const names = { role, section: s ? sectionSlug(s) : 'unspecified', sectionLabel: s ? s.designation : 'section not entered', loc: m.location, locLabel: m.location === 'shop' ? 'shop fabrication' : 'on site' };
  const out: StructureFacts = { values: {}, missing: {}, names, assumptions: [] };
  if (m.elementId !== null && !g) {
    out.gap = `The ${elementLabel} this ${role.toLowerCase()} belongs to no longer cuts a container wall: move the member to another element or delete it.`;
    return out;
  }
  if (!s) {
    out.gap = `Missing reinforcement specification: enter the section of this ${role.toLowerCase()} from the licensed engineer’s design (Quantities → Structure). Contain3r never chooses a size.`;
    return out;
  }
  const plate = s.shape === 'plate';
  const n = m.count * (m.perWall && g ? g.panels : 1);
  out.values.n = fv(n, 'ea', m.perWall && g ? `${m.count} per steel wall × ${counted(g.panels, 'wall')}` : `${m.count} as entered`);
  out.values.bar = fv(plate ? 0 : 1, 'yes = 1', plate ? 'a plate' : 'a bar');
  out.values.plate = fv(plate ? 1 : 0, 'yes = 1', plate ? 'a plate' : 'a bar');
  if (plate) {
    if (m.plateWIn && m.plateLIn) out.values.plateSf = fv((m.plateWIn * m.plateLIn) / 144, 'sf', `${m.plateWIn} × ${m.plateLIn} in plate (entered)`);
    else out.missing.plateSf = `plate width and length of the ${role.toLowerCase()}`;
    if (s.weightPsf) out.values.psf = fv(s.weightPsf, 'lb/sf', `${s.designation}: ${s.weightSource ?? 'weight entered'}`);
    else out.missing.psf = `weight per square foot of ${s.designation}`;
    return out;
  }
  const span = g ? ft(g.spanMm) : 0;
  const height = g ? ft(g.heightMm) : 0;
  switch (m.length) {
    case 'span':
      if (g) out.values.L = fv(span, 'ft', `span of the ${elementLabel}`);
      else out.missing.L = 'a fixed length (a project-wide member has no span)';
      break;
    case 'span-plus-bearing':
      if (!g) out.missing.L = 'a fixed length (a project-wide member has no span)';
      else if (m.bearingIn === undefined) out.missing.L = `bearing length at each end of the ${role.toLowerCase()} (from the engineer’s detail)`;
      else out.values.L = fv(span + (2 * m.bearingIn) / 12, 'ft', `span of the ${elementLabel} + 2 × ${m.bearingIn} in bearing (entered)`);
      break;
    case 'height':
      if (g) out.values.L = fv(height, 'ft', `height of the ${elementLabel}`);
      else out.missing.L = 'a fixed length (a project-wide member has no height)';
      break;
    case 'fixed':
      if (m.lengthFt) out.values.L = fv(m.lengthFt, 'ft', 'length from the drawing (entered)');
      else out.missing.L = `length of the ${role.toLowerCase()} from the drawing`;
      break;
  }
  if (s.weightPlf) out.values.plf = fv(s.weightPlf, 'lb/ft', `${s.designation}: ${s.weightSource ?? 'weight entered'}`);
  else out.missing.plf = `weight per foot of ${s.designation}`;
  return out;
}

/** Facts of one connection for its takeoff lines. */
export function connectionFacts(c: Connection, g: ElementGeometry | null, elementLabel: string): StructureFacts {
  const names = { category: c.category, categoryLabel: CONNECTION_CATEGORY_LABELS[c.category], loc: c.location, locLabel: c.location === 'shop' ? 'shop fabrication' : 'on site' };
  const out: StructureFacts = { values: {}, missing: {}, names, assumptions: [] };
  if (c.elementId !== null && !g) {
    out.gap = `The ${elementLabel} this connection belongs to no longer cuts a container wall: move it to another element or delete it.`;
    return out;
  }
  const welded = WELDED_METHODS.has(c.method) || c.method === 'custom';
  out.values.welded = fv(welded ? 1 : 0, 'yes = 1', welded ? 'a welded connection' : 'not welded');
  out.values.bolted = fv(BOLTED_METHODS.has(c.method) ? 1 : 0, 'yes = 1', BOLTED_METHODS.has(c.method) ? 'bolted' : 'not bolted');
  if (c.joints !== undefined) out.values.joints = fv(c.joints, 'ea', 'joints (entered from the connection detail)');
  else out.missing.joints = 'number of joints from the connection detail';
  if (c.basis === 'allowance') {
    out.values.allowance = fv(1, 'yes = 1', 'estimating allowance');
    if (c.allowanceLf !== undefined) out.values.weldLf = fv(c.allowanceLf, 'lf', 'weld length entered as an estimating allowance (not from a detail)');
    else out.missing.weldLf = 'the weld length allowance';
    out.assumptions.push('Weld length is an estimating allowance entered by the user, not taken from a connection detail.');
  } else {
    out.values.allowance = fv(0, 'yes = 1', 'from the connection detail');
    if (c.segmentsPerJoint !== undefined && c.joints !== undefined) out.values.segments = fv(c.joints * c.segmentsPerJoint, 'ea', `${c.joints} joints × ${c.segmentsPerJoint} segments`);
    else out.missing.segments = 'weld segments per joint from the connection detail';
    if (c.joints !== undefined && c.segmentsPerJoint !== undefined && c.segmentLengthIn !== undefined)
      out.values.weldLf = fv((c.joints * c.segmentsPerJoint * c.segmentLengthIn) / 12, 'lf', `${c.joints} joints × ${c.segmentsPerJoint} segments × ${c.segmentLengthIn} in (connection detail)`);
    else out.missing.weldLf = 'joints, segments per joint and segment length from the connection detail (a cut length is never a weld length)';
  }
  if (BOLTED_METHODS.has(c.method)) {
    if (c.boltsPerJoint !== undefined && c.joints !== undefined) out.values.bolts = fv(c.joints * c.boltsPerJoint, 'ea', `${c.joints} joints × ${c.boltsPerJoint} bolts${c.boltSpec ? ` (${c.boltSpec})` : ''}`);
    else out.missing.bolts = 'bolts per joint from the connection detail';
  }
  if (c.weldSize) out.assumptions.push(`Weld: ${c.weldSize} (as the detail states it).`);
  return out;
}

/* ------------------------------------------------------------------ elements */

export interface StructuralElement {
  id: string;
  kind: 'removal' | 'opening' | 'project';
  label: string;
  levelId: string | null;
  geometry: ElementGeometry | null;
}

/** every element that can carry reinforcement: wall removals, openings in container walls, the project */
export function structuralElements(doc: Design, cuts: readonly SteelCut[]): StructuralElement[] {
  const name = (id: string) => {
    const e = doc.entities[id];
    return e?.kind === 'container' ? e.label || e.spec : id;
  };
  const byOwner = new Map(cuts.map((c) => [c.ownerId, c]));
  const out: StructuralElement[] = [];
  for (const c of cuts) {
    const e = doc.entities[c.ownerId];
    if (!e) continue;
    const label = e.kind === 'join' ? `Wall removal ${name(e.a)} / ${name(e.b)}` : e.kind === 'opening' ? `${OPENING_DEFS[e.type].label} in ${e.hostId ? name(e.hostId) : '?'}` : c.ownerId;
    out.push({ id: c.ownerId, kind: c.kind, label, levelId: e.levelId, geometry: cutGeometry(byOwner.get(c.ownerId)) });
  }
  out.sort((a, b) => (a.kind === b.kind ? (a.id < b.id ? -1 : 1) : a.kind === 'removal' ? -1 : 1));
  out.push({ id: PROJECT_ELEMENT, kind: 'project', label: 'Project-wide (anchorage, container connections)', levelId: null, geometry: null });
  return out;
}

/* ------------------------------------------------------------------ checks (directive §4 flags, §5 safety) */

export interface StructureFlag {
  code:
    | 'missing-reinforcement'
    | 'missing-section'
    | 'missing-connection'
    | 'large-opening'
    | 'corner-casting'
    | 'rail-modified'
    | 'unsupported-above'
    | 'concentrated-load'
    | 'floor-deflection'
    | 'approval-invalidated'
    | 'no-document'
    | 'hot-work-before-foam'
    | 'safety-open';
  elementId: string | null;
  message: string;
}

const PANEL_TOL_MM = 1;

/**
 * Structural flags. `heightOf` is the container's interior height (the cap of every cut), so a
 * cut that reaches it or the floor works at the top or bottom rail.
 */
export function structureChecks(doc: Design, elements: readonly StructuralElement[], heightOf: (containerId: string) => number, foamInstalled: boolean): StructureFlag[] {
  const st: StructureDesign | undefined = doc.structure;
  const out: StructureFlag[] = [];
  const members = Object.values(st?.members ?? {});
  const conns = Object.values(st?.connections ?? {});
  const large = st?.largeOpeningFt ?? LARGE_OPENING_FT;
  const levelIdx = new Map(doc.levels.map((l, i) => [l.id, i]));
  for (const el of elements) {
    if (el.kind === 'project') continue;
    const mine = members.filter((m) => m.elementId === el.id);
    const g = el.geometry;
    if (!g) continue;
    if (!mine.length) out.push({ code: 'missing-reinforcement', elementId: el.id, message: `${el.label}: no reinforcement entered. Enter the members of the licensed engineer’s design, or keep it as a budget allowance until then.` });
    for (const m of mine) if (!m.sectionId) out.push({ code: 'missing-section', elementId: el.id, message: `${el.label}: the ${MEMBER_ROLE_LABELS[m.role].toLowerCase()} has no section. Enter it from the engineer’s design.` });
    if (mine.length && !conns.some((c) => c.elementId === el.id)) out.push({ code: 'missing-connection', elementId: el.id, message: `${el.label}: reinforcement without a connection detail. Enter how the members connect (weld or bolts) from the engineer’s detail.` });
    if (ft(g.spanMm) >= large - 1e-9) out.push({ code: 'large-opening', elementId: el.id, message: `${el.label}: a large opening (${ft(g.spanMm).toFixed(2)} ft wide, flagged from ${large} ft). Needs structural engineering.` });
    const e = doc.entities[el.id];
    // a cut that reaches the floor or the interior height works at the bottom or top rail
    for (const cid of g.containerIds) {
      const H = heightOf(cid);
      if (e?.kind === 'opening') {
        const top = e.sillMm + e.heightMm;
        if (top >= H - PANEL_TOL_MM) out.push({ code: 'rail-modified', elementId: el.id, message: `${el.label}: the opening reaches the top rail of ${containerName(doc, cid)}. A modified upper rail needs structural engineering.` });
      }
    }
    if (e?.kind === 'opening' && e.hostId) {
      const host = doc.entities[e.hostId];
      if (host?.kind === 'container' && cornerReach(host, e)) out.push({ code: 'corner-casting', elementId: el.id, message: `${el.label}: the opening reaches the corner post or corner castings of ${containerName(doc, host.id)}. Needs structural engineering.` });
    }
    // a container on the level above over the element
    if (e && el.levelId) {
      const up = doc.levels[(levelIdx.get(el.levelId) ?? -2) + 1]?.id;
      if (up && e.kind === 'opening') {
        const host = e.hostId ? doc.entities[e.hostId] : undefined;
        if (host?.kind === 'container') {
          const r = containerRect(host);
          const above = Object.values(doc.entities).filter((o) => o.kind === 'container' && o.levelId === up && intersectionArea(r, containerRect(o)) > 0);
          if (above.length) out.push({ code: 'unsupported-above', elementId: el.id, message: `${el.label}: ${containerName(doc, above[0]!.id)} on the level above bears on this wall. Its load needs a designed opening: structural engineering.` });
        }
      }
      // posts and columns land on the floor: a concentrated load on the foundation (ground) or the container below
      const bearing = mine.filter((m) => BEARING_ROLES.has(m.role));
      if (bearing.length) {
        const ground = (levelIdx.get(el.levelId) ?? 0) === 0;
        if (ground) out.push({ code: 'concentrated-load', elementId: el.id, message: `${el.label}: ${counted(bearing.length, 'post or column')} ${bearing.length === 1 ? 'brings' : 'bring'} concentrated loads to the floor and the foundation under it. The foundation at each post needs engineering.` });
        else out.push({ code: 'floor-deflection', elementId: el.id, message: `${el.label}: posts or columns on an upper level bear on the container floor and the container below. Potential floor deflection: needs engineering.` });
      }
    }
  }
  // documents
  for (const d of Object.values(st?.documents ?? {})) {
    const s = documentStatus(doc, d);
    if (s.state === 'invalidated') out.push({ code: 'approval-invalidated', elementId: s.changed[0] ?? null, message: `“${d.title}”: the design changed after it was approved (${counted(s.changed.length, 'element')}). Have the engineer review the change and approve it again.` });
  }
  const engineered = engineeredElements(doc);
  for (const el of elements) {
    const mine = members.some((m) => m.elementId === (el.kind === 'project' ? null : el.id));
    if (mine && !engineered.has(el.id) && !Object.values(st?.documents ?? {}).some((d) => d.elements.includes(el.id)))
      out.push({ code: 'no-document', elementId: el.id, message: `${el.label}: no engineering document. The reinforcement stays preliminary engineering until a licensed engineer’s referenced design is recorded and approved.` });
  }
  // hot work
  const hotWork = conns.some((c) => WELDED_METHODS.has(c.method)) || elements.some((e) => e.kind !== 'project' && e.geometry);
  if (hotWork) {
    if (foamInstalled && !st?.safety?.['hot-work-before-foam'])
      out.push({ code: 'hot-work-before-foam', elementId: null, message: 'The design has foam insulation and steel cutting or welding: finish all hot work before the foam is installed (tick it in the safety checklist when planned).' });
    const open = SAFETY_ITEMS.filter((k) => !st?.safety?.[k]);
    if (open.length) out.push({ code: 'safety-open', elementId: null, message: `Hot-work safety checklist: ${counted(open.length, 'item')} open (${open.map((k) => SAFETY_LABELS[k].split(':')[0]).join('; ')}).` });
  }
  return out;
}

const containerName = (doc: Design, id: string) => {
  const e = doc.entities[id];
  return e?.kind === 'container' ? e.label || e.spec : id;
};

/** does an opening in a container wall reach past the interior into a corner post (and its castings)? */
function cornerReach(host: Extract<Design['entities'][string], { kind: 'container' }>, o: Extract<Design['entities'][string], { kind: 'opening' }>): boolean {
  const p = openingPlacement(o, host);
  if (!p) return false;
  const ir = interiorRect(host);
  const alongX = Math.abs(p.a.x - p.b.x) >= Math.abs(p.a.y - p.b.y);
  const [lo, hi] = alongX ? [ir.minX, ir.maxX] : [ir.minY, ir.maxY];
  const [a, b] = alongX ? [Math.min(p.a.x, p.b.x), Math.max(p.a.x, p.b.x)] : [Math.min(p.a.y, p.b.y), Math.max(p.a.y, p.b.y)];
  return a < lo - PANEL_TOL_MM || b > hi + PANEL_TOL_MM;
}

/* ------------------------------------------------------------------ steel schedule and cut list */

export interface SchedulePiece {
  label: string;
  lengthMm: number;
  memberId: string;
}
export interface ScheduleSection {
  section: SteelSection;
  pieces: SchedulePiece[];
  plates: { label: string; wIn: number; lIn: number; count: number }[];
  totalLf: number;
  weightLb: number | null;
}

/** the members as pieces per section (from the takeoff's member records: the same numbers) */
export function steelSchedule(doc: Design, records: readonly { sources: { entityId: string }[]; itemKey: string; inputs: Record<string, { value: number }>; slot: string }[]): { sections: ScheduleSection[]; unspecified: number } {
  const st = doc.structure;
  const bySection = new Map<string, ScheduleSection>();
  let unspecified = 0;
  const seen = new Set<string>();
  for (const r of records) {
    if (r.slot !== 'member.steel') continue;
    const id = r.sources[0]?.entityId;
    if (!id || seen.has(id)) continue;
    const m = st?.members[id];
    if (!m) continue;
    const s = m.sectionId ? st!.sections[m.sectionId] : undefined;
    if (!s) {
      unspecified++;
      seen.add(id);
      continue;
    }
    const n = r.inputs.n?.value;
    if (!r.itemKey.startsWith('steel.member.') && !r.itemKey.startsWith('steel.plate.')) continue;
    seen.add(id);
    let row = bySection.get(s.id);
    if (!row) bySection.set(s.id, (row = { section: s, pieces: [], plates: [], totalLf: 0, weightLb: 0 }));
    const label = `${MEMBER_ROLE_LABELS[m.role]}${m.elementId ? ` (${m.elementId})` : ''}`;
    if (s.shape === 'plate') {
      if (n && m.plateWIn && m.plateLIn) row.plates.push({ label, wIn: m.plateWIn, lIn: m.plateLIn, count: n });
      row.weightLb = row.weightLb !== null && s.weightPsf && m.plateWIn && m.plateLIn && n ? row.weightLb + (n * m.plateWIn * m.plateLIn * s.weightPsf) / 144 : null;
      continue;
    }
    const L = r.inputs.L?.value;
    if (!n || !L) continue;
    for (let k = 0; k < n; k++) row.pieces.push({ label: `${label} ${k + 1}/${n}`, lengthMm: L * FT, memberId: id });
    row.totalLf += n * L;
    row.weightLb = row.weightLb !== null && s.weightPlf ? row.weightLb + n * L * s.weightPlf : null;
  }
  return { sections: [...bySection.values()].sort((a, b) => (a.section.designation < b.section.designation ? -1 : 1)), unspecified };
}

/* ------------------------------------------------------------------ scheme comparison (directive §4) */

export interface SchemeRow {
  scheme: Scheme;
  label: string;
  /** opening width left clear, ft */
  clearFt: number;
  /** steel removed (both walls), sf */
  removedSf: number;
  /** length of cut (both walls), ft */
  cutLf: number;
  /** members by role and their lengths (geometry only: no sizes) */
  members: { role: string; count: number; eachFt: number | null }[];
  notes: string[];
}

/**
 * Compare reinforcement schemes for one wall removal: the steel each removes and the members each
 * needs, by geometry only. Sizes, weights and costs come from the engineer's design and the rate
 * library; the comparison never sizes a member.
 */
export function compareSchemes(doc: Design, joinId: string, geom: { fullLenMm: number; partialLenMm: number; heightMm: number; fullHeightMm: number }): SchemeRow[] {
  const supports = doc.structure?.compareSupports ?? 1;
  const two = 2;
  const sf = (w: number, h: number) => (two * w * h) / (FT * FT);
  const lf = (w: number, h: number) => (two * 2 * (w + h)) / FT;
  const rows: SchemeRow[] = [];
  for (const s of SCHEMES) {
    const full = s !== 'partial-removal';
    const w = full ? geom.fullLenMm : geom.partialLenMm;
    const h = full ? geom.fullHeightMm : geom.heightMm;
    const members: SchemeRow['members'] = [];
    const notes: string[] = [];
    if (s === 'partial-removal' || s === 'clear-span') {
      members.push({ role: 'Header or beam', count: 1, eachFt: null }, { role: 'Posts or jambs', count: 2, eachFt: r6(ft(h)) });
      if (s === 'clear-span') notes.push('The beam spans the whole shared wall: its size grows with the span (engineer).');
      else notes.push('Retained wall sections on both sides carry part of the load (engineer).');
    } else if (s === 'intermediate-supports') {
      members.push({ role: 'Beam', count: 1, eachFt: null }, { role: 'Posts at the ends', count: 2, eachFt: r6(ft(h)) }, { role: 'Intermediate columns', count: supports, eachFt: r6(ft(h)) });
      notes.push(`${counted(supports, 'intermediate column')} ${supports === 1 ? 'shortens' : 'shorten'} the beam span; each brings a concentrated load to the floor and foundation.`);
    } else {
      members.push({ role: 'Frame beams (one per side)', count: 2, eachFt: null }, { role: 'Frame columns', count: 4, eachFt: r6(ft(h)) });
      notes.push('A frame independent of the container walls carries the roof and any container above; its layout comes from the engineer.');
    }
    rows.push({ scheme: s, label: SCHEME_LABELS[s], clearFt: r6(ft(w)), removedSf: r6(sf(w, h)), cutLf: r6(lf(w, h)), members, notes });
  }
  void joinId;
  return rows;
}
