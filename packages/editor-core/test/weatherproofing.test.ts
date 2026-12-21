/** Weatherproofing commands (construction estimating directive §6, §7; milestone 7): undo, checks, file round trip. Values are synthetic test inputs. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, parseDesignFile, serializeDesignV4, type Design } from '@contain3r/model/v4';
import {
  EditorStore,
  addPenetration,
  applyProtectionTemplate,
  clearWeatherproofing,
  removePenetration,
  setJointSeal,
  setPenetration,
  setProtection,
  setSealantProduct,
  setWeatherproofingOptions,
  startWeatherproofing,
} from '../src/index.js';

function one(): Design {
  const d = emptyDesign('w');
  d.entities.a = { id: 'a', kind: 'container', levelId: d.levels[0]!.id, spec: '40hc', cx: 0, cy: 0, rot: 0 };
  return d;
}

describe('weatherproofing commands', () => {
  it('start, joint spec, sealant volume, penetration, protection: one undo step each; the file keeps them', () => {
    const s = new EditorStore(one());
    expect(s.execute(setJointSeal('window', { enabled: true }))).toMatchObject({ ok: false, error: expect.stringMatching(/start one/) });
    s.execute(startWeatherproofing());
    expect(s.doc.weatherproofing!.joints['container-vertical']).toMatchObject({ enabled: true, sealant: 'polyurethane' });
    expect(s.execute(startWeatherproofing())).toMatchObject({ ok: false });
    s.execute(setJointSeal('container-vertical', { enabled: true, sealant: 'hybrid', jointWidthIn: 0.5, jointDepthIn: 0.25 }));
    s.execute(setSealantProduct('hybrid', { cartridgeFlOz: 10.1, source: 'test input' }));
    const p = addPenetration('plumbing', { count: 2, diameterIn: 1.5, containerId: 'a' });
    s.execute(p.mutation);
    s.execute(applyProtectionTemplate('exterior-walls', 'coastal'));
    expect(s.doc.weatherproofing!.protection['exterior-walls']!.layers.map((l) => l.product)).toEqual(['zinc-rich-primer', 'epoxy-intermediate', 'polyurethane-topcoat']);
    // coverage is never filled in by a template
    expect(s.doc.weatherproofing!.protection['exterior-walls']!.layers.every((l) => l.coverageSfGal === undefined)).toBe(true);
    s.undo();
    expect(s.doc.weatherproofing!.protection).toEqual({});
    s.redo();
    const parsed = parseDesignFile(serializeDesignV4(s.doc));
    expect(parsed.ok && parsed.design.weatherproofing).toEqual(s.doc.weatherproofing);
    s.execute(removePenetration(p.id));
    expect(s.doc.weatherproofing!.penetrations).toEqual({});
  });

  it('checks: joint width over the limit, flats wider than the pitch, an unknown container', () => {
    const s = new EditorStore(one());
    s.execute(startWeatherproofing());
    expect(s.execute(setJointSeal('door', { enabled: true, jointWidthIn: 40 }))).toMatchObject({ ok: false });
    expect(s.execute(setWeatherproofingOptions({ wallProfile: { pitchMm: 100, depthMm: 10, outerFlatMm: 60, innerFlatMm: 60, source: 'x' } }))).toMatchObject({ ok: false, error: expect.stringMatching(/flats/) });
    expect(s.execute(setPenetration({ id: 'x', kind: 'hvac', count: 1, boot: true, containerId: 'nope' }))).toMatchObject({ ok: false, error: expect.stringMatching(/container/) });
  });

  it('options: exposure, drainage, weeps; removing a system and the whole design', () => {
    const s = new EditorStore(one());
    s.execute(startWeatherproofing());
    s.execute(setWeatherproofingOptions({ exposure: 'coastal', roofDrainage: true, preserveWeeps: false }));
    expect(s.doc.weatherproofing).toMatchObject({ exposure: 'coastal', drainage: { roof: true }, preserveWeeps: false });
    s.execute(setWeatherproofingOptions({ exposure: null }));
    expect(s.doc.weatherproofing!.exposure).toBeUndefined();
    s.execute(applyProtectionTemplate('roof', 'full'));
    s.execute(setProtection('roof', null));
    expect(s.doc.weatherproofing!.protection.roof).toBeUndefined();
    s.execute(clearWeatherproofing());
    expect(s.doc.weatherproofing).toBeUndefined();
    s.undo();
    expect(s.doc.weatherproofing).toBeDefined();
  });
});

describe('commands from another copy of editor-core (the on-demand panel scripts)', () => {
  it('a CommandError of another copy (same name, different class) is a rejected change, not a crash', () => {
    class ForeignCommandError extends Error {
      constructor(m: string) {
        super(m);
        this.name = 'CommandError';
      }
    }
    const s = new EditorStore(one());
    const r = s.execute({
      label: 'foreign',
      recipe: () => {
        throw new ForeignCommandError('no weatherproofing design');
      },
    });
    expect(r).toMatchObject({ ok: false, error: 'no weatherproofing design' });
  });
});
