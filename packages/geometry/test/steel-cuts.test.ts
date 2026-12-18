/**
 * Steel cuts net of overlaps (directive 2026-12-18 §3 "avoid duplicate calculations where
 * openings overlap"). Every expected value is worked by hand in the comments (mm).
 */
import { describe, expect, it } from 'vitest';
import { netCuts, netOfPrior, type SteelCut, type WallRect } from '../src/index.js';

const R = (from: number, to: number, h0: number, h1: number): WallRect => ({ from, to, h0, h1 });

describe('netOfPrior: one rectangle against earlier cuts on the same wall', () => {
  it('no earlier cut: the whole rectangle and its four edges', () => {
    // 1,000 × 2,000: area 2,000,000; edges 2 × (1,000 + 2,000) = 6,000
    expect(netOfPrior(R(0, 1000, 0, 2000), [])).toEqual({ areaMm2: 2_000_000, cutLenMm: 6000 });
  });

  it('half inside an earlier cut: only the half outside, and only its three new edges', () => {
    // earlier [0,1000]×[0,2000]; this [500,1500]×[0,1000]. New steel: [1000,1500]×[0,1000] = 500,000.
    // edges: bottom 500..1500 less 500..1000 = 500; top the same = 500; left (x 500) inside = 0; right 1,000.
    expect(netOfPrior(R(500, 1500, 0, 1000), [R(0, 1000, 0, 2000)])).toEqual({ areaMm2: 500_000, cutLenMm: 2000 });
  });

  it('wholly inside an earlier cut: nothing', () => {
    expect(netOfPrior(R(100, 900, 100, 900), [R(0, 1000, 0, 1000)])).toEqual({ areaMm2: 0, cutLenMm: 0 });
  });

  it('touching an earlier cut along an edge: the shared edge is cut once', () => {
    // [1000,2000]×[0,1000] beside [0,1000]×[0,1000]: area 1,000,000; edges 3 × 1,000 (the left one is already cut)
    expect(netOfPrior(R(1000, 2000, 0, 1000), [R(0, 1000, 0, 1000)])).toEqual({ areaMm2: 1_000_000, cutLenMm: 3000 });
  });

  it('two earlier cuts covering the bottom edge between them leave only the gap', () => {
    // this [0,3000]×[0,1000]; earlier [0,1000]×[0,500] and [2000,3000]×[0,500].
    // area 3,000,000 − 2 × 500,000 = 2,000,000.
    // bottom: 3,000 − 1,000 − 1,000 = 1,000; top: 3,000; left: 1,000 − 500 = 500; right: 500. Total 5,000.
    expect(netOfPrior(R(0, 3000, 0, 1000), [R(0, 1000, 0, 500), R(2000, 3000, 0, 500)])).toEqual({ areaMm2: 2_000_000, cutLenMm: 5000 });
  });

  it('earlier cuts that overlap each other are not subtracted twice', () => {
    // earlier [0,1000]×[0,1000] and [500,1500]×[0,1000] (union [0,1500]×[0,1000]); this [0,2000]×[0,1000]
    // new steel [1500,2000]×[0,1000] = 500,000; edges: bottom 500, top 500, right 1,000, left 0 = 2,000
    expect(netOfPrior(R(0, 2000, 0, 1000), [R(0, 1000, 0, 1000), R(500, 1500, 0, 1000)])).toEqual({ areaMm2: 500_000, cutLenMm: 2000 });
  });
});

describe('netCuts: charging order and walls', () => {
  const removal: SteelCut = {
    ownerId: 'z-join',
    kind: 'removal',
    pieces: [
      { wall: 'a|y+', containerId: 'a', rect: R(0, 1000, 0, 2000) },
      { wall: 'b|y-', containerId: 'b', rect: R(0, 1000, 0, 2000) },
    ],
  };
  const door: SteelCut = {
    ownerId: 'a-door',
    kind: 'opening',
    pieces: [
      { wall: 'a|y+', containerId: 'a', rect: R(500, 1500, 0, 1000) },
      { wall: 'b|y-', containerId: 'b', rect: R(500, 1500, 0, 1000) },
    ],
  };

  it('a wall removal is charged first even when the opening’s id sorts before it', () => {
    const n = netCuts([door, removal]);
    expect(n.get('z-join')).toEqual({ areaMm2: 2 * 2_000_000, cutLenMm: 2 * 6000, panels: 2, overlaps: [] });
    // the door: the half outside the removal in each of the two walls (see netOfPrior above)
    expect(n.get('a-door')).toEqual({ areaMm2: 2 * 500_000, cutLenMm: 2 * 2000, panels: 2, overlaps: ['z-join'] });
  });

  it('the result does not depend on the order the cuts are given', () => {
    expect(netCuts([removal, door])).toEqual(netCuts([door, removal]));
  });

  it('cuts on different walls never offset each other', () => {
    const other: SteelCut = { ownerId: 'w', kind: 'opening', pieces: [{ wall: 'a|y-', containerId: 'a', rect: R(500, 1500, 0, 1000) }] };
    expect(netCuts([removal, other]).get('w')).toEqual({ areaMm2: 1_000_000, cutLenMm: 4000, panels: 1, overlaps: [] });
  });

  it('a cut wholly inside an earlier one removes no panel', () => {
    const inside: SteelCut = { ownerId: 'x', kind: 'opening', pieces: [{ wall: 'a|y+', containerId: 'a', rect: R(100, 900, 100, 900) }] };
    expect(netCuts([removal, inside]).get('x')).toEqual({ areaMm2: 0, cutLenMm: 0, panels: 0, overlaps: ['z-join'] });
  });
});
