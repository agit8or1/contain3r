/** Auto Correct on what it corrected finds nothing to do, for homes of every kind, turned or not (directive section 17). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign } from '@contain3r/model/v4';
import { correctAll } from '../src/checks/correct-all.js';
import { turned } from './turned.js';

// every fourth sample, with an item pushed aside so that there is something to correct
describe('Auto Correct twice', () => {
  it.each(SAMPLE_DESIGNS.filter((_, i) => i % 4 === 1).map((x) => x.id))('%s', (id) => {
    for (const make of [(d: ReturnType<typeof sampleDesign>) => d!, (d: ReturnType<typeof sampleDesign>) => turned(d!)]) {
      const d = structuredClone(make(sampleDesign(id)));
      const f = Object.values(d.entities).find((e) => e.kind === 'furniture' && /^bed|vanity/.test(e.type));
      if (f && 'cx' in f) f.cx += 150;
      const once = correctAll(d);
      expect(once.ended).toBe('all');
      const again = correctAll(once.next);
      expect(again.steps.map((s) => `${s.finding.rule}: ${s.proposal.label}`)).toEqual([]);
      expect(again.next).toBe(once.next);
    }
  }, 60_000);
});
