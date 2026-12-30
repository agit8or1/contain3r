/** What stands behind a wall, or behind something nobody gets past, is not reached (owner's directive 2026-12-29, section 38). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { unreachable } from '../src/index.js';

const NOW = new Date('2026-12-30T00:00:00Z');
const home = sampleDesign('three-storey-terrace', NOW)!;
const bed = Object.values(home.entities).find((e): e is FurnitureEntity => e.kind === 'furniture' && e.type === 'bedQueen' && e.levelId === home.levels[0]!.id)!;
/** the bed right across its room, the closet at the outer wall behind it: people walk about on the other side of that wall */
function across(cx: number, cy: number): Design {
  const closet = { ...bed, id: 'closet-behind', type: 'closet', cx: 5150, cy: 1615, rot: 90 } as FurnitureEntity;
  return { ...home, entities: { ...home.entities, [bed.id]: { ...bed, cx, cy, rot: (bed.rot + 90) % 360 } as FurnitureEntity, [closet.id]: closet } };
}
describe('out of reach', () => {
  it('a closet behind a bed that fills the room, though someone outside stands within an arm of it', () => {
    expect(unreachable(across(2953, 2489))).toContain('closet-behind');
  });
  it('the same closet without the bed', () => {
    const d = across(0, 0);
    expect(unreachable({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([id]) => id !== bed.id)) })).not.toContain('closet-behind');
  });
  it('a toilet behind the open leaf of its own door is reached: the door is closed behind one', () => {
    expect(unreachable(sampleDesign('pinwheel-eight', NOW)!)).toEqual([]);
  });
});
