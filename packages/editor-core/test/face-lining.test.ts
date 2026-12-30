import { describe, expect, it } from 'vitest';
import { emptyDesign, parseDesignFile, presetDesign, serializeDesignV4, type Design, type FaceLining } from '@contain3r/model/v4';
import { computeTakeoffV2, faceBuilds, insulationSurvey, shellSurvey } from '@contain3r/engine';
import { EditorStore, mirrorEntities, rotateEntities, setFaceLining } from '../src/index.js';

const DEEP: FaceLining = { framing: 'wood-stud', thicknessMm: 89, held: 'self-supporting' };
/** two 40 ft high cubes side by side, preset A: 38 mm of furring outside, 19 mm on the shared wall, 13 mm of board */
const pair = (): Design => {
  const d = emptyDesign('two');
  const levelId = d.levels[0]!.id;
  d.entities.a = { id: 'a', levelId, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', levelId, kind: 'container', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
  return { ...d, insulation: presetDesign('A') };
};
const store = () => new EditorStore(pair());
const build = (d: Design, id: string) => insulationSurvey(d).containers.find((c) => c.id === id)!.finished.build;
const total = (d: Design, item: string) => computeTakeoffV2(d).records.filter((r) => r.itemKey === item).reduce((n, r) => n + (r.required ?? 0), 0);

describe('framing of its own behind one wall', () => {
  it('by hand: only that side of that container gets deeper', () => {
    const s = store();
    const before = build(s.doc, 'a');
    // the shared wall of a is its S side
    expect(s.execute(setFaceLining('a', 'S', DEEP)).ok).toBe(true);
    const after = build(s.doc, 'a');
    expect(before).toMatchObject({ long1: 51, long2: 32, end1: 51, end2: 51 });
    expect(after).toEqual({ ...before, long2: 89 + 13 });
    expect(build(s.doc, 'b')).toEqual(build(pair(), 'b'));
    // plans, checks and 3D measure to the same faces
    expect(faceBuilds(s.doc).get('a')).not.toEqual(faceBuilds(pair()).get('a'));
  });
  it('quantities: the length of framing stays, and only that wall leaves the screws', () => {
    const s = store();
    const was = total(s.doc, 'framing.furring-strip');
    const screws = total(s.doc, 'fastener.furring-screw');
    s.execute(setFaceLining('a', 'S', DEEP));
    const studs = total(s.doc, 'framing.wood-stud-cavity');
    expect(studs).toBeGreaterThan(0);
    expect(total(s.doc, 'framing.furring-strip') + studs).toBeCloseTo(was, 6);
    expect(total(s.doc, 'fastener.furring-screw')).toBeCloseTo(screws - (studs * 12) / 16, 6);
    expect(total(s.doc, 'drywall.gypsum-board')).toBeCloseTo(total(pair(), 'drywall.gypsum-board'), 6);
  });
  it('the shell check sees that wall by itself', () => {
    const s = store();
    s.execute(setFaceLining('a', 'S', DEEP));
    const shared = shellSurvey(s.doc)!.attachments.filter((a) => /service cavity/i.test(a.layer) && a.surfaces.includes('shared-wall'));
    expect(shared.map((a) => a.state).sort()).toEqual(['failed', 'unverified']);
  });
  it('turns and is mirrored with its container: the deep wall stays the one between the two', () => {
    for (const change of [rotateEntities(['a', 'b']), rotateEntities(['a', 'b'], true), mirrorEntities(['a', 'b']), mirrorEntities(['a', 'b'], true)]) {
      const s = store();
      s.execute(setFaceLining('a', 'S', DEEP));
      const area = insulationSurvey(s.doc).finishedMm2;
      const screws = total(s.doc, 'fastener.furring-screw');
      expect(s.execute(change).ok).toBe(true);
      const c = insulationSurvey(s.doc).containers.find((x) => x.id === 'a')!;
      const b = c.finished.build;
      expect([b.long1, b.long2].sort((x, y) => x - y), change.label).toEqual([51, 102]);
      expect(insulationSurvey(s.doc).finishedMm2).toBeCloseTo(area, 3);
      expect(total(s.doc, 'fastener.furring-screw')).toBeCloseTo(screws, 6);
    }
  });
  it('one undo step, saved and opened again, taken back with null, refused for what is no container', () => {
    const s = store();
    const was = JSON.stringify(s.doc.insulation);
    s.execute(setFaceLining('a', 'S', DEEP));
    const parsed = parseDesignFile(serializeDesignV4(s.doc));
    expect(parsed.ok && parsed.design.insulation).toEqual(s.doc.insulation);
    s.undo();
    expect(JSON.stringify(s.doc.insulation)).toBe(was);
    s.execute(setFaceLining('a', 'S', DEEP));
    s.execute(setFaceLining('a', 'S', null));
    expect(s.doc.insulation!.faces).toBeUndefined();
    expect(s.execute(setFaceLining('nope', 'S', DEEP))).toMatchObject({ ok: false });
  });
});
