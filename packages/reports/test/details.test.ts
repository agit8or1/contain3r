import { beforeAll, describe, expect, it } from 'vitest';
import { FACE_SIDES, emptyDesign, parseDesignFile, presetDesign, serializeDesignV4, type Design, starterWeatherproofing } from '@contain3r/model/v4';
import { assemblySchedule, backingPlaces, boardSeams, computeTakeoffV2, reachPlaces, wallOptions } from '@contain3r/engine';
import { EditorStore, setBacking } from '@contain3r/editor-core';
import { BUILD_PLAN_PARTS, EXTRA_PLAN_PARTS, buildPlans, finishHome, type BuildPlanPart } from '../src/index.js';
import { detailNotice, wallDetails } from '../src/details.js';
import { fiveSideHome } from './five-side-home.js';

const len = (mm: number) => `${Math.round(mm)}mm`;
let now: Design;
let hybrid: Design;
beforeAll(() => {
  now = { ...finishHome(fiveSideHome(), { electrical: true, hvac: true, space: false }).design, insulation: presetDesign('A') };
  hybrid = { ...now, insulation: wallOptions(now)!.find((o) => o.id === 'hybrid')!.design };
}, 120_000);
const words = (d: Design, id: string) => wallDetails(d, len).find((x) => x.id === id)!.part.draw(1 / 4, 1).flatMap((p) => (p.t === 'text' ? [p.text] : []));

describe('details drawn from the layers', () => {
  it('has every detail the brief names', () => expect(wallDetails(now, len).map((x) => x.id)).toEqual(['plan', 'base', 'head', 'ceiling', 'corner', 'opening', 'sill', 'rails', 'joint', 'backing', 'wet']));
  it('says at windows and rails what water, air and warmth leave open, and stops saying it when a seal is entered', () => {
    expect(words(now, 'sill')).toContain('Seal and flashing: not chosen');
    expect(wallDetails(now, len).find((x) => x.id === 'sill')!.open.join(' ')).toMatch(/water at the window: .*warmth at the window: /);
    const wp = starterWeatherproofing();
    const sealed: Design = { ...now, weatherproofing: { ...wp, joints: { ...wp.joints, window: { enabled: true, sealant: 'silicone', flashing: 'flexible' } } } };
    expect(words(sealed, 'sill').join(' ')).not.toContain('Seal and flashing: not chosen');
    expect(wallDetails(sealed, len).find((x) => x.id === 'sill')!.open.join(' ')).not.toMatch(/water at the window/);
    expect(words(now, 'rails').join(' ')).toMatch(/Top rail: typical size/);
  });
  it('draws the corrugation that is entered, and says so; without one it is a typical size', () => {
    const wp = starterWeatherproofing();
    const wallProfile = { pitchMm: 200, depthMm: 50, outerFlatMm: 70, innerFlatMm: 60, source: 'maker’s drawing 7' };
    const own: Design = { ...now, weatherproofing: { ...wp, wallProfile } };
    /** the line of the steel across the wall: open, and the thickest */
    const steel = (d: Design) => wallDetails(d, len).find((x) => x.id === 'plan')!.part.draw(1, 1).flatMap((p) => (p.t === 'poly' && !p.closed && p.w === 0.6 ? [p.pts] : []))[0]!;
    const deep = (d: Design) => Math.max(...steel(d).map((p) => p.x)) - Math.min(...steel(d).map((p) => p.x));
    expect([deep(now), deep(own)]).toEqual([36, 50]);
    // flat toward the room, then the slope, then the outer flat: 60, 35, 70, 35 on a pitch of 200
    expect(steel(own).slice(0, 5).map((p) => [p.x + 0, p.y])).toEqual([[0, 0], [0, 60], [-50, 95], [-50, 165], [0, 200]]);
    expect(detailNotice(own)).toContain('maker’s drawing 7');
    expect(detailNotice(now)).toContain('typical size');
  });
  it('writes the thickness and hold of each layer as entered, and names what is not', () => {
    const w = words(now, 'plan').join('\n');
    expect(w).toMatch(/drywall, 13mm/i);
    expect(w).toMatch(/service cavity.*38mm; screwed into the container steel, as its quantities count it/i);
    expect(w).toContain('thickness not entered');
    expect(wallDetails(now, len).every((x) => x.open.length > 0)).toBe(true);
  });
  it('a size has only entered layers in it, and each title names its build-up of the schedule', () => {
    const marks = assemblySchedule(hybrid).map((b) => b.mark);
    const plan = words(hybrid, 'plan');
    // 38 mm of framing and 13 mm of board; the finish has no thickness
    expect(plan).toContain('51mm and the finish inside the steel');
    expect(plan.some((t) => /^Rib and valley, from above: BU\d+$/.test(t))).toBe(true);
    const wet = words(hybrid, 'wet').find((t) => t.startsWith('Behind a sink'))!;
    const deep = assemblySchedule(hybrid).find((b) => b.own)!;
    expect(assemblySchedule(hybrid).filter((b) => b.own).map((b) => b.mark)).toContain(wet.split(': ')[1]);
    expect(deep.insideMm).toBe(102);
    for (const x of wallDetails(hybrid, len)) for (const m of (words(hybrid, x.id).join(' ').match(/BU\d+/g) ?? [])) expect(marks).toContain(m);
  });
  it('the wet wall takes the deep side; without one it says that the drain does not fit', () => {
    expect(Object.values(hybrid.insulation!.faces!).some((f) => FACE_SIDES.some((s) => f[s]))).toBe(true);
    expect(words(hybrid, 'wet')).toContain('Drain 48mm in 89mm');
    expect(words(now, 'wet')).toContain('Drain 48mm: does not fit in 38mm');
  });
  it('a layer whose support nobody documented is marked, and a second frame is named as not drawn', () => {
    const plan = wallDetails(hybrid, len)[0]!.part.draw(1 / 4, 1);
    const c = plan.find((p) => p.t === 'text' && /service cavity/i.test(p.text));
    expect(c).toMatchObject({ color: '#b45309' });
    expect(c && 'text' in c && c.text).toContain('on a second frame, not designed');
  });
  it('is a sheet of its own when asked for, and not in the full package yet', () => {
    const make = (parts?: ['details']) => buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: hybrid, takeoff: computeTakeoffV2(hybrid), rooms: [], ...(parts ? { parts } : {}) });
    const r = make(['details']);
    expect([...r.sheets.keys()]).toEqual(['details-0']);
    const heads = r.doc.sections.map((s) => s.heading);
    expect(heads).toContain('Wall, floor edge and ceiling details');
    expect(heads).toContain('What needs something solid behind it');
    expect(JSON.stringify(r.doc.sections)).not.toMatch(/undefined|NaN/);
    expect([...make().sheets.keys()].some((k) => k.startsWith('details'))).toBe(false);
  }, 60_000);
  it('no insulation: nothing is drawn', () => {
    const d = { ...now };
    delete d.insulation;
    expect(wallDetails(d, len)).toEqual([]);
    expect(wallDetails(emptyDesign('x'), len)).toEqual([]);
  });
});

describe('before the walls are closed', () => {
  const spaced = (spacingIn: number | null): Design => {
    const ins = structuredClone(presetDesign('A'));
    for (const s of Object.values(ins.systems)) for (const l of s.layers) if (l.kind === 'service-cavity') { if (spacingIn) l.spacingIn = spacingIn; else delete l.spacingIn; }
    return { ...now, insulation: ins };
  };
  const states = (d: Design) => [...new Set(boardSeams(d).map((x) => x.state))];
  it('edges of 4 ft boards fall on framing at 16 and 24 in, not at 20 in, and are open when no spacing is entered', () => {
    expect(states(spaced(16))).toEqual(['lands']);
    expect(states(spaced(24))).toEqual(['lands']);
    // 48 / 20 = 2.4 bays
    expect(states(spaced(20))).toEqual(['bare']);
    expect(states(spaced(null))).toEqual(['open']);
  });
  it('board with no framing behind it is named', () => {
    const d = spaced(16);
    for (const s of Object.values(d.insulation!.systems)) for (const l of s.layers) if (l.kind === 'service-cavity') l.framing = 'none';
    expect(states(d)).toEqual(['bare']);
  });
  it('valves and traps behind a finish are listed with their mark', () => {
    const r = reachPlaces(now);
    expect(r.map((x) => now.entities[x.id]!.kind === 'furniture' && (now.entities[x.id] as { type: string }).type).sort()).toEqual(['bathtub', 'showerLarge', 'washer']);
    expect(r.every((x) => /^P\d+$/.test(x.mark))).toBe(true);
  });
});

describe('something solid behind what hangs', () => {
  it('is open for each until a person names where it is designed; saved, undone, and gone with the item', () => {
    const s = new EditorStore(now);
    const list = backingPlaces(now);
    const screen = list.find((p) => p.label === 'Theater Screen')!;
    expect(screen).toMatchObject({ why: 'hangs', under: 'wall', document: null });
    expect(list.filter((p) => p.label.startsWith('Ceiling fan')).every((p) => p.under === 'ceiling' && /not the board/.test(p.text))).toBe(true);
    // in preset A the framing of a lining is itself screwed to the steel
    expect(list.find((p) => p.steel && p.under === 'wall')!.text).toContain('fastened into the steel now');
    expect(s.execute(setBacking(screen.id, 'Drawing S-12')).ok).toBe(true);
    expect(backingPlaces(s.doc).find((p) => p.id === screen.id)).toMatchObject({ document: 'Drawing S-12', text: 'Backing: Drawing S-12.' });
    const p = parseDesignFile(serializeDesignV4(s.doc));
    expect(p.ok && p.design.backing).toEqual({ [screen.id]: 'Drawing S-12' });
    s.undo();
    expect(s.doc.backing).toBeUndefined();
    expect(s.execute(setBacking('nothing', 'x'))).toMatchObject({ ok: false });
  });
});

it('gives no two sheets of a full set with details the same number', () => {
  const d = { ...hybrid, name: 'x' };
  const parts = [...Object.keys(BUILD_PLAN_PARTS), ...Object.keys(EXTRA_PLAN_PARTS)] as BuildPlanPart[];
  const { sheets } = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts });
  const numbers = [...sheets.values()].map((s) => s.number);
  expect(numbers.length).toBeGreaterThan(12);
  expect(numbers.filter((n, i) => numbers.indexOf(n) !== i)).toEqual([]);
}, 120_000);
