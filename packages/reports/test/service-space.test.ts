/** Owner's brief 2026-12-30, section 4: a shallow box, a drain thicker than its wall, and nothing passed on a guess. */
import { describe, expect, it } from 'vitest';
import { presetDesign, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { finishHome } from '../src/checks/generate.js';
import { overallFit, serviceFits } from '../src/checks/service-space.js';

const base: Design = finishHome(wizardDesign({ layout: 'side', storeys: 1, bedrooms: 3, bathrooms: 2, laundry: true } as WizardOptions, new Date(0)), { electrical: true, hvac: true, space: false }).design;
const deep = (mm: number | undefined): Design => {
  const ins = structuredClone(presetDesign('A'));
  for (const s of Object.values(ins.systems)) for (const l of s!.layers) if (l.kind === 'service-cavity') { if (mm === undefined) delete l.thicknessMm; else l.thicknessMm = mm; }
  return { ...base, insulation: ins };
};
const at = (d: Design, what: 'box' | 'drain', box?: number) => serviceFits(d, box ? { boxDepthMm: box } : {}).filter((x) => x.what === what && d.entities[x.hostId ?? '']?.kind === 'container');

describe('what goes into a wall fits in it', () => {
  it('knows nothing without a build-up, and says what is missing', () => {
    const all = serviceFits(base);
    expect(all.some((x) => x.status === 'verified')).toBe(false);
    expect(overallFit(all)).toBe('unverified');
    expect(at(base, 'box')[0]!.missing).toContain('the depth of the service cavity');
  });
  it('fails a drain that is thicker than a 1½ in cavity', () => {
    const drains = at(deep(38.1), 'drain').filter((x) => x.needMm! > 38.1);
    expect(drains.length).toBeGreaterThan(0);
    expect(drains.every((x) => x.status === 'failed')).toBe(true);
  });
  it('does not verify a drain because the pipe alone would fit', () => {
    const drains = at(deep(140), 'drain');
    expect(drains.length).toBeGreaterThan(0);
    expect(drains.every((x) => x.status === 'unverified' && x.missing.length > 0)).toBe(true);
  });
  it('verifies a box only by the depth entered, and fails it by a hair', () => {
    expect(at(deep(90), 'box').every((x) => x.status === 'unverified')).toBe(true);
    expect(at(deep(90), 'box', 90).every((x) => x.status === 'verified')).toBe(true);
    expect(at(deep(90), 'box', 90.1).every((x) => x.status === 'failed')).toBe(true);
    expect(at(deep(undefined), 'box', 90).every((x) => x.status === 'unverified')).toBe(true);
  });
});
