/**
 * How things may be fixed to the containers in this project (directive of 2026-12-31, section 6). A policy decides what
 * the checks accept. It never changes how anything is fixed, never accepts glue without its approval, and says nothing
 * of openings and holes made on purpose: those keep a record of their own under every policy.
 */
import type { LayerHold } from './insulation.js';

export const ATTACHMENT_TRADES = {
  'interior-framing': 'Interior framing',
  'exterior-framing': 'Exterior framing',
  roofing: 'Roofing',
  siding: 'Siding',
  cabinets: 'Cabinets and furniture',
  equipment: 'Equipment',
  'plumbing-supports': 'Pipe supports',
  'electrical-supports': 'Cable and box supports',
  insulation: 'Insulation',
  ceilings: 'Ceilings',
  flooring: 'Flooring',
  finishes: 'Wall finishes',
} as const;
export type AttachmentTrade = keyof typeof ATTACHMENT_TRADES;
export const ATTACHMENT_TRADE_IDS = Object.keys(ATTACHMENT_TRADES) as AttachmentTrade[];

export const ATTACHMENT_RULES = {
  allowed: 'May go into the steel; how each hole is sealed and protected is still asked for',
  reviewed: 'Not into the steel, except where a complete and reviewed exception is entered',
  never: 'Never into the steel; an exception does not count',
} as const;
export type AttachmentRule = keyof typeof ATTACHMENT_RULES;

export const ATTACHMENT_POLICIES = {
  conventional: { label: 'Conventional attachment', text: 'Every trade may screw into the steel. The checks still ask how the holes are sealed and protected against corrosion.' },
  minimize: { label: 'Minimize penetrations', text: 'Only wall framing, inside and outside, may go into the steel. Everything else is fixed to that framing, or needs a reviewed exception.' },
  'no-incidental': { label: 'No incidental penetrations', text: 'Nothing is screwed into the steel to hold something, except where an exception is entered completely and reviewed.' },
  strict: { label: 'Strict shell preservation', text: 'Nothing is screwed into the steel. Exceptions do not count, even reviewed ones.' },
  custom: { label: 'Your own policy', text: 'You choose the rule for each trade.' },
} as const;
export type AttachmentPolicyKind = keyof typeof ATTACHMENT_POLICIES;
export const ATTACHMENT_POLICY_IDS = Object.keys(ATTACHMENT_POLICIES) as AttachmentPolicyKind[];
/** what the checks go by in a project where nobody has chosen */
export const DEFAULT_ATTACHMENT_POLICY: AttachmentPolicyKind = 'no-incidental';

export const SUPPORT_TRADES = ['plumbing-supports', 'electrical-supports'] as const;
export type SupportTrade = (typeof SUPPORT_TRADES)[number];
/** how pipes, or cables and boxes, are held at the containers, as entered */
export interface TradeSupport { held: LayerHold; document?: string; reviewedBy?: string }

export interface AttachmentPolicy {
  kind: AttachmentPolicyKind;
  /** only with `custom`; a trade left out follows the default */
  rules?: Partial<Record<AttachmentTrade, AttachmentRule>>;
  supports?: Partial<Record<SupportTrade, TradeSupport>>;
}
export const ATTACHMENT_TEXT_LENGTH = 300;

const FRAMING: ReadonlySet<AttachmentTrade> = new Set(['interior-framing', 'exterior-framing']);
export function attachmentRule(p: AttachmentPolicy | undefined, trade: AttachmentTrade): AttachmentRule {
  const kind = p?.kind ?? DEFAULT_ATTACHMENT_POLICY;
  if (kind === 'conventional') return 'allowed';
  if (kind === 'minimize') return FRAMING.has(trade) ? 'allowed' : 'reviewed';
  if (kind === 'strict') return 'never';
  return kind === 'custom' ? (p?.rules?.[trade] ?? 'reviewed') : 'reviewed';
}

const HOLDS: readonly string[] = ['shell-fastened', 'shell-bonded', 'framing', 'self-supporting', 'clamped'] satisfies LayerHold[];
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** From a file: a policy that cannot be read is left out whole, for half of one would accept or refuse the wrong things. */
export function parseAttachmentPolicy(v: unknown): { policy: AttachmentPolicy | null; bad: string[] } {
  if (!obj(v) || !(ATTACHMENT_POLICY_IDS as string[]).includes(v.kind as string)) return { policy: null, bad: ['attachmentPolicy'] };
  const bad: string[] = [];
  const policy: AttachmentPolicy = { kind: v.kind as AttachmentPolicyKind };
  if (v.rules !== undefined) {
    const entries = obj(v.rules) ? Object.entries(v.rules) : [['', '']];
    if (!entries.every(([k, r]) => Object.hasOwn(ATTACHMENT_TRADES, k as string) && Object.hasOwn(ATTACHMENT_RULES, r as string))) return { policy: null, bad: ['attachmentPolicy.rules'] };
    if (policy.kind === 'custom' && entries.length) policy.rules = Object.fromEntries(entries);
  }
  for (const [k, x] of Object.entries(obj(v.supports) ? v.supports : {})) {
    const text = (t: unknown) => t === undefined || (typeof t === 'string' && t.length <= ATTACHMENT_TEXT_LENGTH);
    if (!(SUPPORT_TRADES as readonly string[]).includes(k) || !obj(x) || !HOLDS.includes(x.held as string) || !text(x.document) || !text(x.reviewedBy)) { bad.push(`attachmentPolicy.supports.${k.slice(0, 40)}`); continue; }
    policy.supports = { ...policy.supports, [k]: { held: x.held as LayerHold, ...(x.document ? { document: x.document as string } : {}), ...(x.reviewedBy ? { reviewedBy: x.reviewedBy as string } : {}) } };
  }
  return { policy, bad };
}
