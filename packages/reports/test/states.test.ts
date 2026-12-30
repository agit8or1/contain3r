/** Owner's brief 2026-12-30, section 7: separate answers, and none that says more than the program knows. */
import { describe, expect, it } from 'vitest';
import { SUPPORT_ITEMS, emptyDesign, presetDesign, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { computeTakeoffV2, shellSurvey, soundSurvey } from '@contain3r/engine';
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
  it('sound fails only where something drawn defeats what was chosen, and names it', () => {
    const p = soundSurvey(base).paths.find((x) => x.topic === 'airborne' && x.bridges.length)!;
    expect(p).toBeTruthy();
    const before = findings(base, { takeoff: computeTakeoffV2(base) }).filter((x) => x.rule.startsWith('sound.'));
    expect(before.length).toBeGreaterThan(0);
    expect(before.every((x) => x.rule === 'sound.bridge' && x.severity === 'info' && x.ids.length > 0)).toBe(true);
    expect(states(base).get('acoustics')!.status).toBe('unverified');
    const chosen: Design = { ...base, acoustics: { choices: Object.fromEntries(p.hosts.map((h) => [h, { measures: ['mineral-wool'] }])) } } as Design;
    const now = states(chosen).get('acoustics')!;
    const all = findings(chosen, { takeoff: computeTakeoffV2(chosen) });
    expect(now.status).toBe('failed');
    expect(now.findings.length).toBeGreaterThan(0);
    expect(now.findings.every((id) => all.find((x) => x.id === id)?.rule === 'sound.defeated')).toBe(true);
  });
  it('a documented lining does not make up for a roof screwed into the container', () => {
    const insulation = structuredClone(presetDesign('A'));
    for (const x of Object.values(insulation.systems)) for (const l of x!.layers) {
      if (['siding', 'ventilated-cavity', 'rigid-board', 'service-cavity'].includes(l.kind)) l.held = 'self-supporting';
      if (l.held) l.support = Object.fromEntries(SUPPORT_ITEMS.map((i) => [i, 'S-501']));
      if (l.kind === 'drywall') l.screwMm = 25;
    }
    const plain = emptyDesign();
    const d: Design = { ...plain, insulation, entities: { a: { id: 'a', levelId: plain.levels[0]!.id, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 } } };
    expect(shellSurvey(d)!.state).toBe('verified');
    expect(states(d).get('penetration')!.status).toBe('verified');
    const roofed: Design = { ...d, roofing: { system: 'standing-seam', config: 'flat', roofs: {}, openings: {} } as unknown as NonNullable<Design['roofing']> };
    const now = states(roofed).get('penetration')!;
    expect(now.status).toBe('failed');
    expect(now.text).toMatch(/standing-seam/i);
    expect(now.findings.length).toBeGreaterThan(0);
  });
  it('an empty page has nothing to answer', () => {
    expect([...states(emptyDesign()).values()].every((s) => s.status === 'not-applicable')).toBe(true);
  });
});
