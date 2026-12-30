import { describe, expect, it } from 'vitest';
import { emptyDesign, examplePanel, parseDesignFile, presetDesign, serializeDesignV4, type AcousticsDesign, type Design, type PanelTreatment } from '@contain3r/model/v4';
import { computeTakeoffV2, panelEstimate, soundSurvey } from '@contain3r/engine';
import { EditorStore, editAcoustics, freeInsulationOfShell } from '@contain3r/editor-core';
import { finishHome } from '../src/index.js';
import { fiveSideHome } from './five-side-home.js';

let made: Design | null = null;
const home = (): Design => (made ??= { ...finishHome(fiveSideHome(), { electrical: true, hvac: false, space: false }).design, insulation: presetDesign('A') });
const between = (d: Design, loud: string, quiet: string) => soundSurvey(d).paths.find((p) => p.loud.kind === loud && p.quiet.name === quiet)!;
const withChoice = (d: Design, hosts: string[], c: NonNullable<AcousticsDesign['choices']>[string]): Design => ({ ...d, acoustics: { choices: Object.fromEntries(hosts.map((h) => [h, c])) } });

describe('ways of noise into the bedrooms', () => {
  it('finds the wall between the theater and a bedroom first, and never passes it by itself', () => {
    const s = soundSurvey(home());
    expect(s.paths[0]!.loud.kind).toBe('theater');
    expect(s.state).toBe('unverified');
    expect(s.paths.every((p) => p.state === 'unverified' && p.reports.length === 0)).toBe(true);
    expect(s.rain?.rooms).toHaveLength(3);
    expect(`${s.text}${JSON.stringify(s.paths)}`).not.toMatch(/\bdB\b|STC \d|IIC \d/);
  });
  it('a lining screwed to the steel defeats what is chosen; free of the steel it is only not verified', () => {
    const p = between(home(), 'theater', 'Bedroom 2');
    expect(p.hosts[0]).toContain('|');
    const d = withChoice(home(), p.hosts, { measures: ['decoupled-framing'] });
    expect(between(d, 'theater', 'Bedroom 2').state).toBe('failed');
    expect(soundSurvey(d).state).toBe('failed');
    const s = new EditorStore(d);
    expect(s.execute(freeInsulationOfShell()).ok).toBe(true);
    expect(between(s.doc, 'theater', 'Bedroom 2')).toMatchObject({ state: 'unverified', bridges: [] });
  });
  it('a rating is shown only from a report a person compared, for every part of the boundary, and not over a bridge', () => {
    const s = new EditorStore(home());
    s.execute(freeInsulationOfShell());
    const p = between(s.doc, 'theater', 'Bedroom 2');
    const say = (matches: boolean) => between(withChoice(s.doc, p.hosts, { measures: ['decoupled-framing'], evidence: { report: 'Lab 12-345', rating: 'STC 55', ...(matches ? { matches } : {}) } }), 'theater', 'Bedroom 2');
    expect(say(false)).toMatchObject({ state: 'unverified', reports: [] });
    expect(say(true)).toMatchObject({ state: 'documented', reports: ['Lab 12-345: STC 55'] });
    // the home as a whole stays "not verified"
    expect(soundSurvey(withChoice(s.doc, p.hosts, { measures: ['decoupled-framing'], evidence: { report: 'x', matches: true } })).state).toBe('unverified');
  });
  it('a door and boxes face to face are named with the things to look at; a sealed door settles the door', () => {
    const p = between(home(), 'kitchen', 'Bedroom 2');
    const door = p.bridges.find((b) => /door/i.test(b.text))!;
    expect(home().entities[door.ids[0]!]!.kind).toBe('opening');
    expect(p.bridges.some((b) => /outlet or switch/i.test(b.text) && b.ids.length === 2)).toBe(true);
    const d = withChoice(home(), p.hosts, { measures: ['sealed-door'] });
    expect(between(d, 'kitchen', 'Bedroom 2').bridges.some((b) => /door/i.test(b.text))).toBe(false);
  });
  it('machines that shake are a way of their own: a quiet wall does not settle them', () => {
    const d: Design = emptyDesign('laundry');
    const levelId = d.levels[0]!.id;
    d.entities.a = { id: 'a', levelId, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    d.entities.b = { id: 'b', levelId, kind: 'container', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
    d.entities.bed = { id: 'bed', levelId, kind: 'furniture', type: 'bedQueen', cx: 0, cy: 0, rot: 0 };
    d.entities.w = { id: 'w', levelId, kind: 'furniture', type: 'washer', cx: 0, cy: 2438, rot: 0 };
    expect(soundSurvey(d).paths.map((p) => p.topic).sort()).toEqual(['airborne', 'vibration']);
    expect(soundSurvey(d).text).toContain('1 boundary');
    const quiet = withChoice(d, ['a|b'], { measures: ['mineral-wool'], evidence: { report: 'x', matches: true } });
    expect(soundSurvey(quiet).paths.find((p) => p.topic === 'vibration')!.state).toBe('unverified');
  });
  it('no bedroom: it does not apply', () => expect(soundSurvey(emptyDesign('none')).state).toBe('not-applicable'));
});

describe('a mat for ringing steel', () => {
  /** one 40 ft high cube, one long side by hand from its inside size */
  const box = (panel: Partial<PanelTreatment>): Design => {
    const d = emptyDesign('box');
    d.entities.a = { id: 'a', levelId: d.levels[0]!.id, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    return { ...d, acoustics: { panel: { ...examplePanel(), ...panel } } };
  };
  it('by hand: whole packs after waste, weight and work of what is covered', () => {
    const e = panelEstimate(box({ spots: [{ containerId: 'a', at: 'N', sharePct: 25 }], wastePct: 10, lbPerSf: 0.5, hoursPer100Sf: 2, hourCents: 5000 }))!;
    // 12,032 × 2,698 mm inside: 349.4 sq ft
    const quarter = (12_032 * 2_698) / 92_903.04 / 4;
    expect(e.areaSf).toBeCloseTo(quarter, 1);
    expect(e.packs).toBe(Math.ceil((quarter * 1.1) / 36));
    expect(e.materialCents).toBe(e.packs * 6995);
    expect(e.weightLb).toBeCloseTo(quarter * 0.5, 1);
    expect(e.labourCents! / 100).toBeCloseTo((quarter / 100) * 2 * 50, 0);
  });
  it('what is not entered stays named and is not guessed', () => {
    const e = panelEstimate(box({ spots: [{ containerId: 'a', at: 'roof', sharePct: 100 }] }))!;
    expect(e).toMatchObject({ weightLb: null, hours: null, labourCents: null });
    expect(e.open).toEqual(expect.arrayContaining(['waste', 'weight', 'hours of work', 'hourly rate']));
    expect(e.missing).toHaveLength(8);
    expect(e.refused).toHaveLength(3);
  });
  it('never enters the quantities, whatever is documented', () => {
    const d = box({ spots: [{ containerId: 'a', at: 'N', sharePct: 50 }], trial: 'x', documents: { location: 'x', fire: 'x', emissions: 'x', temperature: 'x', overhead: 'x', coating: 'x', moisture: 'x', warranty: 'x' } });
    const bare = { ...d };
    delete bare.acoustics;
    expect(computeTakeoffV2(d).records.map((r) => [r.itemKey, r.required])).toEqual(computeTakeoffV2(bare).records.map((r) => [r.itemKey, r.required]));
  });
  it('one undo step, saved and opened again; a wrong entry is left out of the file with a warning', () => {
    const s = new EditorStore(box({}));
    s.execute(editAcoustics('pack', (a) => void (a.panel!.packCents = 5000)));
    const p = parseDesignFile(serializeDesignV4(s.doc));
    expect(p.ok && p.design.acoustics).toEqual(s.doc.acoustics);
    s.undo();
    expect(s.doc.acoustics!.panel!.packCents).toBe(6995);
    expect(s.execute(editAcoustics('bad', (a) => void (a.panel!.packSf = 0)))).toMatchObject({ ok: false });
    s.execute(editAcoustics('remove', (a) => void delete a.panel));
    expect('acoustics' in s.doc).toBe(false);
  });
});
