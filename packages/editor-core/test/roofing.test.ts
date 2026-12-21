/** Roofing and foundation commands (milestone 8): checked edits, one undo step each. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type Design } from '@contain3r/model/v4';
import { EditorStore, addRoofOpening, clearFoundation, clearRoofing, removeRoofOpening, setFoundation, setFoundationContainer, setRoofOverride, setRoofing, startFoundation, startRoofing } from '../src/index.js';

function one(): Design {
  const d = emptyDesign('rf', new Date('2026-12-21T12:00:00Z'));
  d.levels = [{ id: 'ground', name: 'Ground' }];
  d.entities.c = { id: 'c', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  return d;
}

describe('roofing commands', () => {
  it('start, change, per-roof change, openings, undo, remove', () => {
    const s = new EditorStore(one());
    expect(s.execute(setRoofing({ pitchIn12: 1 })).ok).toBe(false);
    expect(s.execute(startRoofing()).ok).toBe(true);
    expect(s.execute(startRoofing()).ok).toBe(false);
    expect(s.execute(setRoofing({ system: 'standing-seam', pitchIn12: 2, panel: { coverageWidthIn: 16 } })).ok).toBe(true);
    expect(s.doc.roofing).toMatchObject({ system: 'standing-seam', pitchIn12: 2, panel: { coverageWidthIn: 16 } });
    expect(s.execute(setRoofOverride('c', { config: 'shed', low: 'maxY' })).ok).toBe(true);
    expect(s.execute(setRoofOverride('nope', { config: 'shed' })).ok).toBe(false);
    const { id, mutation } = addRoofOpening('c', { kind: 'hatch' });
    expect(s.execute(mutation).ok).toBe(true);
    expect(s.doc.roofing!.openings[id]).toMatchObject({ kind: 'hatch', containerId: 'c' });
    expect(s.execute(removeRoofOpening(id)).ok).toBe(true);
    // an impossible value is refused with a reason
    const r = s.execute(setRoofing({ membrane: { rollWidthFt: 1, sideLapIn: 12 } }));
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/side lap/) });
    s.undo();
    s.undo();
    expect(s.doc.roofing!.openings[id]).toBeUndefined();
    expect(s.execute(clearRoofing()).ok).toBe(true);
    expect(s.doc.roofing).toBeUndefined();
  });
});

describe('foundation commands', () => {
  it('start, change, container change, undo, remove', () => {
    const s = new EditorStore(one());
    expect(s.execute(startFoundation()).ok).toBe(true);
    expect(s.execute(setFoundation({ system: 'slab', slab: { thicknessIn: 4, vaporRetarder: true, reinforcement: 'none' } })).ok).toBe(true);
    expect(s.doc.foundation).toMatchObject({ system: 'slab', slab: { thicknessIn: 4 } });
    expect(s.execute(setFoundation({ floor: null })).ok).toBe(false);
    expect(s.execute(setFoundationContainer('c', { intermediatePerSide: 2, floor: 'replace' })).ok).toBe(true);
    expect(s.doc.foundation!.containers.c).toEqual({ intermediatePerSide: 2, floor: 'replace' });
    expect(s.execute(setFoundation({ slab: { thicknessIn: 4, edgeDepthIn: 3, vaporRetarder: false, reinforcement: 'none' } }))).toMatchObject({ ok: false, error: expect.stringMatching(/thickened edge/) });
    s.undo();
    expect(s.doc.foundation!.containers.c).toBeUndefined();
    expect(s.execute(clearFoundation()).ok).toBe(true);
    expect(s.doc.foundation).toBeUndefined();
  });
});
