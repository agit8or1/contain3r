/** Florida's rules for a home elsewhere: a hint, never a result (directive of 2026-12-31, section 60). */
import { expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { codeCheck, editionFor, otherState, ruleKey, ruleStamp } from '../src/checks/code.js';

const at = (location?: string): Design => {
  const d = sampleDesign('two-bedroom')!;
  return location === undefined ? d : { ...d, conditions: { ...d.conditions, location: { value: location, source: 'own' } } };
};
it('reads the state at the end of the location, and only there', () => {
  const said = (x?: string) => otherState(at(x));
  expect(said('Athens, Clarke County, Georgia')).toBe('Georgia');
  expect(said('Austin, TX 78701')).toBe('Texas');
  expect(said('Austin, Texas, USA')).toBe('Texas');
  expect(said('Boise ID')).toBe('Idaho');
  for (const x of ['Jacksonville, Duval County, Florida (example)', 'Georgia Avenue, Orlando, FL', 'Washington County, Florida', 'near the lake', '', undefined]) expect(said(x), String(x)).toBeNull();
});
it('a rule somebody compared is met in Florida and left to a professional elsewhere', () => {
  const pack = editionFor('2027-06-01');
  const reviews = Object.fromEntries(pack.rules.map((r) => [ruleKey(pack, r), { by: 'Test', at: '2026-12-31', stamp: ruleStamp(r) }]));
  const met = (x: string) => codeCheck(at(x), pack, reviews).filter((r) => r.result === 'meets').length;
  expect(met('Tampa, Florida')).toBeGreaterThan(0);
  expect(met('Austin, Texas')).toBe(0);
});
