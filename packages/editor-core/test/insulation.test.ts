/** Insulation design commands (construction estimating directive §8, milestone 5): undo, checks, file round trip. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, parseDesignFile, serializeDesignV4, validationCourtyardSix } from '@contain3r/model/v4';
import {
  EditorStore,
  addInsulationSystem,
  clearInsulation,
  freeInsulationOfShell,
  removeInsulationSystem,
  setContainerConditioned,
  setInsulationOptions,
  setInsulationSurface,
  setInsulationSystem,
  startInsulation,
} from '../src/index.js';

describe('insulation design commands', () => {
  it('start from preset B, change a thickness, undo, save and open again', () => {
    const s = new EditorStore(emptyDesign('i'));
    s.execute(startInsulation('B'));
    expect(s.doc.insulation!.surfaces['shared-wall']).toBe('finish');
    const main = s.doc.insulation!.systems.main!;
    const layers = main.layers.map((l) => (l.kind === 'spray-foam-closed' ? { ...l, thicknessMm: 76 } : l));
    s.execute(setInsulationSystem({ ...main, layers }));
    expect(s.doc.insulation!.systems.main!.layers.find((l) => l.kind === 'spray-foam-closed')!.thicknessMm).toBe(76);
    s.undo();
    expect(s.doc.insulation!.systems.main!.layers.find((l) => l.kind === 'spray-foam-closed')!.thicknessMm).toBe(51);
    const parsed = parseDesignFile(serializeDesignV4(s.doc));
    expect(parsed.ok && parsed.design.insulation).toEqual(s.doc.insulation);
    s.execute(clearInsulation());
    expect(s.doc.insulation).toBeUndefined();
    s.undo();
    expect(s.doc.insulation).toBeDefined();
  });

  it('nothing fastened to the steel: one step, undone as one, saved and opened again; a second time there is nothing to change', () => {
    const s = new EditorStore(emptyDesign('i'));
    s.execute(startInsulation('A'));
    const before = JSON.stringify(s.doc.insulation);
    s.execute(freeInsulationOfShell());
    expect(Object.values(s.doc.insulation!.systems).flatMap((x) => x.layers).filter((l) => l.kind === 'service-cavity').every((l) => l.held === 'self-supporting')).toBe(true);
    const parsed = parseDesignFile(serializeDesignV4(s.doc));
    expect(parsed.ok && parsed.design.insulation).toEqual(s.doc.insulation);
    expect(s.execute(freeInsulationOfShell())).toMatchObject({ ok: false, error: expect.stringMatching(/nothing in this insulation design/) });
    s.undo();
    expect(JSON.stringify(s.doc.insulation)).toBe(before);
  });

  it('a system without its container steel layer, or with two, is refused and nothing changes', () => {
    const s = new EditorStore(emptyDesign('i'));
    s.execute(startInsulation('A'));
    const before = s.doc.insulation;
    const main = before!.systems.main!;
    expect(s.execute(setInsulationSystem({ ...main, layers: main.layers.filter((l) => l.kind !== 'container-steel') }))).toMatchObject({ ok: false });
    expect(s.execute(setInsulationSystem({ ...main, layers: [...main.layers, { id: 'x', kind: 'container-steel', enabled: true }] }))).toMatchObject({ ok: false, error: expect.stringMatching(/exactly one/) });
    expect(s.doc.insulation).toBe(before);
  });

  it('added and removed systems; surfaces that used a removed one become uninsulated', () => {
    const s = new EditorStore(emptyDesign('i'));
    s.execute(startInsulation('A'));
    const { id, mutation } = addInsulationSystem('B', 'Spray foam walls');
    s.execute(mutation);
    s.execute(setInsulationSurface('courtyard-wall', id));
    expect(s.doc.insulation!.surfaces['courtyard-wall']).toBe(id);
    s.execute(removeInsulationSystem(id));
    expect(s.doc.insulation!.systems[id]).toBeUndefined();
    expect(s.doc.insulation!.surfaces['courtyard-wall']).toBeNull();
    expect(s.execute(setInsulationSurface('roof', 'nope'))).toMatchObject({ ok: false, error: expect.stringMatching(/no such system/) });
  });

  it('per-container choices and unconditioned containers', () => {
    const s = new EditorStore(validationCourtyardSix());
    s.execute(startInsulation('B'));
    s.execute(setInsulationSurface('roof', null, 'front'));
    expect(s.doc.insulation!.containers).toEqual({ front: { roof: null } });
    s.execute(setInsulationSurface('roof', undefined, 'front'));
    expect(s.doc.insulation!.containers).toBeUndefined();
    s.execute(setContainerConditioned('rear', false));
    expect(s.doc.insulation!.unconditioned).toEqual(['rear']);
    s.execute(setContainerConditioned('rear', true));
    expect(s.doc.insulation!.unconditioned).toBeUndefined();
    expect(s.execute(setContainerConditioned('nope', false))).toMatchObject({ ok: false, error: expect.stringMatching(/no such container/) });
  });

  it('options: climate and corrugation fill (0 to 6 in); a fresh preset keeps them', () => {
    const s = new EditorStore(emptyDesign('i'));
    expect(s.execute(setInsulationOptions({ climate: 'hot-humid' }))).toMatchObject({ ok: false, error: expect.stringMatching(/no insulation design/) });
    s.execute(startInsulation('B'));
    s.execute(setInsulationOptions({ climate: 'hot-humid', corrugationFillIn: 0.6 }));
    expect(s.execute(setInsulationOptions({ corrugationFillIn: 9 }))).toMatchObject({ ok: false });
    s.execute(startInsulation('A'));
    expect(s.doc.insulation!.climate).toBe('hot-humid');
    expect(s.doc.insulation!.corrugationFillIn).toBe(0.6);
    expect(s.doc.insulation!.systems.roof).toBeDefined();
  });
});
