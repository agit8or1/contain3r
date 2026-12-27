/** Structure commands (construction estimating directive §4, §5; milestone 6): undo, checks, approvals, file round trip. Sections are synthetic test inputs. */
import { describe, expect, it } from 'vitest';
import { documentStatus, emptyDesign, parseDesignFile, serializeDesignV4, type Design } from '@contain3r/model/v4';
import {
  EditorStore,
  addConnection,
  addEngineeringDocument,
  addMember,
  addSteelSection,
  approveDocument,
  removeEngineeringDocument,
  removeSteelSection,
  revokeApproval,
  setEngineeringDocument,
  setMember,
  setSafetyItem,
  setProps,
  setStructureOptions,
} from '../src/index.js';

const FT = 304.8;
function pair(): Design {
  const d = emptyDesign('s');
  d.entities.a = { id: 'a', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
  d.entities.j = { id: 'j', kind: 'join', levelId: 'ground', a: 'a', b: 'b', status: 'preliminary-engineering', removal: { offsetMm: 0, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT } };
  d.entities.w = { id: 'w', kind: 'wall', levelId: 'ground', type: 'interior', x1: 0, y1: 0, x2: 1000, y2: 0, thicknessMm: 100 };
  return d;
}

describe('structure commands', () => {
  it('section, header and connection, each one undo step; the file keeps them', () => {
    const s = new EditorStore(pair());
    const sec = addSteelSection({ shape: 'hss-rect', designation: 'HSS 8x4x1/4', weightPlf: 19, weightSource: 'test input', stockFt: [20] });
    s.execute(sec.mutation);
    const h = addMember('j', 'header');
    s.execute(h.mutation);
    // a role only chooses the length rule: no section, nothing sized
    expect(s.doc.structure!.members[h.id]).toMatchObject({ sectionId: null, length: 'span-plus-bearing', count: 1 });
    s.execute(setMember({ ...s.doc.structure!.members[h.id]!, sectionId: sec.id, bearingIn: 6, perWall: true }));
    const c = addConnection('j', 'gmaw', 'opening-reinforcement', { joints: 4, segmentsPerJoint: 1, segmentLengthIn: 8 });
    s.execute(c.mutation);
    expect(Object.keys(s.doc.structure!.connections)).toEqual([c.id]);
    s.undo();
    expect(s.doc.structure!.connections).toEqual({});
    s.undo();
    expect(s.doc.structure!.members[h.id]!.sectionId).toBeNull();
    s.redo();
    s.redo();
    const parsed = parseDesignFile(serializeDesignV4(s.doc));
    expect(parsed.ok && parsed.design.structure).toEqual(s.doc.structure);
  });

  it('reinforcement only goes on a wall removal, an opening in a container wall or the project', () => {
    const s = new EditorStore(pair());
    expect(s.execute(addMember('w', 'header').mutation)).toMatchObject({ ok: false, error: expect.stringMatching(/wall removal or an opening/) });
    expect(s.execute(addMember('nope', 'header').mutation)).toMatchObject({ ok: false });
    expect(s.execute(addMember(null, 'anchorage').mutation)).toMatchObject({ ok: true });
  });

  it('removing a section leaves its members without one (a missing specification again)', () => {
    const s = new EditorStore(pair());
    const sec = addSteelSection({ shape: 'channel', designation: 'C6x8.2' });
    s.execute(sec.mutation);
    const m = addMember('j', 'jamb', { sectionId: sec.id });
    s.execute(m.mutation);
    s.execute(removeSteelSection(sec.id));
    expect(s.doc.structure!.members[m.id]!.sectionId).toBeNull();
  });

  it('approval needs the engineer and a reference; it records the fingerprints and a change invalidates it', () => {
    const s = new EditorStore(pair());
    s.execute(addMember('j', 'header').mutation);
    const doc = addEngineeringDocument({ title: 'S-1', kind: 'drawing', elements: ['j'] });
    s.execute(doc.mutation);
    expect(s.execute(approveDocument(doc.id))).toMatchObject({ ok: false, error: expect.stringMatching(/drawing reference or attach/) });
    s.execute(setEngineeringDocument({ ...s.doc.structure!.documents[doc.id]!, reference: 'S-1 rev A' }));
    expect(s.execute(approveDocument(doc.id))).toMatchObject({ ok: false, error: expect.stringMatching(/licensed engineer/) });
    s.execute(setEngineeringDocument({ ...s.doc.structure!.documents[doc.id]!, engineer: 'Test Engineer, PE' }));
    expect(s.execute(approveDocument(doc.id, new Date('2026-12-19T12:00:00Z'), 'owner'))).toMatchObject({ ok: true });
    expect(documentStatus(s.doc, s.doc.structure!.documents[doc.id]!).state).toBe('approved');
    // a narrower removal invalidates the approval; undoing it makes it current again
    s.execute(setProps('j', { removal: { offsetMm: 0, widthMm: 10 * FT, sillMm: 0, headMm: 8 * FT } }));
    expect(documentStatus(s.doc, s.doc.structure!.documents[doc.id]!)).toMatchObject({ state: 'invalidated', changed: ['j'] });
    s.undo();
    expect(documentStatus(s.doc, s.doc.structure!.documents[doc.id]!).state).toBe('approved');
    // editing what the document covers drops the approval; editing its title keeps it
    s.execute(setEngineeringDocument({ ...s.doc.structure!.documents[doc.id]!, title: 'S-1 (rev A)' }));
    expect(s.doc.structure!.documents[doc.id]!.approval).toBeDefined();
    s.execute(setEngineeringDocument({ ...s.doc.structure!.documents[doc.id]!, elements: ['j', 'project'] }));
    expect(s.doc.structure!.documents[doc.id]!.approval).toBeUndefined();
    s.undo();
    s.execute(revokeApproval(doc.id));
    expect(s.doc.structure!.documents[doc.id]!.approval).toBeUndefined();
  });

  it('removing a document clears the members that cite it', () => {
    const s = new EditorStore(pair());
    const doc = addEngineeringDocument({ title: 'S-2', kind: 'calculation', elements: ['j'] });
    s.execute(doc.mutation);
    const m = addMember('j', 'beam', { documentId: doc.id });
    s.execute(m.mutation);
    s.execute(removeEngineeringDocument(doc.id));
    expect(s.doc.structure!.members[m.id]!.documentId).toBeUndefined();
  });

  it('safety items and options; an empty structure section is removed', () => {
    const s = new EditorStore(pair());
    s.execute(setSafetyItem('hot-work-before-foam', true));
    expect(s.doc.structure!.safety).toEqual({ 'hot-work-before-foam': true });
    s.execute(setStructureOptions({ largeOpeningFt: 8, compareSupports: 2 }));
    expect([s.doc.structure!.largeOpeningFt, s.doc.structure!.compareSupports]).toEqual([8, 2]);
    expect(s.execute(setStructureOptions({ largeOpeningFt: -1 }))).toMatchObject({ ok: false });
    s.execute(setStructureOptions({ largeOpeningFt: null, compareSupports: null }));
    s.execute(setSafetyItem('hot-work-before-foam', false));
    expect(s.doc.structure).toBeUndefined();
  });
});
