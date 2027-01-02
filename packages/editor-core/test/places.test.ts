/** Finding a function by the word somebody has for it (cost directive, section 75). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLACES, findIn } from '../../../apps/web/src/places.js';

const first = (ask: string) => findIn(PLACES, ask)[0]?.label;
describe('find a function', () => {
  it.each([['roof', 'Compare roofs'], ['budget', 'Prices, budget, offers and payments'], ['quotes', 'Prices, budget, offers and payments'], ['dxf', 'Files for other programs'], ['permit', 'What do I need to finish?'], ['FLASHING', 'Weatherproofing'], ['wind', 'Building site'], ['auto-correct', 'Check and correct'], ['two versions', 'Compare two versions']])('“%s” finds %s', (ask, label) => expect(findIn(PLACES, ask).slice(0, 3).map((p) => p.label)).toContain(label));
  it('a name comes before another word for it, and every word has to fit', () => {
    expect(first('insul')).toBe('Insulation');
    expect(findIn(PLACES, 'roof banana')).toEqual([]);
    expect(findIn(PLACES, '  ')).toHaveLength(PLACES.length);
  });
  it('lists every window there is, each once', () => {
    const kinds = [...readFileSync('apps/web/src/editor.ts', 'utf8').match(/ {2}modal: null((?: \| '[\w-]+')+);/)![1]!.matchAll(/'([\w-]+)'/g)].map((m) => m[1]!).filter((m) => m !== 'find');
    const listed = PLACES.flatMap((p) => ('modal' in p.to ? [p.to.modal] : []));
    expect([...listed].sort()).toEqual([...kinds].sort());
    expect(new Set(PLACES.map((p) => p.label)).size).toBe(PLACES.length);
  });
});
