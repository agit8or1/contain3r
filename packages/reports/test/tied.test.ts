/** What goes along with the parts of a finding (directive 2026-12-27 part 2, section 1.4). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { tiedTo, findings } from '../src/index.js';

describe('what goes along', () => {
  const d: Design = sampleDesign('entertainer-two-storey', new Date(0))!;
  const box = Object.values(d.entities).find((e) => e.kind === 'container' && e.levelId === d.levels[0]!.id)!;
  it('a container on the ground floor takes its openings, joined walls, what stands in it and what stands on it', () => {
    const said = tiedTo(d, [box.id]).join('; ');
    for (const w of ['in it: ', 'inside it: ']) expect(said).toContain(w);
    const holds = Object.values(d.entities).filter((e) => e.kind === 'opening' && e.hostId === box.id).length;
    const n = [.../in it: ([^;]*)/.exec(said)![1]!.split(', ')].reduce((s, x) => s + Number(/^(\d+) × /.exec(x)?.[1] ?? 1), 0);
    expect(n).toBe(holds);
  });
  it('nothing goes along with a chair, or with something that is gone', () => {
    const chair = Object.values(d.entities).find((e) => e.kind === 'furniture')!;
    expect(tiedTo(d, [chair.id])).toEqual([]);
    expect(tiedTo(d, ['gone'])).toEqual([]);
  });
  it('a finding from the code names its edition', () => {
    const t = Object.values(d.entities).find((e) => e.kind === 'furniture' && e.type === 'toilet')!;
    const wall = { ...d, entities: { ...d.entities, w: { id: 'w', levelId: t.levelId, kind: 'wall', type: 'interior', x1: (t as { cx: number }).cx + 250, x2: (t as { cx: number }).cx + 250, y1: (t as { cy: number }).cy - 500, y2: (t as { cy: number }).cy + 500, thicknessMm: 100 } } } as unknown as Design;
    const x = findings(wall).find((q) => q.rule.startsWith('fixture.toilet'));
    expect(x?.source.edition).toMatch(/Edition/);
  });
});
