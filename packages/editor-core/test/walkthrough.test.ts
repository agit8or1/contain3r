/** Saved walkthrough viewpoints and tours (§8): one undo step each, kept in the file, validated on load. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, parseDesignFile, serializeDesignV4, validateDesign, WALKTHROUGH_LIMITS, type Viewpoint } from '@contain3r/model/v4';
import { EditorStore, addLevel, deleteLevel, deleteTour, deleteViewpoint, renameViewpoint, saveTour, saveViewpoint } from '../src/index.js';

function store() {
  const s = new EditorStore(emptyDesign('tours'));
  const g = s.doc.levels[0]!.id;
  const vp = (id: string, levelId = g): Viewpoint => ({ id, name: `View ${id}`, levelId, x: 1000, y: -500, yawDeg: 90, pitchDeg: -10 });
  return { s, g, vp };
}

describe('viewpoints', () => {
  it('save, replace, rename, delete — each one undo step; the empty section is removed', () => {
    const { s, vp } = store();
    expect(s.doc.walkthrough).toBeUndefined();
    expect(s.execute(saveViewpoint(vp('a'))).ok).toBe(true);
    expect(s.doc.walkthrough!.viewpoints).toEqual([vp('a')]);
    expect(s.execute(saveViewpoint({ ...vp('a'), x: 2000, yawDeg: -90, pitchDeg: 120 })).ok).toBe(true);
    expect(s.doc.walkthrough!.viewpoints).toEqual([{ ...vp('a'), x: 2000, yawDeg: 270, pitchDeg: WALKTHROUGH_LIMITS.maxPitchDeg }]); // normalised, clamped
    expect(s.execute(renameViewpoint('a', '  Kitchen  ')).ok).toBe(true);
    expect(s.doc.walkthrough!.viewpoints[0]!.name).toBe('Kitchen');
    expect(s.execute(renameViewpoint('a', '   ')).ok).toBe(false);
    expect(s.execute(deleteViewpoint('a')).ok).toBe(true);
    expect(s.doc.walkthrough).toBeUndefined();
    s.undo();
    expect(s.doc.walkthrough!.viewpoints[0]!.name).toBe('Kitchen');
    s.undo();
    s.undo();
    expect(s.doc.walkthrough!.viewpoints[0]!.x).toBe(1000);
    s.undo();
    expect(s.doc.walkthrough).toBeUndefined();
  });

  it('rejects bad input without touching the design', () => {
    const { s, vp } = store();
    for (const bad of [
      { ...vp('a'), id: 'no spaces' },
      { ...vp('a'), levelId: 'nope' },
      { ...vp('a'), x: Number.NaN },
      { ...vp('a'), x: 1e12 },
      { ...vp('a'), yawDeg: Number.POSITIVE_INFINITY },
      { ...vp('a'), name: ' ' },
    ])
      expect(s.execute(saveViewpoint(bad)).ok).toBe(false);
    expect(s.doc.walkthrough).toBeUndefined();
    expect(s.execute(deleteViewpoint('a')).ok).toBe(false);
  });
});

describe('tours', () => {
  it('stops must name saved viewpoints; deleting a viewpoint removes its stops and empty tours', () => {
    const { s, vp } = store();
    s.execute(saveViewpoint(vp('a')));
    s.execute(saveViewpoint(vp('b')));
    expect(s.execute(saveTour({ id: 't', name: 'Walk', stops: [] })).ok).toBe(false);
    expect(s.execute(saveTour({ id: 't', name: 'Walk', stops: [{ viewpointId: 'zz', dwellS: 1 }] })).ok).toBe(false);
    expect(s.execute(saveTour({ id: 't', name: 'Walk', stops: [{ viewpointId: 'a', dwellS: 61 }] })).ok).toBe(false);
    expect(
      s.execute(
        saveTour({
          id: 't',
          name: 'Walk',
          stops: [
            { viewpointId: 'a', dwellS: 2 },
            { viewpointId: 'b', dwellS: 0 },
          ],
        }),
      ).ok,
    ).toBe(true);
    s.execute(saveTour({ id: 'u', name: 'Only b', stops: [{ viewpointId: 'b', dwellS: 3 }] }));
    expect(s.execute(deleteViewpoint('b')).ok).toBe(true);
    expect(s.doc.walkthrough!.tours).toEqual([{ id: 't', name: 'Walk', stops: [{ viewpointId: 'a', dwellS: 2 }] }]);
    expect(s.execute(deleteTour('t')).ok).toBe(true);
    expect(s.doc.walkthrough!.tours).toEqual([]);
    expect(s.execute(deleteTour('t')).ok).toBe(false);
  });

  it('deleting a level removes its viewpoints and their stops', () => {
    const { s, vp } = store();
    s.execute(addLevel('Upper'));
    const up = s.doc.levels[1]!.id;
    s.execute(saveViewpoint(vp('a')));
    s.execute(saveViewpoint(vp('b', up)));
    s.execute(saveTour({ id: 't', name: 'Up', stops: [{ viewpointId: 'b', dwellS: 1 }] }));
    s.execute(deleteLevel(up));
    expect(s.doc.walkthrough).toEqual({ viewpoints: [vp('a')], tours: [] });
  });
});

describe('in the design file', () => {
  it('round-trips, and invalid entries are dropped with warnings when loaded', () => {
    const { s, vp, g } = store();
    s.execute(saveViewpoint(vp('a')));
    s.execute(saveTour({ id: 't', name: 'Walk', stops: [{ viewpointId: 'a', dwellS: 2 }] }));
    const r = parseDesignFile(serializeDesignV4(s.doc));
    expect(r.ok && r.design.walkthrough).toEqual(s.doc.walkthrough);
    expect(r.ok && r.issues).toEqual([]);

    const raw = JSON.parse(serializeDesignV4(s.doc));
    raw.walkthrough = {
      viewpoints: [vp('a'), { ...vp('a') }, { ...vp('c'), levelId: 'gone' }, { ...vp('d'), pitchDeg: 89 }, { ...vp('e'), yawDeg: 450 }, 'junk'],
      tours: [
        { id: 't', name: 'Walk', stops: [{ viewpointId: 'a', dwellS: 2 }, { viewpointId: 'c', dwellS: 1 }] },
        { id: 'u', name: 'Gone', stops: [{ viewpointId: 'c', dwellS: 1 }] },
        { id: 'v', name: '', stops: [] },
      ],
    };
    const v = validateDesign(raw);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.design.walkthrough!.viewpoints.map((x) => [x.id, x.yawDeg])).toEqual([
      ['a', 90],
      ['e', 90],
    ]);
    expect(v.design.walkthrough!.tours).toEqual([{ id: 't', name: 'Walk', stops: [{ viewpointId: 'a', dwellS: 2 }] }]);
    const paths = v.issues.map((i) => i.path);
    for (const pth of ['walkthrough.viewpoints[1]', 'walkthrough.viewpoints[2]', 'walkthrough.viewpoints[3]', 'walkthrough.viewpoints[5]', 'walkthrough.tours[0]', 'walkthrough.tours[1]', 'walkthrough.tours[2]']) expect(paths).toContain(pth);
    expect(v.issues.every((i) => i.level === 'warning')).toBe(true);
    // not an object at all: ignored with a warning, the design still opens
    const w = validateDesign({ ...raw, walkthrough: [1, 2] });
    expect(w.ok && w.design.walkthrough).toBeUndefined();
    expect(w.ok && w.issues.some((i) => i.path === 'walkthrough')).toBe(true);
    expect(g).toBeTruthy();
  });
});
