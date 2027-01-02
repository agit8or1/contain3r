/** Who decides at a place (cost directive, sections 56 and 57). */
import { describe, expect, it } from 'vitest';
import { conditionDef, sampleDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { buildPlans, inFlorida, placeProfile } from '../src/index.js';

const at = (location?: string, more: Design['conditions'] = {}): Design => ({ ...structuredClone(sampleDesign('two-bedroom', new Date(0))!), conditions: { ...(location ? { location: { value: location, source: 'own' as const } } : {}), ...more } });
const JAX = /jacksonville|duval|st\. johns/i;
describe('who decides at this place', () => {
  it('takes nothing for Florida that is not said to be there', () => {
    for (const x of [undefined, 'Springfield', 'Jacksonville, NC', 'Austin, Texas', 'Miami, OH']) {
      const p = placeProfile(at(x), '2027-06-01');
      expect(inFlorida(at(x)), String(x)).toBe(false);
      expect(p.place).not.toBe('florida');
      expect(JSON.stringify(p.rows.filter((r) => r.id !== 'location')), String(x)).not.toMatch(/Florida|9th|Jacksonville/);
    }
    expect(placeProfile(at('Austin, Texas'), '2027-06-01').text).toContain('Texas');
  });
  it('keeps Jacksonville apart from the rest of Florida', () => {
    for (const x of ['Jacksonville, FL', 'Jacksonville, Duval County, Florida (example)', 'Jacksonville, Duval County, Florida 32202, USA']) expect(placeProfile(at(x), '2027-06-01').duval, x).toBe(true);
    for (const x of ['Tampa, FL', 'Miami, Florida', 'Jacksonville Beach, FL']) {
      const p = placeProfile(at(x), '2027-06-01');
      expect(p).toMatchObject({ place: 'florida', duval: false });
      expect(JSON.stringify(p.rows.filter((r) => r.id !== 'location'))).not.toMatch(JAX);
    }
  });
  it('the edition follows the day of the application', () => {
    const e = (day: string) => placeProfile(at('Tampa, FL'), day).rows.find((r) => r.id === 'edition')!.value;
    expect(e('2026-06-01')).toContain('8th');
    expect(e('2027-06-01')).toContain('9th');
  });
  it('fills in no value of the site, and shows who said one that is entered', () => {
    const p = placeProfile(at('Jacksonville, FL'), '2027-06-01');
    for (const r of p.rows) if (r.condition && r.condition !== 'location') expect(r, r.id).toMatchObject({ state: 'missing', value: '' });
    const q = placeProfile(at('Jacksonville, FL', { windMph: { value: 130, source: 'engineer' }, floodZone: { value: 'X', source: 'own' } }), '2027-06-01').rows;
    expect(q.find((r) => r.id === 'windMph')).toMatchObject({ state: 'official', value: '130 mph' });
    expect(q.find((r) => r.id === 'floodZone')).toMatchObject({ state: 'own' });
    for (const r of p.rows) if (r.condition) expect(conditionDef(r.condition).label.length).toBeGreaterThan(0);
  });
  it('is printed before the code check', () => {
    const doc = at('Tampa, FL');
    const s = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc, takeoff: computeTakeoffV2(doc), rooms: [], parts: ['costs'], checks: { code: { permitDate: '2027-06-01', reviews: {} } } }).doc.sections;
    const i = s.findIndex((x) => x.heading.startsWith('Who decides at this place'));
    expect(i).toBeGreaterThan(-1);
    expect(s[i + 1]!.heading).toMatch(/^Code check/);
    for (const r of s[i]!.table!.rows) expect(r.length).toBe(5);
  });
});
