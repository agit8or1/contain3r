/** no steel is cut twice in one place, in any sample */
import { expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign } from '@contain3r/model/v4';
import { designSteelCuts, openingMarks } from '@contain3r/engine';
it('no steel is cut twice in one place, in any sample', () => {
  const bad: string[] = [];
  for (const { id } of SAMPLE_DESIGNS) {
    const d = sampleDesign(id)!; const m = openingMarks(d);
    const ps = designSteelCuts(d).flatMap((c) => c.pieces.map((p) => ({ o: c.ownerId, p })));
    ps.forEach((a, i) => { for (const b of ps.slice(i + 1)) if (a.o !== b.o && a.p.wall === b.p.wall && Math.min(a.p.rect.to, b.p.rect.to) - Math.max(a.p.rect.from, b.p.rect.from) > 5 && Math.min(a.p.rect.h1, b.p.rect.h1) - Math.max(a.p.rect.h0, b.p.rect.h0) > 5) bad.push(`${id}: ${m.get(a.o) ?? a.o} and ${m.get(b.o) ?? b.o}`); });
  }
  expect(bad).toEqual([]);
});
