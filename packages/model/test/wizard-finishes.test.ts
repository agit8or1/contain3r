/** Finishes chosen in the wizard (directive 2026-12-27 part 2, section 4.8). */
import { describe, expect, it } from 'vitest';
import { WIZARD_STYLES, validateDesign, wizardDesign, type ContainerEntity, type Design, type WizardOptions } from '../src/v4/index.js';

const boxes = (d: Design) => Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
const make = (o: Partial<WizardOptions>) => wizardDesign({ bedrooms: 2, style: 'coastal', ...o });

describe('finishes of the wizard', () => {
  it('without a choice they are those of the style', () => {
    for (const c of boxes(make({}))) expect(c.finishes).toEqual(WIZARD_STYLES.coastal.finishes);
  });
  it('a choice takes the place of the style for its surface in every container and is kept in the answers', () => {
    const d = make({ floorFinish: 'tile-porcelain', wallFinish: 'shiplap', ceilingFinish: 'timber-interior' });
    expect(boxes(d).length).toBeGreaterThan(1);
    for (const c of boxes(d)) {
      expect(c.finishes).toMatchObject({ floor: { id: 'tile-porcelain' }, interiorWalls: { id: 'shiplap' }, ceiling: { id: 'timber-interior' } });
      expect(c.finishes!.exterior).toEqual(WIZARD_STYLES.coastal.finishes.exterior);
    }
    expect(d.intent!.wizard).toMatchObject({ floorFinish: 'tile-porcelain' });
    expect(validateDesign(JSON.parse(JSON.stringify(d))).ok).toBe(true);
  });
  it('a finish that is not for the surface is not taken', () => {
    for (const c of boxes(make({ floorFinish: 'clay-tiles' }))) expect(c.finishes!.floor).toEqual(WIZARD_STYLES.coastal.finishes.floor);
  });
});
