/** A place for one more bathroom: free, in a corner, on nobody's way (directive 2026-12-27, section 5). */
import { describe, expect, it } from 'vitest';
import { SampleBuilder, sampleDesign, wizardCombinations, wizardDesign, type Design } from '@contain3r/model/v4';
import { entityRect, intersectionArea } from '@contain3r/geometry';
import { SMALL_BATH, bathroomPlace } from '../src/checks/bathroom-place.js';
import { designFacts } from '../src/checks/facts.js';
import { livabilityRemarks } from '../src/checks/livability.js';

const FAR = 15_240;
/** a bedroom at the west end of a container, a common room east of it, a toilet at the far end */
const home = (more: (b: SampleBuilder) => void = () => {}) => {
  const b = new SampleBuilder('One more', ['Ground'], new Date(0));
  b.box('a', 0, '40hc', 0, 0, 'A');
  const { minY, maxY } = b.ext('a');
  b.wallDoor(b.wall(b.d.levels[0]!.id, -2000, minY, -2000, maxY), 1200, 'N', 762);
  b.furn('a', 'bedTwin', 0, 300, 100, true);
  b.furn('a', 'stove', 0, 5000, 100, true);
  b.opening('a', 'S', 500, 'door');
  more(b);
  return b.d;
};
const place = (d: Design) => {
  const f = designFacts(d);
  return bathroomPlace(d, f, f.rooms.filter((r) => r.kind === 'bedroom').slice(0, 1), FAR);
};

describe('one more bathroom', () => {
  it('goes to a free corner, and nearer to the pipes when there are some', () => {
    const p = place(home())!;
    expect(p.corner).toMatch(/^(north|south)-(west|east) corner$/);
    expect(p.toPipesMm).toBeNull();
    expect(place(home((b) => void b.furn('a', 'sink', 0, 6500, 100, true)))!.toPipesMm).toBeGreaterThan(0);
  });
  it('is not where it would cut off a door or what stands behind it', () => {
    // the way out is at the east end: a room across the container before it would close it
    const d = home((b) => { b.opening('a', 'E', 0, 'door'); b.furn('a', 'sink', 0, 6500, 100, true); });
    const p = place(d);
    if (p) expect(p.rect.maxX < 5000 && p.rect.minX > 2000).toBe(false);
  });
  it('there is none when the corners are taken', () => {
    const full = home((b) => { for (let x = 4500; x < 11800; x += 900) b.furn('a', 'closet', 0, x, 900, true); for (let x = 1500; x < 3500; x += 900) b.furn('a', 'closet', 0, x, 900, true); });
    expect(place(full)).toBeNull();
  });
  it('in wizard homes it never stands on furniture, a stair or before a door, and is as big as it says', () => {
    let seen = 0;
    for (const o of wizardCombinations().filter((_, i) => i % 40 === 0)) {
      const d = wizardDesign(o, new Date(0));
      const f = designFacts(d);
      for (const l of d.levels) {
        const beds = f.rooms.filter((r) => r.kind === 'bedroom' && r.room.levelId === l.id);
        const p = beds.length ? bathroomPlace(d, f, beds, 40_000) : null;
        if (!p) continue;
        seen++;
        const [w, h] = [p.rect.maxX - p.rect.minX, p.rect.maxY - p.rect.minY].sort((x, y) => x - y);
        expect(w).toBeGreaterThanOrEqual(SMALL_BATH.shortMm);
        expect(h).toBeGreaterThanOrEqual(SMALL_BATH.longMm);
        for (const e of Object.values(d.entities)) if (e.levelId === l.id && (e.kind === 'furniture' || (e.kind === 'outdoor' && /^stairs/.test(e.type)))) expect(intersectionArea(entityRect(d, e)!, p.rect)).toBeLessThan(2e4);
        for (const q of p.room.openings) if (q.passage) expect(q.at.x > p.rect.minX && q.at.x < p.rect.maxX && q.at.y > p.rect.minY && q.at.y < p.rect.maxY).toBe(false);
      }
    }
    expect(seen).toBeGreaterThan(5);
  }, 60_000);
  it('the advice says where, or that nothing is free', () => {
    const d = sampleDesign('townhouse')!;
    expect(livabilityRemarks(d, designFacts(d)).find((x) => x.rule === 'livable.toilet-far')!.text).toMatch(/No free corner of 5'-0" by 7'-0" is left for a shower room/);
  });
});
