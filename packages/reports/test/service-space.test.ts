/** Owner's brief 2026-12-30, section 4: a shallow box, a drain thicker than its wall, and nothing passed on a guess. */
import { describe, expect, it } from 'vitest';
import { presetDesign, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { circuits, computeTakeoffV2 } from '@contain3r/engine';
import { EditorStore, mirrorEntities, setRaceways } from '@contain3r/editor-core';
import { finishHome } from '../src/checks/generate.js';
import { findings } from '../src/checks/findings.js';
import { boxFills, overallFit, racewaySides, serviceFits, serviceNotes } from '../src/checks/service-space.js';

const base: Design = finishHome(wizardDesign({ layout: 'side', storeys: 1, bedrooms: 3, bathrooms: 2, laundry: true } as WizardOptions, new Date(0)), { electrical: true, hvac: true, space: false }).design;
const deep = (mm: number | undefined): Design => {
  const ins = structuredClone(presetDesign('A'));
  for (const s of Object.values(ins.systems)) for (const l of s!.layers) if (l.kind === 'service-cavity') { if (mm === undefined) delete l.thicknessMm; else l.thicknessMm = mm; }
  return { ...base, insulation: ins };
};
const at = (d: Design, what: 'box' | 'drain', box?: number, cuIn?: number) => serviceFits(d, { ...(box ? { boxDepthMm: box } : {}), ...(cuIn ? { boxCuIn: cuIn } : {}) }).filter((x) => x.what === what && d.entities[x.hostId ?? '']?.kind === 'container');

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
  it('verifies a box only by the depth and the room inside it as entered, and fails it by a hair', () => {
    expect(at(deep(90), 'box').every((x) => x.status === 'unverified')).toBe(true);
    expect(at(deep(90), 'box', 90).filter((x) => x.status === 'verified').every((x) => { const e = deep(90).entities[x.id]; return e?.kind === 'device' && e.type === 'network'; })).toBe(true);
    expect(at(deep(90), 'box', 90, 100).every((x) => x.status === 'verified')).toBe(true);
    expect(at(deep(90), 'box', 90, 10).some((x) => x.status === 'failed')).toBe(true);
    expect(at(deep(90), 'box', 90.1).every((x) => x.status === 'failed')).toBe(true);
    expect(at(deep(undefined), 'box', 90).every((x) => x.status === 'unverified')).toBe(true);
  });
  it('stands in the list for information, with the things it is about', () => {
    const full = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) });
    const list = full(deep(38.1));
    const drain = list.find((x) => x.rule === 'services.drain-too-deep')!;
    expect(drain.severity).toBe('info');
    expect(drain.ids.length).toBeGreaterThan(0);
    expect(list.some((x) => x.rule.startsWith('shell.'))).toBe(true);
    const entered = { ...deep(90), insulation: { ...deep(90).insulation!, boxDepthMm: 60, boxCuIn: 100 } };
    expect(full(entered).some((x) => x.rule.startsWith('services.box'))).toBe(false);
  });
});

describe('what else the walls ask of cables', () => {
  it('counts the wires of a box by hand', () => {
    const fills = boxFills(base);
    const c = circuits(base).find((x) => x.wire === '12' && x.route.length > 1)!;
    // two cables of two wires, one for the grounds, two for the device, one for clamps: 8 × 2.25
    expect(fills.get(c.route[0]!.id)!.cuIn).toBe(18);
    // the last outlet has one cable: 6 × 2.25
    const last = c.route.at(-1)!;
    if (last.type.startsWith('outlet')) expect(fills.get(last.id)!.cuIn).toBe(13.5);
  });
  it('asks for steel plates in 38 mm framing and not in 89 mm, and names bends and cleanouts as open', () => {
    expect(serviceNotes(deep(38)).join(' ')).toMatch(/Steel plates.*0'-0 3\/8"/);
    expect(serviceNotes(deep(89)).join(' ')).not.toContain('Steel plates');
    expect(serviceNotes(deep(38)).join(' ')).toMatch(/tightest bend of the cable is not entered/);
    expect(serviceNotes(deep(38)).join(' ')).toMatch(/Cleanouts: none is drawn/);
    const d = deep(38);
    expect(serviceNotes({ ...d, insulation: { ...d.insulation!, cableBendMm: 50 } }).join(' ')).toMatch(/cannot turn/);
  });
  it('a raceway takes the boxes out of a shallow wall: no longer failed, never verified, one undo step, mirrored with its container', () => {
    const d = deep(38);
    const s = new EditorStore({ ...d, insulation: { ...d.insulation!, boxDepthMm: 60, boxCuIn: 100 } });
    const failed = () => serviceFits(s.doc).filter((x) => x.what === 'box' && x.status === 'failed' && s.doc.entities[x.hostId!]?.kind === 'container');
    const before = failed().map((x) => x.id);
    expect(before.length).toBeGreaterThan(0);
    expect(s.execute(setRaceways(racewaySides(s.doc))).ok).toBe(true);
    expect(failed()).toEqual([]);
    expect(serviceFits(s.doc).filter((x) => before.includes(x.id)).every((x) => x.status === 'unverified')).toBe(true);
    expect(s.execute(mirrorEntities(Object.values(s.doc.entities).filter((e) => e.kind !== 'join' && !(e.kind === 'opening' && e.hostId)).map((e) => e.id), true)).ok).toBe(true);
    expect(failed()).toEqual([]);
    s.undo();
    s.undo();
    expect(failed().map((x) => x.id)).toEqual(before);
  });
});
