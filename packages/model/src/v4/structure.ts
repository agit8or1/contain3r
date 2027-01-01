/**
 * Structural reinforcement, connections and engineering documents (construction estimating
 * directive 2026-12-18 §4 and §5, milestone 6).
 *
 * An ELEMENT is a steel cut that needs reinforcement: a wall removal (join id) or an opening in a
 * container wall (opening id); `null` is project-wide (anchorage, container connections). Members
 * and connections belong to an element.
 *
 * Engineering safety (directive §4, CLAUDE.md):
 * - Nothing here is sized by Contain3r. A SECTION (designation, weight per foot, stock lengths)
 *   is entered by the user from the engineer's design or the steel supplier; a member without a
 *   section is a MISSING SPECIFICATION (a gap), never a default size.
 * - The member's ROLE only says how its length follows the element's geometry (a header spans the
 *   opening, a jamb its height); the bearing length past each end is entered, never assumed.
 * - Weld lengths come only from a connection detail (joints × segments × segment length) or an
 *   explicit estimating allowance; a cut length is never a weld length.
 * - Everything stays preliminary engineering until a referenced engineering document is approved
 *   for the element; an approval records a fingerprint of the element's geometry, members and
 *   connections, and any later change invalidates it (packages/engine/src/structure.ts).
 */
import * as z from 'zod/mini';
import type { Design } from './types.js';

export const SECTION_SHAPES = ['hss-rect', 'hss-square', 'channel', 'wide-flange', 'angle', 'plate', 'custom'] as const;
export type SectionShape = (typeof SECTION_SHAPES)[number];
export const SECTION_SHAPE_LABELS: Readonly<Record<SectionShape, string>> = {
  'hss-rect': 'Rectangular structural tube (HSS)',
  'hss-square': 'Square structural tube (HSS)',
  channel: 'Structural channel',
  'wide-flange': 'Wide-flange beam',
  angle: 'Angle',
  plate: 'Plate',
  custom: 'Other section',
};

/** A steel section as the engineer or supplier names it. Weight and stock come from the user. */
export interface SteelSection {
  id: string;
  shape: SectionShape;
  /** e.g. "HSS 4×4×1/4" or "C6×8.2": copied from the engineer's drawing, never chosen here */
  designation: string;
  /** weight per linear foot, lb/ft (bars) */
  weightPlf?: number;
  /** weight per square foot, lb/sf (plates) */
  weightPsf?: number;
  /** where the weight comes from (steel manual table, supplier sheet) */
  weightSource?: string;
  /** stock lengths the supplier sells, ft; none = no cut list (listed as missing) */
  stockFt?: number[];
}

export const MEMBER_ROLES = [
  'header',
  'jamb',
  'sill',
  'beam',
  'column',
  'intermediate-support',
  'frame',
  'reinforcement-plate',
  'gusset',
  'floor-reinforcement',
  'floor-transition-plate',
  'foundation-plate',
  'anchorage',
  'horizontal-connection',
  'vertical-connection',
  'custom',
] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
export const MEMBER_ROLE_LABELS: Readonly<Record<MemberRole, string>> = {
  header: 'Header',
  jamb: 'Jamb',
  sill: 'Sill',
  beam: 'Beam',
  column: 'Column',
  'intermediate-support': 'Intermediate support',
  frame: 'Independent frame member',
  'reinforcement-plate': 'Reinforcement plate',
  gusset: 'Gusset',
  'floor-reinforcement': 'Floor reinforcement',
  'floor-transition-plate': 'Floor transition plate',
  'foundation-plate': 'Foundation connection plate',
  anchorage: 'Container anchorage',
  'horizontal-connection': 'Horizontal container connection',
  'vertical-connection': 'Vertical container connection',
  custom: 'Other member',
};
/** roles that carry load down to the floor or the foundation (concentrated loads) */
export const BEARING_ROLES: ReadonlySet<MemberRole> = new Set(['jamb', 'column', 'intermediate-support', 'frame']);

/**
 * How a bar's length follows the element: the span (opening width), the span plus the entered
 * bearing at each end, the height, or a fixed length entered from the drawing.
 */
export const LENGTH_RULES = ['span', 'span-plus-bearing', 'height', 'fixed'] as const;
export type LengthRule = (typeof LENGTH_RULES)[number];
export const LENGTH_RULE_LABELS: Readonly<Record<LengthRule, string>> = {
  span: 'Span of the opening',
  'span-plus-bearing': 'Span plus bearing at each end',
  height: 'Height of the opening',
  fixed: 'Length from the drawing',
};
/** the length rule a role starts with (only geometry: no size is implied) */
export const ROLE_LENGTH: Readonly<Record<MemberRole, LengthRule>> = {
  header: 'span-plus-bearing',
  jamb: 'height',
  sill: 'span',
  beam: 'span-plus-bearing',
  column: 'height',
  'intermediate-support': 'height',
  frame: 'fixed',
  'reinforcement-plate': 'fixed',
  gusset: 'fixed',
  'floor-reinforcement': 'span',
  'floor-transition-plate': 'fixed',
  'foundation-plate': 'fixed',
  anchorage: 'fixed',
  'horizontal-connection': 'fixed',
  'vertical-connection': 'fixed',
  custom: 'fixed',
};

export const FAB_LOCATIONS = ['shop', 'site'] as const;
export type FabLocation = (typeof FAB_LOCATIONS)[number];

export interface StructuralMember {
  id: string;
  /** join or opening id; null = project-wide */
  elementId: string | null;
  role: MemberRole;
  /** null = missing specification (no section entered yet) */
  sectionId: string | null;
  /** bars: how the length follows the element */
  length: LengthRule;
  /** bearing past EACH end, in (span-plus-bearing), from the engineer's detail */
  bearingIn?: number;
  /** fixed length of a bar, ft */
  lengthFt?: number;
  /** plates: width × length, in */
  plateWIn?: number;
  plateLIn?: number;
  /** pieces per element (per steel wall when `perWall`) */
  count: number;
  /** one set in each steel wall the element cuts (a passage through two walls) */
  perWall?: boolean;
  location: FabLocation;
  /** the engineering document it comes from (its approval clears preliminary engineering) */
  documentId?: string;
  note?: string;
}

export const CONNECTION_METHODS = ['gmaw', 'fcaw', 'smaw', 'bolted', 'welded-plate', 'mechanical', 'mixed', 'custom'] as const;
export type ConnectionMethod = (typeof CONNECTION_METHODS)[number];
export const CONNECTION_METHOD_LABELS: Readonly<Record<ConnectionMethod, string>> = {
  gmaw: 'MIG welding (GMAW)',
  fcaw: 'Flux-core welding (FCAW)',
  smaw: 'Stick welding (SMAW)',
  bolted: 'Bolted connection',
  'welded-plate': 'Welded connection plate',
  mechanical: 'Mechanical container connector',
  mixed: 'Mixed: welded and bolted',
  custom: 'Custom engineered connection',
};
/** methods that weld (weld length, consumables, hot work) */
export const WELDED_METHODS: ReadonlySet<ConnectionMethod> = new Set(['gmaw', 'fcaw', 'smaw', 'welded-plate', 'mixed']);
/** methods that bolt */
export const BOLTED_METHODS: ReadonlySet<ConnectionMethod> = new Set(['bolted', 'mixed']);

export const CONNECTION_CATEGORIES = ['structural', 'opening-reinforcement', 'container-joining', 'floor-transition', 'attachment'] as const;
export type ConnectionCategory = (typeof CONNECTION_CATEGORIES)[number];
export const CONNECTION_CATEGORY_LABELS: Readonly<Record<ConnectionCategory, string>> = {
  structural: 'Structural welding',
  'opening-reinforcement': 'Opening reinforcement welding',
  'container-joining': 'Container joining',
  'floor-transition': 'Floor transition connections',
  attachment: 'Attachment welding',
};

export interface Connection {
  id: string;
  elementId: string | null;
  category: ConnectionCategory;
  method: ConnectionMethod;
  location: FabLocation;
  /** 'detail': joints × segments × segment length; 'allowance': weld length entered as an estimating allowance */
  basis: 'detail' | 'allowance';
  joints?: number;
  segmentsPerJoint?: number;
  segmentLengthIn?: number;
  /** weld size and type as the detail states it (text: never computed) */
  weldSize?: string;
  /** estimating allowance, linear feet of weld */
  allowanceLf?: number;
  /** bolted: bolts per joint and their specification */
  boltsPerJoint?: number;
  boltSpec?: string;
  documentId?: string;
  note?: string;
}

export const DOCUMENT_KINDS = ['drawing', 'calculation', 'letter', 'specification', 'inspection', 'other'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const DOCUMENT_KIND_LABELS: Readonly<Record<DocumentKind, string>> = {
  drawing: 'Structural drawing',
  calculation: 'Calculations',
  letter: 'Engineer’s letter',
  specification: 'Specification',
  inspection: 'Inspection report',
  other: 'Other document',
};

export interface DocumentFile {
  name: string;
  mediaType: string;
  bytes: number;
  sha256: string;
  /** stored with the server project (stored_file id) */
  storedId?: string;
}

export interface EngineeringApproval {
  at: string;
  by?: string;
  /** element id ('project' for project-wide) → fingerprint at approval */
  fingerprints: Record<string, string>;
}

export interface EngineeringDocument {
  id: string;
  title: string;
  kind: DocumentKind;
  engineer?: string;
  license?: string;
  date?: string;
  /** drawing number, sheet, revision or a link */
  reference?: string;
  file?: DocumentFile;
  /** element ids it covers ('project' = project-wide members and connections) */
  elements: string[];
  /** the user's record that the licensed engineer's design applies; invalidated by change */
  approval?: EngineeringApproval;
}

/** the reinforcement schemes compared for a wall removal (directive §4) */
export const SCHEMES = ['partial-removal', 'clear-span', 'intermediate-supports', 'independent-frame'] as const;
export type Scheme = (typeof SCHEMES)[number];
export const SCHEME_LABELS: Readonly<Record<Scheme, string>> = {
  'partial-removal': 'Partial wall removal',
  'clear-span': 'Full clear-span opening',
  'intermediate-supports': 'Intermediate support columns',
  'independent-frame': 'Independent steel framing',
};

/** hot-work safety items (directive §5) */
export const SAFETY_ITEMS = ['coatings', 'ventilation', 'fire-prevention', 'inspection', 'hot-work-before-foam'] as const;
export type SafetyItem = (typeof SAFETY_ITEMS)[number];
export const SAFETY_LABELS: Readonly<Record<SafetyItem, string>> = {
  coatings: 'Existing coatings tested (lead, zinc, chromate) and removed from the cut and weld areas before hot work',
  ventilation: 'Ventilation or fume extraction for cutting and welding inside a container',
  'fire-prevention': 'Fire prevention: combustibles cleared, extinguisher at hand, fire watch during and after hot work',
  inspection: 'Welds inspected as the engineer specifies before they are covered',
  'hot-work-before-foam': 'All cutting and welding finished before any foam insulation is installed',
};

export interface StructureDesign {
  sections: Record<string, SteelSection>;
  members: Record<string, StructuralMember>;
  connections: Record<string, Connection>;
  documents: Record<string, EngineeringDocument>;
  /** hot-work safety items ticked */
  safety?: Partial<Record<SafetyItem, boolean>>;
  /** openings at least this wide are flagged as large, ft (a contain3r default to verify) */
  largeOpeningFt?: number;
  /** intermediate supports assumed in the scheme comparison */
  compareSupports?: number;
}

export const emptyStructure = (): StructureDesign => ({ sections: {}, members: {}, connections: {}, documents: {} });

/** contain3r default — verify: openings this wide or wider are flagged as large */
export const LARGE_OPENING_FT = 6;

/* ------------------------------------------------------------------ fingerprints and approvals */

/** A short name for what a value holds, whatever the order of its keys. */
export const fingerprint = (v: unknown): string => fnv(canonical(v));
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.keys(v as object)
      .sort()
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}
/** 64-bit FNV-1a as 16 hex digits (change detection, not security) */
function fnv(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xcbf29ce4;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + 0x9e), 0x01000193) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

/** the project-wide element */
export const PROJECT_ELEMENT = 'project';

const pick = (o: object, keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, (o as Record<string, unknown>)[k]]));
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
/** containers, what is cut out of them and what joins them, without names and looks; `hosts`: only what touches these, and every container on another floor */
export function structuralShape(doc: Design, hosts?: ReadonlySet<string>) {
  const es = Object.values(doc.entities).sort(byId);
  const levels = new Set([...(hosts ?? [])].map((h) => doc.entities[h]?.levelId));
  return {
    containers: es.filter((e) => e.kind === 'container' && (!hosts || hosts.has(e.id) || !levels.has(e.levelId))).map((e) => pick(e, ['id', 'spec', 'custom', 'cx', 'cy', 'rot', 'levelId'])),
    openings: es.filter((e) => e.kind === 'opening' && e.hostId !== null && (hosts ? hosts.has(e.hostId) : doc.entities[e.hostId]?.kind === 'container')).map((e) => pick(e, ['id', 'type', 'hostId', 'side', 'offsetMm', 'widthMm', 'heightMm', 'sillMm'])),
    joins: es.filter((e) => e.kind === 'join' && (!hosts || hosts.has(e.a) || hosts.has(e.b))).map((e) => pick(e, ['id', 'a', 'b', 'removal'])),
  };
}
const SHAPE = 'v2:';
/** what an approval given today covers: the element with its members and connections, everything cut out of the same containers, and what stands on other floors; for the whole project every container */
export function elementFingerprint(doc: Design, elementId: string): string {
  const e = doc.entities[elementId];
  const hosts = elementId === PROJECT_ELEMENT ? undefined : new Set(e?.kind === 'join' ? [e.a, e.b] : e?.kind === 'opening' && e.hostId ? [e.hostId] : [elementId]);
  return SHAPE + fnv(canonical([ownFingerprint(doc, elementId), structuralShape(doc, hosts)]));
}

/** the element by itself, which is all an approval kept before 2027 covers: the element, its host containers, its members and connections and their sections (labels, `updatedAt`, notes and document links left out: they change no structure) */
function ownFingerprint(doc: Design, elementId: string): string {
  const st = doc.structure;
  const omit = (o: unknown, keys: readonly string[]) => {
    if (!o || typeof o !== 'object') return o ?? null;
    const rest: Record<string, unknown> = { ...(o as Record<string, unknown>) };
    for (const k of keys) delete rest[k];
    return rest;
  };
  const strip = (e: unknown) => omit(e, ['updatedAt', 'label']);
  const parts: unknown[] = [];
  if (elementId !== PROJECT_ELEMENT) {
    const e = doc.entities[elementId];
    parts.push(strip(e));
    if (e?.kind === 'join') parts.push(strip(doc.entities[e.a]), strip(doc.entities[e.b]));
    if (e?.kind === 'opening' && e.hostId) parts.push(strip(doc.entities[e.hostId]));
  }
  const el = elementId === PROJECT_ELEMENT ? null : elementId;
  const members = Object.values(st?.members ?? {})
    .filter((m) => m.elementId === el)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  parts.push(
    members.map((m) => omit(m, ['documentId', 'note'])),
    members.map((m) => (m.sectionId ? st!.sections[m.sectionId] : null)),
    Object.values(st?.connections ?? {})
      .filter((c) => c.elementId === el)
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((c) => omit(c, ['documentId', 'note'])),
  );
  return fnv(canonical(parts));
}

export type DocumentStatus = { state: 'not-approved' } | { state: 'approved'; at: string } | { state: 'invalidated'; at: string; changed: string[] };

/** an engineering document's approval: current, invalidated by a change (and which elements), or none */
export function documentStatus(doc: Design, d: EngineeringDocument): DocumentStatus {
  if (!d.approval) return { state: 'not-approved' };
  const changed = d.elements.filter((e) => {
    const was = d.approval!.fingerprints[e];
    return was !== (was?.startsWith(SHAPE) ? elementFingerprint(doc, e) : ownFingerprint(doc, e));
  });
  return changed.length ? { state: 'invalidated', at: d.approval.at, changed } : { state: 'approved', at: d.approval.at };
}

/** element id → the approved, current document covering it */
export function engineeredElements(doc: Design): Map<string, EngineeringDocument> {
  const out = new Map<string, EngineeringDocument>();
  for (const d of Object.values(doc.structure?.documents ?? {})) {
    if (documentStatus(doc, d).state !== 'approved') continue;
    for (const e of d.elements) if (!out.has(e)) out.set(e, d);
  }
  return out;
}

/** the fingerprints to record when approving a document now */
export function approvalFingerprints(doc: Design, d: Pick<EngineeringDocument, 'elements'>): Record<string, string> {
  return Object.fromEntries(d.elements.map((e) => [e, elementFingerprint(doc, e)]));
}

/* ------------------------------------------------------------------ schema */

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const id = z.string().check(z.regex(ID, 'letters, digits, _ and -'));
const ref = z.string().check(z.minLength(1), z.maxLength(80));
const txt = (max: number) => z.string().check(z.minLength(1), z.maxLength(max));
const pos = (max: number) => z.number().check(z.gt(0), z.lte(max));
const nonneg = (max: number) => z.number().check(z.gte(0), z.lte(max));
const int = (min: number, max: number) => z.number().check(z.int(), z.gte(min), z.lte(max));

export const STRUCTURE_LIMITS = { sections: 200, members: 2000, connections: 2000, documents: 500, stock: 12 } as const;

export const steelSectionSchema = z.object({
  id,
  shape: z.enum(SECTION_SHAPES),
  designation: txt(80),
  weightPlf: z.optional(pos(2000)),
  weightPsf: z.optional(pos(2000)),
  weightSource: z.optional(txt(300)),
  stockFt: z.optional(z.array(pos(200)).check(z.maxLength(STRUCTURE_LIMITS.stock))),
});
export const structuralMemberSchema = z.object({
  id,
  elementId: z.nullable(ref),
  role: z.enum(MEMBER_ROLES),
  sectionId: z.nullable(id),
  length: z.enum(LENGTH_RULES),
  bearingIn: z.optional(nonneg(120)),
  lengthFt: z.optional(pos(200)),
  plateWIn: z.optional(pos(480)),
  plateLIn: z.optional(pos(480)),
  count: int(1, 500),
  perWall: z.optional(z.boolean()),
  location: z.enum(FAB_LOCATIONS),
  documentId: z.optional(id),
  note: z.optional(txt(300)),
});
export const connectionSchema = z.object({
  id,
  elementId: z.nullable(ref),
  category: z.enum(CONNECTION_CATEGORIES),
  method: z.enum(CONNECTION_METHODS),
  location: z.enum(FAB_LOCATIONS),
  basis: z.enum(['detail', 'allowance']),
  joints: z.optional(int(0, 10000)),
  segmentsPerJoint: z.optional(int(1, 1000)),
  segmentLengthIn: z.optional(pos(2400)),
  weldSize: z.optional(txt(80)),
  allowanceLf: z.optional(nonneg(100000)),
  boltsPerJoint: z.optional(int(0, 1000)),
  boltSpec: z.optional(txt(120)),
  documentId: z.optional(id),
  note: z.optional(txt(300)),
});
export const documentFileSchema = z.object({
  name: txt(200),
  mediaType: txt(120),
  bytes: int(0, 100 * 1024 * 1024),
  sha256: z.string().check(z.regex(/^[0-9a-f]{64}$/, 'sha256 in hex')),
  storedId: z.optional(z.string().check(z.maxLength(80))),
});
export const engineeringDocumentSchema = z.object({
  id,
  title: txt(200),
  kind: z.enum(DOCUMENT_KINDS),
  engineer: z.optional(txt(120)),
  license: z.optional(txt(80)),
  date: z.optional(z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD'))),
  reference: z.optional(txt(300)),
  file: z.optional(documentFileSchema),
  elements: z.array(ref).check(z.maxLength(500)),
  approval: z.optional(
    z.object({
      at: z.string().check(z.maxLength(40)),
      by: z.optional(txt(120)),
      fingerprints: z.record(ref, z.string().check(z.maxLength(80))),
    }),
  ),
});
export const structureDesignSchema = z.object({
  sections: z.record(id, steelSectionSchema),
  members: z.record(id, structuralMemberSchema),
  connections: z.record(id, connectionSchema),
  documents: z.record(id, engineeringDocumentSchema),
  safety: z.optional(z.partialRecord(z.enum(SAFETY_ITEMS), z.boolean())),
  largeOpeningFt: z.optional(pos(100)),
  compareSupports: z.optional(int(0, 20)),
});

/** A rule the schema cannot state; null when consistent. */
export function structureProblem(d: StructureDesign): string | null {
  const lim = (n: number, max: number, what: string) => (n > max ? `at most ${max} ${what}` : null);
  const over =
    lim(Object.keys(d.sections).length, STRUCTURE_LIMITS.sections, 'sections') ??
    lim(Object.keys(d.members).length, STRUCTURE_LIMITS.members, 'members') ??
    lim(Object.keys(d.connections).length, STRUCTURE_LIMITS.connections, 'connections') ??
    lim(Object.keys(d.documents).length, STRUCTURE_LIMITS.documents, 'documents');
  if (over) return over;
  for (const [k, v] of [...Object.entries(d.sections), ...Object.entries(d.members), ...Object.entries(d.connections), ...Object.entries(d.documents)]) if (v.id !== k) return `${k}: id does not match its key`;
  for (const m of Object.values(d.members)) {
    if (m.sectionId && !d.sections[m.sectionId]) return `member ${m.id}: no section ${m.sectionId}`;
    if (m.documentId && !d.documents[m.documentId]) return `member ${m.id}: no document ${m.documentId}`;
  }
  for (const c of Object.values(d.connections)) if (c.documentId && !d.documents[c.documentId]) return `connection ${c.id}: no document ${c.documentId}`;
  return null;
}
