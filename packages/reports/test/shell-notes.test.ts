/**
 * Owner's brief 2026-12-30, section 7: a home with nothing fastened to the container says so in the model, the material
 * list, the details and every note that is exported; and a deeper finish that takes the room beside a bed is seen.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, presetDesign, type Design, type InsulationDesign } from '@contain3r/model/v4';
import { computeTakeoffV2, shellSurvey, wallOptions } from '@contain3r/engine';
import { buildPlans, finishHome } from '../src/index.js';
import { findings } from '../src/checks/findings.js';
import { wallRemarks } from '../src/checks/service-space.js';
import { fiveSideHome } from './five-side-home.js';

/** words that only a fastening into the steel, or glue that carries, would bring into a document */
const PROHIBITED = /screwed into the container steel|furring to container|self-drilling|construction adhesive|adhesive bead|cladding attachment/i;
const at = new Date(0);
let now: Design;
let free: Design;
beforeAll(() => {
  now = { ...finishHome(fiveSideHome(), { electrical: true, hvac: true, space: false }).design, insulation: presetDesign('A') };
  free = { ...now, insulation: wallOptions(now)!.find((o) => o.id === 'hybrid')!.design };
}, 120_000);

const exported = (doc: Design): string => {
  const takeoff = computeTakeoffV2(doc);
  const project = { name: 'x', revision: 1, appVersion: 't' };
  const set = (parts?: ['details']) => buildPlans({ project, at, doc, takeoff, rooms: [], ...(parts ? { parts } : {}) });
  return [set(), set(['details'])].map((r) => JSON.stringify([r.doc, [...r.sheets.entries()]])).join('\n');
};
const said = (text: string) => [...new Set(text.match(new RegExp(PROHIBITED, 'gi')) ?? [])];

describe('nothing fastened to the container, in every place it is written', () => {
  it('model and material list', () => {
    expect(shellSurvey(free)!.attachments.filter((a) => a.held === 'shell-fastened' || a.held === 'shell-bonded')).toEqual([]);
    // "not decided" could mean the steel; a layer that rests between others, or a board on its framing, says so
    expect(shellSurvey(free)!.attachments.filter((a) => a.how === 'not decided').map((a) => `${a.system}: ${a.layer}`)).toEqual([]);
    expect(said(computeTakeoffV2(free).records.map((r) => JSON.stringify(r)).join('\n'))).toEqual([]);
  });
  it('plans, details and notes; the same search does find it in the home as it was', () => {
    expect(said(exported(now)).length).toBeGreaterThan(0);
    expect(said(exported(free))).toEqual([]);
  }, 180_000);
  it('the notes do not call it settled: what carries the layers is still named as open', () => {
    expect(exported(free)).toMatch(/not designed/);
  }, 120_000);
  it('every note begins as a sentence does, also when no layer is wrong and some are undocumented', () => {
    const notes = [...wallRemarks(now), ...wallRemarks(free)].map((r) => r.text);
    expect(notes.some((t) => /^For \d+ layers? nobody/.test(t))).toBe(true);
    expect(notes.filter((t) => /^[a-z]/.test(t))).toEqual([]);
  });
});

describe('a deeper finish', () => {
  /** every wall lining inside the steel `more` deeper */
  const deeper = (d: Design, more: number): Design => {
    const insulation = structuredClone(d.insulation!) as InsulationDesign;
    for (const s of Object.values(insulation.systems)) for (const l of s.layers) if (l.kind === 'service-cavity') l.thicknessMm = (l.thicknessMm ?? 0) + more;
    return { ...d, insulation };
  };
  const aboutBeds = (d: Design) =>
    findings(d, { takeoff: computeTakeoffV2(d) }).filter((x) => x.severity !== 'info' && x.ids.some((id) => { const e = d.entities[id]; return e?.kind === 'furniture' && /bed$|^bed/i.test(FURNITURE_DEFS[e.type].label); }));
  it('that takes the room beside a bed becomes a finding that names the bed; the bed is not made smaller or moved', () => {
    const d = deeper(now, 150);
    const before = new Set(aboutBeds(now).map((x) => `${x.rule}|${x.ids.join()}`));
    expect(aboutBeds(d).filter((x) => !before.has(`${x.rule}|${x.ids.join()}`)).length).toBeGreaterThan(0);
    expect(d.entities).toEqual(now.entities);
  });
});
