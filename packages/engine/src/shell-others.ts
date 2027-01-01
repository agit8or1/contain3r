/**
 * What touches the container besides the layers of its lining (owner's brief 2026-12-30, section 1): the roof covering,
 * what hangs on the walls, pipes, cables and ducts through the steel, and bracing while steel is cut.
 *
 * The same words as shell.ts: failed goes into the steel without a complete and reviewed record; unverified is not
 * decided or not documented; verified names its document, which is no approval. Openings and steel cut away on purpose
 * are counted elsewhere. Only what is drawn or follows from what is drawn is listed.
 */
import { deviceDef, ATTACHMENT_TRADES, ATTACHMENT_TRADE_IDS, HOLD_LABELS, SUPPORT_TRADES, attachmentRule, type AttachmentRule, type AttachmentTrade, type SupportTrade, MEMBRANE_SYSTEMS, PENETRATION_LABELS, ROOF_SYSTEM_LABELS, type Design, type Penetration, type PenetrationKind } from '@contain3r/model/v4';
import { backingPlaces } from './backing.js';
import { plumbingPlan } from './plumbing.js';
import { attachmentText, shellSurvey, type ShellState } from './shell.js';

export interface ShellOther {
  id: string;
  area: 'roof' | 'hung' | 'support' | 'penetration' | 'bracing';
  /** whose fixing it is, for the policy of the project; absent for holes made on purpose and for bracing */
  trade?: AttachmentTrade;
  what: string;
  state: ShellState;
  text: string;
  /** what it is about on the drawing */
  ids: string[];
}

/** what the record of a hole through the steel still lacks; empty = complete and reviewed */
export const penetrationGaps = (p: Penetration): string[] => [
  ...(p.containerId ? [] : ['which container it is in']),
  ...(p.reason?.trim() ? [] : ['why it is needed']),
  ...(p.boot || p.sealant ? [] : ['how it is sealed']),
  ...(p.corrosion?.trim() ? [] : ['protection against corrosion']),
  ...(p.reviewedBy?.trim() ? [] : ['a review']),
];

function roof(d: Design): ShellOther[] {
  const r = d.roofing;
  if (!r) return [];
  const out: ShellOther[] = [];
  const put = (id: string, what: string, state: ShellState, text: string) => out.push({ id: `roof.${id}`, area: 'roof', trade: 'roofing', what, state, text, ids: [] });
  const rule = attachmentRule(d.attachmentPolicy, 'roofing');
  // with a deck of its own the fasteners end in the deck; without one the container roof is all there is under them
  const deck = r.system === 'over-roof' || !!r.deck?.enabled;
  const fastened = (id: string, what: string) =>
    deck
      ? put(id, what, 'unverified', 'It is fastened to the deck. How far its fasteners reach past the deck, and what holds the deck without the container roof, is not documented.')
      : rule === 'allowed'
        ? put(id, what, 'unverified', 'It is fastened into the steel roof of the container, which the policy of this project allows. How each hole is sealed and protected against corrosion is not documented.')
        : put(id, what, 'failed', 'It is fastened, and under it is only the steel roof of the container. A deck on a frame of its own, or a covering held another way, would spare the steel.');
  const covering = r.system === 'over-roof' ? r.overRoofCovering : MEMBRANE_SYSTEMS.has(r.system) ? 'membrane' : r.system === 'standing-seam' ? 'standing-seam' : undefined;
  const name = ROOF_SYSTEM_LABELS[r.system];
  if (r.system === 'over-roof') put('frame', name, 'unverified', 'How its frame stands on the containers or beside them is not designed.');
  if (covering === 'standing-seam') fastened('covering', r.system === 'over-roof' ? 'Metal covering of the over-roof' : name);
  if (covering === 'membrane') {
    const how = r.membrane?.attachment;
    const what = r.system === 'over-roof' ? 'Membrane of the over-roof' : name;
    if (how === 'mechanical') fastened('covering', what);
    else if (how === 'adhered') {
      const doc = r.uplift?.documented ? r.uplift.reference?.trim() : '';
      put('covering', what, doc ? 'verified' : 'unverified', doc ? `It is glued; what holds it against wind is documented in ${doc}.` : 'It is glued. No document shows that the glue holds on what is under it, against the wind of the place.');
    } else if (how === 'ballasted') put('covering', what, 'unverified', 'Stones or pavers hold it. Whether the container roof carries their weight is not documented.');
    else put('covering', what, 'unverified', 'How it is held is not chosen.');
  }
  for (const [id, what, part] of [['insulation', 'Insulation on the roof', r.insulation], ['cover-board', 'Cover board on the roof', r.coverBoard]] as const) {
    if (!part?.enabled) continue;
    if (part.fastenersPerBoard) fastened(id, what);
    else put(id, what, 'unverified', part.fastenersPerBoard === 0 ? 'No fasteners are counted, so it is glued or weighted. That it holds is not documented.' : 'How it is held is not entered.');
  }
  if (r.edge && r.system !== 'factory') put('edge', 'Metal at the roof edges', 'unverified', 'It is fastened, and into what is not said. The rail of the container behind it is steel.');
  if (r.gutters?.enabled) put('gutters', 'Gutters', 'unverified', 'What their hangers are fixed to is not said. The rail of the container behind them is steel.');
  return out;
}

const EQUIPMENT: ReadonlySet<string> = new Set(['waterHeater']);
function hung(d: Design): ShellOther[] {
  const by = new Map<string, { ids: string[]; open: number; at: string; trade: AttachmentTrade }>();
  for (const p of backingPlaces(d)) {
    // grab bars are only wanted by some; what is at no wall is not known to touch the steel
    if (!p.steel || p.why === 'grab') continue;
    const x = by.get(p.label) ?? { ids: [], open: 0, at: p.under, trade: d.entities[p.id]?.kind === 'device' || EQUIPMENT.has((d.entities[p.id] as { type?: string })?.type ?? '') ? 'equipment' : 'cabinets' };
    x.ids.push(p.id);
    if (!p.document) x.open++;
    by.set(p.label, x);
  }
  return [...by].map(([label, x]) => ({
    id: `hung.${label}`, area: 'hung', trade: x.trade, what: x.ids.length > 1 ? `${label} (${x.ids.length})` : label, ids: x.ids,
    state: x.open ? 'unverified' : 'verified',
    text: x.open ? `It is at a container ${x.at}. What it hangs on or is tied to, without the steel, is not documented${x.open < x.ids.length ? ` for ${x.open} of them` : ''}.` : 'Its backing is documented.',
  }));
}

const NEEDS: Readonly<Record<Exclude<PenetrationKind, 'roof'>, string>> = {
  plumbing: 'Water and drain pipes',
  electrical: 'Electrical feed and outdoor devices',
  hvac: 'Lines, vents and ducts to the outside',
};
function penetrations(d: Design): ShellOther[] {
  const own = Object.values(d.weatherproofing?.penetrations ?? {});
  const out: ShellOther[] = own.map((p) => {
    const gaps = penetrationGaps(p);
    const name = PENETRATION_LABELS[p.kind].split(' (')[0]!;
    return {
      id: `penetration.${p.id}`, area: 'penetration', what: `${name}${p.label ? `, ${p.label}` : ''}${p.count > 1 ? ` (${p.count})` : ''}`, ids: p.containerId && d.entities[p.containerId] ? [p.containerId] : [],
      state: gaps.length ? 'failed' : 'verified',
      text: gaps.length ? `A hole through the container. Its record lacks ${gaps.join(', ')}.` : `A hole through the container, recorded: ${p.reason}. Reviewed by ${p.reviewedBy}, as entered.`,
    };
  });
  const devices = Object.values(d.entities).filter((e) => e.kind === 'device');
  const of = (types: readonly string[]) => devices.filter((e) => types.includes(e.type)).map((e) => e.id);
  const need: Record<keyof typeof NEEDS, string[]> = {
    plumbing: plumbingPlan(d).fixtures.map((f) => f.id),
    electrical: of(['panel', 'outletOutdoor', 'lightOutdoor']),
    hvac: of(['miniSplit', 'exhaustFan', 'rangeHood', 'freshAir']),
  };
  for (const [kind, what] of Object.entries(NEEDS) as [keyof typeof NEEDS, string][])
    if (need[kind].length && !own.some((p) => p.kind === kind))
      out.push({ id: `penetration.${kind}`, area: 'penetration', what, ids: need[kind], state: 'unverified', text: 'They have to leave the container somewhere, and no place is decided. Nothing is added by itself: enter each hole under Weatherproofing, or lead them through an opening that is cut anyway.' });
  return out;
}

const SUPPORTED: Readonly<Record<SupportTrade, string>> = { 'plumbing-supports': 'What holds the pipes at the containers', 'electrical-supports': 'What holds cables and boxes at the containers' };
/** how pipes and cables are held: asked for once the project has chosen a policy */
function supports(d: Design): ShellOther[] {
  const p = d.attachmentPolicy;
  if (!p) return [];
  const used: Record<SupportTrade, string[]> = { 'plumbing-supports': plumbingPlan(d).fixtures.map((f) => f.id), 'electrical-supports': Object.values(d.entities).filter((e) => e.kind === 'device' && ['outlet', 'switch', 'light', 'alarm'].includes(deviceDef(e.type).group)).map((e) => e.id) };
  return SUPPORT_TRADES.filter((t) => used[t].length).map((trade): ShellOther => ({ id: `support.${trade}`, area: 'support', trade, what: SUPPORTED[trade], ids: used[trade], ...supportState(p.supports?.[trade], attachmentRule(p, trade)) }));
}
function supportState(s: NonNullable<NonNullable<Design['attachmentPolicy']>['supports']>[SupportTrade], rule: AttachmentRule): { state: ShellState; text: string } {
  if (!s) return { state: 'unverified', text: 'Nobody has said what they are fixed to.' };
  const how = `${HOLD_LABELS[s.held]}.`;
  const [doc, by] = [s.document?.trim(), s.reviewedBy?.trim()];
  if (s.held === 'shell-fastened') {
    if (rule === 'never') return { state: 'failed', text: `${how} The policy of this project allows no such hole.` };
    if (doc && by) return { state: 'verified', text: `${how} Sealing and protection against corrosion: ${doc}. Reviewed by ${by}, as entered.` };
    const gaps = [...(doc ? [] : ['a document for sealing and protection against corrosion']), ...(by ? [] : ['a review'])].join(' and ');
    return rule === 'allowed' ? { state: 'unverified', text: `${how} The policy of this project allows that. Still missing: ${gaps}.` } : { state: 'failed', text: `${how} Still missing: ${gaps}.` };
  }
  if (s.held === 'shell-bonded' && !doc) return { state: 'failed', text: `${how} Glue does not count without the approval of the adhesive for this coating, load and heat.` };
  return doc ? { state: 'verified', text: `${how} Documented in ${doc}.` } : { state: 'unverified', text: `${how} No document shows that it carries them.` };
}

function bracing(d: Design): ShellOther[] {
  const cut = Object.values(d.entities).filter((e) => e.kind === 'join' || (e.kind === 'opening' && 'hostId' in e && d.entities[e.hostId as string]?.kind === 'container'));
  return cut.length
    ? [{ id: 'bracing', area: 'bracing', what: 'Bracing while steel is cut', ids: cut.map((e) => e.id), state: 'unverified', text: 'No bracing is designed. It has to stand or be clamped, without welded tabs or bolts through steel that stays.' }]
    : [];
}

export const shellOthers = (d: Design): ShellOther[] => (Object.values(d.entities).some((e) => e.kind === 'container') ? [...roof(d), ...hung(d), ...supports(d), ...penetrations(d), ...bracing(d)] : []);

const RANK: Readonly<Record<ShellState, number>> = { failed: 3, unverified: 2, verified: 1, 'not-applicable': 0 };
/** One answer for the whole container: the worst of its lining and of all else that touches it. */
export const shellOverall = (d: Design): ShellState =>
  [shellSurvey(d)?.state ?? 'not-applicable', ...shellOthers(d).map((x) => x.state)].reduce<ShellState>((w, s) => (RANK[s] > RANK[w] ? s : w), 'not-applicable');

export interface PolicyRow {
  trade: AttachmentTrade;
  label: string;
  rule: AttachmentRule;
  /** the worst of its items; not-applicable: nothing of it is drawn or entered */
  state: ShellState;
  items: { what: string; state: ShellState; text: string }[];
}
/** Trade by trade: the rule of the project, and everything known to be fixed at the containers under it. */
export function policyRegister(d: Design): PolicyRow[] {
  const layers = (shellSurvey(d)?.attachments ?? []).filter((a) => a.state !== 'not-applicable');
  const others = shellOthers(d);
  return ATTACHMENT_TRADE_IDS.map((trade): PolicyRow => {
    const items = [
      ...layers.filter((a) => a.trades.includes(trade)).map((a) => ({ what: a.layer, state: a.state, text: attachmentText(a) })),
      ...others.filter((x) => x.trade === trade).map((x) => ({ what: x.what, state: x.state, text: `${x.what}. ${x.text}` })),
    ];
    return { trade, label: ATTACHMENT_TRADES[trade], rule: attachmentRule(d.attachmentPolicy, trade), state: items.reduce<ShellState>((w, x) => (RANK[x.state] > RANK[w] ? x.state : w), 'not-applicable'), items };
  });
}
/** what fails and what is open under the policy of the design */
export function policyCounts(d: Design): { failed: number; unverified: number } {
  const all = [...(shellSurvey(d)?.attachments ?? []), ...shellOthers(d)];
  return { failed: all.filter((x) => x.state === 'failed').length, unverified: all.filter((x) => x.state === 'unverified').length };
}
