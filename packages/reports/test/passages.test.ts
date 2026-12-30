/** Owner's brief 2026-12-30, section 4: holes for pipes, cables and ducts are named, never added. */
import { describe, expect, it } from 'vitest';
import { wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { passageList } from '@contain3r/engine';
import { finishHome } from '../src/checks/generate.js';

const home: Design = finishHome(wizardDesign({ layout: 'side', storeys: 1, bedrooms: 2, bathrooms: 1 } as WizardOptions, new Date(0)), { electrical: true, hvac: true, space: false, weatherproofing: true }).design;
const count = (d: Design, what: RegExp) => passageList(d)!.passages.find((p) => what.test(p.what))?.count;

describe('holes that pipes, cables and ducts need', () => {
  it('counts them from what is drawn', () => {
    const drained = Object.values(home.entities).filter((e) => e.kind === 'furniture' && /^(sink|toilet|shower|bathtub|tub|vanity|washer)/.test(e.type));
    expect(drained.length).toBeGreaterThan(3);
    expect(count(home, /^Drains of fixtures/)).toBe(drained.length);
    expect(count(home, /^Refrigerant/)).toBeGreaterThan(0);
    expect(count(home, /^Exhaust/)).toBeGreaterThan(0);
    expect(count(home, /^Vents/)).toBeNull();
  });
  it('one fixture less is one drain less', () => {
    const toilet = Object.values(home.entities).find((e) => e.kind === 'furniture' && e.type === 'toilet')!;
    const { [toilet.id]: gone, ...entities } = home.entities;
    expect(gone).toBeDefined();
    expect(count({ ...home, entities }, /^Drains of fixtures/)).toBe(count(home, /^Drains of fixtures/)! - 1);
  });
  it('adds nothing to the design, and sets what was entered beside what is needed', () => {
    const before = JSON.stringify(home);
    const none = passageList(home)!;
    expect(JSON.stringify(home)).toBe(before);
    expect(none.kinds.every((k) => k.entered === 0 && k.needed > 0)).toBe(true);
    const d = structuredClone(home);
    d.weatherproofing!.penetrations.p = { id: 'p', kind: 'plumbing', count: 3, boot: true };
    expect(passageList(d)!.kinds.find((k) => k.kind === 'plumbing')).toMatchObject({ entered: 3, needed: none.kinds.find((k) => k.kind === 'plumbing')!.needed });
  });
  it('asks for nothing where nothing is drawn', () => {
    expect(passageList({ ...home, entities: {} })).toBeNull();
    const entities = Object.fromEntries(Object.entries(home.entities).filter(([, e]) => e.kind === 'container'));
    expect(passageList({ ...home, entities })!.passages.map((p) => p.kind)).toEqual(['electrical']);
  });
});
