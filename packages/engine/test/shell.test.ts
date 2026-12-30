import { describe, expect, it } from 'vitest';
import { SUPPORT_ITEMS, emptyDesign, insulationDesignSchema, presetDesign, type Design, type InsulationDesign, type InsulationLayer, type LayerHold } from '@contain3r/model/v4';
import { computeTakeoffV2, insulationSurvey, shellPreview, shellSurvey, supportItems, tipClearanceMm } from '../src/index.js';

const home = (change?: (d: InsulationDesign) => void, main: 'A' | 'B' = 'A'): Design => {
  const d = emptyDesign();
  d.entities.a = { id: 'a', levelId: d.levels[0]!.id, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  const insulation = structuredClone(presetDesign(main));
  change?.(insulation);
  return { ...d, insulation };
};
const layers = (d: InsulationDesign, kind: InsulationLayer['kind']) => Object.values(d.systems).flatMap((s) => s.layers.filter((l) => l.kind === kind));
const hold = (held: LayerHold, ...kinds: InsulationLayer['kind'][]) => (d: InsulationDesign) => { for (const k of kinds) for (const l of layers(d, k)) l.held = held; };
const rows = (d: Design, layer: RegExp) => shellSurvey(d)!.attachments.filter((a) => layer.test(a.layer));
const items = (d: Design) => new Map(computeTakeoffV2(d).records.map((r) => [r.itemKey, r]));
/** everything free of the steel, documented, with screws that end in the framing */
const complete = (d: InsulationDesign) => {
  hold('self-supporting', 'siding', 'ventilated-cavity', 'rigid-board', 'service-cavity')(d);
  for (const s of Object.values(d.systems)) for (const l of s.layers) {
    if (l.held) l.support = Object.fromEntries(SUPPORT_ITEMS.map((i) => [i, 'S-501']));
    if (l.kind === 'drywall') l.screwMm = 25;
  }
};

describe('what is fastened to the container', () => {
  it('a design from before is flagged and its quantities stay as they were', () => {
    for (const main of ['A', 'B'] as const) {
      const d = home(undefined, main);
      expect(shellSurvey(d)!.state).toBe('failed');
      expect(rows(d, /service cavity/i).every((a) => a.state === 'failed' && /screwed into the container steel/.test(a.text))).toBe(true);
      expect(items(d).has('fastener.furring-screw')).toBe(true);
      expect(items(d).has('adhesive.construction')).toBe(true);
    }
  });
  it('siding without a stated support is not passed', () => {
    const [a] = rows(home(), /siding/i);
    expect(a).toMatchObject({ held: null, state: 'unverified' });
  });
  it('free of the steel: no screw and no glue into it, and the support is named as unresolved', () => {
    const m = items(home(hold('self-supporting', 'siding', 'ventilated-cavity', 'rigid-board', 'service-cavity')));
    for (const k of ['fastener.furring-screw', 'adhesive.construction', 'fastener.cladding-attachment', 'fastener.insulation-board']) expect(m.has(k), k).toBe(false);
    for (const k of ['support.lining', 'support.ceiling', 'support.cladding', 'support.insulation-board']) expect(m.has(k), k).toBe(true);
    expect(m.has('framing.furring-strip')).toBe(true);
  });
  it('a support without its parts documented is not passed; an unsupported ceiling says so', () => {
    const d = home(hold('self-supporting', 'service-cavity'));
    const ceiling = rows(d, /service cavity/i).find((a) => a.surfaces.includes('roof'))!;
    expect(ceiling.state).toBe('unverified');
    expect(ceiling.missing).toEqual(supportItems('self-supporting', false, false));
    expect(ceiling.text).toMatch(/table or calculation for its height or span/);
  });
  it('glue alone fails without an approval, and says when it is overhead', () => {
    const d = home(hold('shell-bonded', 'service-cavity'));
    expect(rows(d, /service cavity/i).every((a) => a.state === 'failed')).toBe(true);
    expect(rows(d, /service cavity/i).some((a) => /overhead/.test(a.text))).toBe(true);
    expect(items(d).has('adhesive.construction')).toBe(false);
    expect(items(d).has('adhesive.structural-bond')).toBe(true);
  });
  it('the tip of a screw that reaches a rib fails, one that ends in the framing passes', () => {
    // 38 mm of framing behind a 13 mm board: 48 mm long ends 3 mm before the steel, 49 mm is too long
    expect(tipClearanceMm(48, 13, 38)).toBe(0);
    const board = (mm: number) => rows(home((d) => { for (const l of layers(d, 'drywall')) l.screwMm = mm; for (const s of Object.values(d.systems)) if (s.id !== 'main') s.layers = s.layers.filter((l) => l.kind !== 'drywall'); }), /drywall/i);
    expect(board(48).map((a) => a.state)).toEqual(['verified']);
    expect(board(49).map((a) => a.state)).toEqual(['failed']);
    expect(rows(home(), /drywall/i).every((a) => a.state === 'unverified')).toBe(true);
    // the framing it is screwed to is itself on the steel: it is not called independent
    expect(rows(home(), /drywall/i).every((a) => a.held === null && a.how === 'screwed to the framing behind it')).toBe(true);
  });
  it('an exception counts only when it is complete and reviewed', () => {
    const with_ = (more: object) => home((d) => { d.shellExceptions = Object.fromEntries(Object.values(d.systems).flatMap((s) => s.layers.filter((l) => l.kind === 'service-cavity').map((l) => [`x-${s.id}`, { systemId: s.id, layerId: l.id, location: 'North wall', reason: 'No room for a frame', ...more }]))); });
    expect(rows(with_({}), /service cavity/i)[0]).toMatchObject({ state: 'failed', text: expect.stringMatching(/lacks how it is sealed, protection against corrosion, a review/) });
    expect(rows(with_({ sealing: 'S-1', corrosion: 'S-2', reviewedBy: 'Engineer, 2027-01-04' }), /service cavity/i).every((a) => a.state === 'verified' && a.exceptionId)).toBe(true);
  });
  it('passes only when every layer is documented, and one missing part takes the pass away', () => {
    expect(shellSurvey(home(complete))!.state).toBe('verified');
    const s = shellSurvey(home((d) => { complete(d); delete layers(d, 'siding')[0]!.support!.lateral; }))!;
    expect(s.state).toBe('unverified');
    expect(s.counts.unverified).toBe(1);
  });
  it('is kept when saved, and a design without the new fields reads as before', () => {
    const d = structuredClone(presetDesign('A'));
    expect(insulationDesignSchema.parse(d)).toEqual(d);
    complete(d);
    d.shellExceptions = { x: { systemId: 'main', layerId: 'l1', location: 'Door head', reason: 'Awning' } };
    expect(insulationDesignSchema.parse(d)).toEqual(d);
  });
  it('without an insulation design it is not decided, and never read as nothing wrong', () => {
    const d = home();
    delete d.insulation;
    expect(shellSurvey(d)).toMatchObject({ state: 'unverified', counts: { unverified: 1 } });
    expect(items(d).has('fastener.furring-screw')).toBe(true);
    expect(shellSurvey(emptyDesign())).toBeNull();
  });
  it('the change of an existing home: nothing fails, supports are missing, no room gets smaller, the design is not touched', () => {
    const d = home();
    const was = JSON.stringify(d);
    const p = shellPreview(d)!;
    expect(p.before.counts.failed).toBeGreaterThan(0);
    expect(p.after.counts.failed).toBe(0);
    expect(p.after.state).toBe('unverified');
    expect(JSON.stringify(d)).toBe(was);
    const next = { ...d, insulation: p.design };
    expect(insulationSurvey(next).finishedMm2).toBe(insulationSurvey(d).finishedMm2);
    expect([...items(next).keys()].filter((k) => /furring-screw|adhesive|cladding-attachment/.test(k))).toEqual([]);
    expect(shellPreview(next)).toBeNull();
  });
  it('the change leaves what somebody decided, and what has an exception', () => {
    const d = home((x) => { hold('clamped', 'siding')(x); const l = x.systems.main!.layers.find((y) => y.kind === 'service-cavity')!; x.shellExceptions = { a: { systemId: 'main', layerId: l.id, location: 'North wall', reason: 'Existing' } }; });
    const main = shellPreview(d)!.design.systems.main!.layers;
    expect(main.find((l) => l.kind === 'siding')!.held).toBe('clamped');
    expect(main.find((l) => l.kind === 'service-cavity')!.held).toBeUndefined();
    expect(main.find((l) => l.kind === 'rigid-board')!.held).toBe('self-supporting');
  });
});
