/** What the usual steps of the walk miss behind a narrow doorway is looked for again with small ones; a room without a door stays out of reach. */
import { describe, expect, it } from 'vitest';
import { wizardCombinations, wizardDesign, type Design } from '@contain3r/model/v4';
import { unreachable } from '../src/index.js';

const NOW = new Date('2026-12-21T00:00:00Z');
const o = wizardCombinations().find((x) => x.type === 'home' && x.layout === 'e' && x.storeys === 3 && x.length === 40 && x.bedrooms === 5 && x.containers === 24)!;

describe('reach on foot through a narrow doorway', () => {
  const d = wizardDesign(o, NOW);
  it('a bathroom one can walk into is within reach', () => {
    expect(unreachable(d)).toEqual([]);
  });
  it('the same rooms without their doors are not', () => {
    const shut: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'opening' && e.type === 'pocketDoor'))) };
    expect(unreachable(shut).length).toBeGreaterThan(5);
  });
});
