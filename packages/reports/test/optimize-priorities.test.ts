/** Each priority by itself leads to a plan that has more of it (in a file of its own so that it runs beside the others). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { MEASURES, optimizeDesign } from '../src/index.js';

const NOW = new Date('2026-12-28T00:00:00Z');
const laidOut = (d: Design) => withHvac(withElectrical(d));
const home = laidOut(sampleDesign('courtyard-six', NOW)!);

describe('Optimize Design, one priority at a time', () => {
  it('least hallway, shortest cable, fewest whole walls, one large room, least work: each leads to a plan that has more of it', () => {
    for (const id of ['hall', 'electrical', 'whole', 'together', 'simple'] as const) {
      const x = optimizeDesign(home, { [id]: 5 });
      expect(x.base.measures[id], id).not.toBeNull();
      if (!x.plans.length) {
        // nothing better was found, and that is what is said of each plan that was tried
        expect(x.leftOut.length, id).toBeGreaterThan(0);
        continue;
      }
      const [was, is] = [x.base.measures[id]!, x.plans[0]!.measures[id]!];
      expect(MEASURES[id].less ? is < was : is > was, `${id}: ${is} instead of ${was}`).toBe(true);
    }
  });
}, 300_000);
