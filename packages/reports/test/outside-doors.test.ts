/** What a person steps onto outside a ground floor door (directive 2026-12-27, section 7.5). */
import { describe, expect, it } from 'vitest';
import { SampleBuilder, type Design } from '@contain3r/model/v4';
import { findings } from '../src/index.js';

/** a container with a door in the middle of its north side, its floor `riseFt` above the ground */
const home = (riseFt: number | null, deckMm = 0): Design => {
  const b = new SampleBuilder('Step');
  b.box('a', 0, '40hc', 0, 0);
  b.opening('a', 'N', 0, 'door');
  const d = b.d;
  if (deckMm) d.entities.deck = { id: 'deck', levelId: d.levels[0]!.id, kind: 'outdoor', type: 'deck', cx: 0, cy: -1219 - deckMm / 2, rot: 0, widthMm: 2400, depthMm: deckMm };
  if (riseFt !== null) d.conditions = { gradeFt: { value: 10, source: 'own' }, floorFt: { value: 10 + riseFt, source: 'own' } };
  return d;
};
const said = (d: Design) => findings(d).filter((x) => x.rule === 'access.step').map((x) => x.text);

describe('outside a door on the ground floor', () => {
  it('nothing is said while the elevations are not entered, nor for one low step', () => {
    expect(said(home(null))).toEqual([]);
    expect(said(home(0.6))).toEqual([]);
  });
  it('a high floor with nothing drawn outside is named, with its height', () => {
    expect(said(home(2))).toEqual([expect.stringMatching(/2'-0".*nothing is drawn outside/)]);
  });
  it('a deck deep enough answers it, a narrow one does not', () => {
    expect(said(home(2, 1500))).toEqual([]);
    expect(said(home(2, 500))).toEqual([expect.stringMatching(/only 1'-7 11\/16" to stand on/)]);
  });
});
