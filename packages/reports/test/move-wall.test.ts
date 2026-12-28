/** Moving an interior wall when the furniture alone cannot solve it (directive 2026-12-27, phases 7.9 and 8.10). */
import { describe, expect, it } from 'vitest';
import { SampleBuilder, validateDesign, type Design, type HostedOpening, type WallEntity } from '@contain3r/model/v4';
import { corrections } from '../src/checks/correct.js';
import { findings } from '../src/checks/findings.js';
import { withWallMoved } from '../src/checks/move-wall.js';

/** a bedroom at the left end, `deep` mm from the end wall to its partition, with a king bed across it */
function home(deep: number) {
  const b = new SampleBuilder('Tight bedroom', ['Ground'], new Date(0));
  b.box('a', 0, '40hc', 0, 0, 'A');
  const e = b.ext('a');
  const L = b.d.levels[0]!.id;
  const wall = b.wall(L, e.minX + deep, e.minY, e.minX + deep, e.maxY);
  return { b, e, L, wall };
}
const wallOf = (d: Design, id: string) => d.entities[id] as WallEntity;

describe('a wall that is moved', () => {
  it('takes the walls that end on it along, and leaves their doors where they are', () => {
    const { b, e, L, wall } = home(4000);
    const x = e.minX + 4000;
    const side = b.wall(L, x, 0, x + 3000, 0);
    b.wallDoor(side, 1500, 'N', 762);
    const door = Object.values(b.d.entities).find((o): o is HostedOpening => o.kind === 'opening' && o.hostId === side)!;
    const at = wallOf(b.d, side).x1 + door.offsetMm;
    const next = withWallMoved(b.d, wall, 300)!;
    expect(wallOf(next, wall).x1).toBe(x + 300);
    expect(wallOf(next, side).x1).toBe(wallOf(b.d, side).x1 + 300);
    expect(wallOf(next, side).x2).toBe(wallOf(b.d, side).x2);
    expect(wallOf(next, side).x1 + (next.entities[door.id] as HostedOpening).offsetMm).toBeCloseTo(at, 3);
    expect(validateDesign(JSON.parse(JSON.stringify(next))).ok).toBe(true);
    // the design it was made from is as it was
    expect(wallOf(b.d, wall).x1).toBe(x);
  });
  it('does not move when it is locked, when a wall on it is locked, or when a door would lose its wall', () => {
    const { b, e, L, wall } = home(4000);
    const x = e.minX + 4000;
    const side = b.wall(L, x, 0, x + 1200, 0);
    b.wallDoor(side, 600, 'N', 762);
    const lock = (id: string): Design => ({ ...b.d, entities: { ...b.d.entities, [id]: { ...b.d.entities[id]!, locked: true } } });
    expect(withWallMoved(lock(wall), wall, 100)).toBeNull();
    expect(withWallMoved(lock(side), wall, 100)).toBeNull();
    expect(withWallMoved(b.d, wall, 300)).toBeNull();
    expect(withWallMoved(b.d, wall, 50)).not.toBeNull();
  });
});

describe('a room too tight for its furniture', () => {
  const tight = () => {
    const { b, e, wall } = home(2300);
    b.wallDoor(wall, 1900, 'N', 762);
    b.furn('a', 'bedKing', 0, 60, 60, true);
    b.opening('a', 'S', 1500, 'door');
    return { d: b.d, wall, x: e.minX + 2300 };
  };
  const about = (d: Design) => findings(d).filter((q) => /^(fixture|items\.no-room|items\.through)/.test(q.rule));
  it('is offered a wall at another place, only when a person asks about it, and theirs to decide', () => {
    const { d, wall, x } = tight();
    const all = findings(d);
    const it0 = about(d)[0]!;
    expect(it0, all.map((q) => `${q.rule}: ${q.text}`).join('\n')).toBeDefined();
    expect(corrections(d, it0, {}, all).proposals.filter((p) => /^Move the wall/.test(p.label))).toEqual([]);
    const { proposals } = corrections(d, it0, { walls: true }, all);
    const p = proposals.find((q) => /^Move the wall/.test(q.label))!;
    expect(p, JSON.stringify(proposals.map((q) => q.label))).toBeDefined();
    expect(p.asks).toBe(true);
    expect(wallOf(p.next, wall).x1).toBeGreaterThan(x);
    expect(p.after.some((q) => q.id === it0.id)).toBe(false);
    expect(p.affects.join(' ')).toMatch(/interior wall is built at another place/);
    // one wall, one proposal: the smallest move that works
    expect(proposals.filter((q) => /^Move the wall/.test(q.label))).toHaveLength(1);
  }, 60_000);
  it('is not, when the wall is locked', () => {
    const { d, wall } = tight();
    const locked: Design = { ...d, entities: { ...d.entities, [wall]: { ...d.entities[wall]!, locked: true } } };
    const all = findings(locked);
    expect(corrections(locked, about(locked)[0]!, { walls: true }, all).proposals.filter((p) => /^Move the wall/.test(p.label))).toEqual([]);
  }, 60_000);
});
