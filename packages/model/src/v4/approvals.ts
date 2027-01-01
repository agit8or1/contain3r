/**
 * What a tick "engineered" was given for. The owner records that an engineer's design applies; the program keeps a
 * fingerprint of what the design was at that moment, and a later change to it makes the record out of date. It is the
 * owner's own record: nothing here says that a design is adequate.
 */
import { CONDITION_IDS, CONDITIONS } from './conditions.js';
import { fingerprint, structuralShape } from './structure.js';
import type { Design } from './types.js';

export interface EngineeredRecord {
  documented: boolean;
  reference?: string;
  /** of what it was given for; absent: ticked before the program kept it */
  fingerprint?: string;
}
/** none: not ticked; current: nothing it covers has changed; changed: something has; unrecorded: what it was given for is not known */
export type RecordState = 'none' | 'current' | 'changed' | 'unrecorded';

/** what the ground, wind, snow, earthquake and water ask of the home, as entered */
const loads = (d: Design) => CONDITION_IDS.filter((id) => ['ground', 'loads', 'water'].includes(CONDITIONS[id].group)).map((id) => [id, d.conditions?.[id]?.value ?? null]);

export function foundationBasis(d: Design): string {
  const { engineered: _e, pest: _p, moisture: _m, concreteWaste: _w, ...rest } = d.foundation ?? ({} as NonNullable<Design['foundation']>);
  void [_e, _p, _m, _w];
  return fingerprint([rest, structuralShape(d), loads(d), d.roofing ? [d.roofing.system, d.roofing.membrane?.ballastPsf ?? null] : null]);
}
export function upliftBasis(d: Design): string {
  const { uplift: _u, labor: _l, waste: _w, ...rest } = d.roofing ?? ({} as NonNullable<Design['roofing']>);
  void [_u, _l, _w];
  return fingerprint([rest, structuralShape(d).containers, loads(d)]);
}

export const stateOf = (r: EngineeredRecord | undefined, now: () => string): RecordState => (!r?.documented ? 'none' : r.fingerprint === undefined ? 'unrecorded' : r.fingerprint === now() ? 'current' : 'changed');
export const foundationRecord = (d: Design): RecordState => stateOf(d.foundation?.engineered, () => foundationBasis(d));
export const upliftRecord = (d: Design): RecordState => stateOf(d.roofing?.uplift, () => upliftBasis(d));

/** The record to keep when the owner changes it: a new tick covers the design as it is now, other edits leave what it covers alone. */
export function recorded(was: EngineeredRecord | undefined, is: EngineeredRecord, basis: () => string): EngineeredRecord {
  const { fingerprint: had, ...rest } = is;
  if (!is.documented) return rest;
  if (had !== undefined) return is;
  // only the reference of an old tick was typed: that does not say the design was looked at again
  if (was?.documented && was.fingerprint === undefined && was.reference !== is.reference) return rest;
  return { ...rest, fingerprint: basis() };
}
/** why a tick no longer counts, for a sentence; empty while it does or when there is none */
export const RECORD_NOTES: Readonly<Record<RecordState, string>> = {
  none: '',
  current: '',
  changed: 'The design has changed since the engineer’s document was recorded: ask the engineer whether it still applies, then confirm it.',
  unrecorded: 'It was ticked before the program kept what the document covers: confirm that it applies to the design as it is now.',
};
