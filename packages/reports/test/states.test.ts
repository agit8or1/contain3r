/** Owner's brief 2026-12-30, section 7: separate answers, and none that says more than the program knows. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, presetDesign, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { finishHome } from '../src/checks/generate.js';
import { findings } from '../src/checks/findings.js';
import { STATE_AREAS, areaStates, type StateArea } from '../src/checks/states.js';

const base: Design = finishHome(wizardDesign({ layout: 'side', storeys: 1, bedrooms: 3, bathrooms: 2, laundry: true } as WizardOptions, new Date(0)), { electrical: true, hvac: true, space: false }).design;
const states = (d: Design) => new Map(areaStates(d, findings(d, { takeoff: computeTakeoffV2(d) })).map((s) => [s.area, s]));

describe('eight separate answers', () => {
  it('a home where all fits is still not verified for what others decide', () => {
    const s = states(base);
    expect([...s.keys()]).toEqual([...STATE_AREAS]);
    expect(s.get('geometry')!.status).toBe('verified');
    for (const a of ['support', 'penetration', 'moisture', 'acoustics', 'utilities', 'regulatory'] as StateArea[]) expect(s.get(a)!.status, a).not.toBe('verified');
  });
  it('one failure stays in its own answer', () => {
    const s = states({ ...base, insulation: presetDesign('A') });
    expect(s.get('utilities')!.status).toBe('failed');
    expect(s.get('utilities')!.findings.length).toBeGreaterThan(0);
    expect(s.get('geometry')!.status).toBe('verified');
  });
  it('an empty page has nothing to answer', () => {
    expect([...states(emptyDesign()).values()].every((s) => s.status === 'not-applicable')).toBe(true);
  });
});
