/**
 * What the trades worked out, recorded by the owner: load calculations and the plumber's design. The program reads none
 * of them. It keeps what each was made for, so that a later change to the design makes the record out of date
 * (directive of 2026-12-31, sections 3, 36 and 41).
 */
import { stateOf, type EngineeredRecord, type RecordState } from './approvals.js';
import { deviceDef, type DeviceType } from './devices.js';
import { fingerprint, structuralShape } from './structure.js';
import type { Design } from './types.js';

export const TRADE_RECORDS = {
  electrical: { label: 'Electrical load calculation', who: 'the electrician' },
  hvac: { label: 'Heating and cooling loads, and the units chosen from them', who: 'the HVAC contractor' },
  plumbing: { label: 'Pipe sizes, vents and where water and sewer come in', who: 'the plumber' },
} as const;
export type TradeRecordId = keyof typeof TRADE_RECORDS;
export const TRADE_RECORD_IDS = Object.keys(TRADE_RECORDS) as TradeRecordId[];
export type TradeRecords = Partial<Record<TradeRecordId, EngineeredRecord>>;
export const TRADE_REFERENCE_LENGTH = 300;

/** names, notes and times change no load and no pipe */
const bare = (d: Design, kinds: readonly string[], keep: (e: Record<string, unknown>) => boolean = () => true) =>
  Object.values(d.entities)
    .filter((e) => kinds.includes(e.kind) && keep(e as unknown as Record<string, unknown>))
    .map((e) => { const { updatedAt: _t, label: _l, notes: _n, auto: _a, ...rest } = e as unknown as Record<string, unknown>; void [_t, _l, _n, _a]; return rest; })
    .sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1));

/** what a record given today covers */
export function tradeBasis(d: Design, id: TradeRecordId): string {
  const c = d.conditions;
  const site = (...ids: (keyof NonNullable<Design['conditions']>)[]) => ids.map((k) => c?.[k]?.value ?? null);
  const shape = [structuralShape(d), d.levels, bare(d, ['wall'])];
  if (id === 'electrical') return fingerprint([shape, bare(d, ['device']), bare(d, ['furniture']).map((f) => [f.id, f.type]), d.energy ?? null, d.selections ?? null, site('power')]);
  if (id === 'hvac') return fingerprint([shape, bare(d, ['opening']), bare(d, ['outdoor']), bare(d, ['device'], (e) => deviceDef(e.type as DeviceType).group === 'hvac'), d.insulation ?? null, d.roofing?.system ?? null, d.energy ?? null, d.selections ?? null, site('location', 'facingDeg')]);
  return fingerprint([shape, bare(d, ['furniture']), d.foundation?.system ?? null, d.energy ?? null, site('waterSupply', 'sewer', 'sewerFt', 'sewerAwayFt', 'floorFt', 'gradeFt')]);
}
export const tradeRecord = (d: Design, id: TradeRecordId): RecordState => stateOf(d.tradeRecords?.[id], () => tradeBasis(d, id));
/** for a sentence; empty while the record counts or when there is none */
export const tradeRecordNote = (d: Design, id: TradeRecordId): string => (tradeRecord(d, id) === 'changed' ? `The design has changed since this was recorded: ask ${TRADE_RECORDS[id].who} whether it still applies, then confirm it.` : '');

/** From a file: what cannot be read is named in `bad` and left out. A record without what it covers does not count as one. */
export function parseTradeRecords(v: unknown): { records: TradeRecords | null; bad: string[] } {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { records: null, bad: ['tradeRecords'] };
  const records: TradeRecords = {};
  const bad: string[] = [];
  for (const [k, x] of Object.entries(v)) {
    const r = x as Partial<EngineeredRecord> | null;
    const ok = (TRADE_RECORD_IDS as string[]).includes(k) && r && typeof r === 'object' && typeof r.documented === 'boolean'
      && (r.reference === undefined || (typeof r.reference === 'string' && r.reference.length <= TRADE_REFERENCE_LENGTH))
      && (r.documented ? typeof r.fingerprint === 'string' && r.fingerprint.length <= 64 : true);
    if (!ok) { bad.push(`tradeRecords.${k.slice(0, 40)}`); continue; }
    records[k as TradeRecordId] = { documented: r.documented!, ...(r.reference ? { reference: r.reference } : {}), ...(r.documented ? { fingerprint: r.fingerprint! } : {}) };
  }
  return { records: Object.keys(records).length ? records : null, bad };
}
