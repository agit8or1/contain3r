/**
 * Calculation tests. Expected values are hand-calculated (shown in comments),
 * never produced by the code under test.
 */
import { describe, expect, it } from 'vitest';
import {
  clampOpeningPosition,
  computeAllowances,
  computeFloorElevations,
  containerRect,
  defaultAllowances,
  LEGACY_PLACEHOLDER_DOLLARS,
  MARKET_AVERAGES,
  floorFootprintSqFt,
  ftStr,
  intersectionArea,
  money,
  overlappingContainerIds,
  overlappingPairs,
  snapRotation,
  unionArea,
  type ContainerItem,
  type Floor,
  type Item,
} from '../src/index.js';

const C = (
  id: string,
  type: '20std' | '20hc' | '40std' | '40hc',
  x: number,
  y: number,
  rotation: 0 | 90 | 180 | 270 = 0,
): ContainerItem => ({ id, kind: 'container', type, x, y, rotation });
const floor = (items: Item[]): Floor => ({ name: 'F', elevation: 0, items });

/** The original app's demo layout (legacy init()). */
export const DEMO: Floor = floor([
  C('i1', '40hc', -20, -4),
  C('i2', '20hc', -20, 4),
  {
    id: 'i3',
    kind: 'opening',
    type: 'slidingDoor',
    parentId: 'i1',
    side: 'S',
    positionFt: 20,
  },
  {
    id: 'i4',
    kind: 'opening',
    type: 'largeWindow',
    parentId: 'i1',
    side: 'N',
    positionFt: 10,
  },
  {
    id: 'i5',
    kind: 'opening',
    type: 'window',
    parentId: 'i1',
    side: 'N',
    positionFt: 30,
  },
  {
    id: 'i6',
    kind: 'opening',
    type: 'door',
    parentId: 'i2',
    side: 'S',
    positionFt: 10,
  },
  { id: 'i7', kind: 'furn', type: 'sofa', x: -18, y: -3, rotation: 0 },
  {
    id: 'i15',
    kind: 'outdoor',
    type: 'deck',
    x: -18,
    y: -14,
    rotation: 0,
    widthFt: 38,
    lengthFt: 8,
  },
]);


/** The original tool's rates: the arithmetic below was hand-checked with them. */
const LEGACY = Object.fromEntries(
  Object.entries(defaultAllowances()).map(([k, a]) => [k, { ...a, rateCents: LEGACY_PLACEHOLDER_DOLLARS[k]! * 100, source: 'legacy-placeholder' as const }]),
);

describe('containerRect', () => {
  it('unrotated 40ft box spans its length along x', () => {
    expect(containerRect(C('a', '40hc', 0, 0))).toEqual({
      minX: 0,
      minY: 0,
      maxX: 40,
      maxY: 8,
    });
  });
  it('rotates 90° about the footprint centre (20,4)', () => {
    // centre (20,4); rotated extents 8 wide × 40 tall → x 16..24, y -16..24
    expect(containerRect(C('a', '40hc', 0, 0, 90))).toEqual({
      minX: 16,
      minY: -16,
      maxX: 24,
      maxY: 24,
    });
  });
  it('180° is the same footprint as 0°', () => {
    expect(containerRect(C('a', '20std', 3, 5, 180))).toEqual({
      minX: 3,
      minY: 5,
      maxX: 23,
      maxY: 13,
    });
  });
});

describe('unionArea / overlaps', () => {
  const r = (minX: number, minY: number, maxX: number, maxY: number) => ({
    minX,
    minY,
    maxX,
    maxY,
  });
  it('coincident 40ft boxes count once: 320 sf', () => expect(unionArea([r(0, 0, 40, 8), r(0, 0, 40, 8)])).toBe(320));
  it('side-by-side boxes add: 640 sf', () => expect(unionArea([r(0, 0, 40, 8), r(0, 8, 40, 16)])).toBe(640));
  it('half-overlapping boxes: 0..60 × 8 = 480 sf', () =>
    expect(unionArea([r(0, 0, 40, 8), r(20, 0, 60, 8)])).toBe(480));
  it('cross shape: 320 + 320 − 8×8 = 576 sf', () => expect(unionArea([r(0, 0, 40, 8), r(16, -16, 24, 24)])).toBe(576));
  it('empty and degenerate input', () => {
    expect(unionArea([])).toBe(0);
    expect(unionArea([r(0, 0, 0, 10)])).toBe(0);
  });
  it('touching edges are not an overlap', () => {
    expect(intersectionArea(r(0, 0, 40, 8), r(0, 8, 40, 16))).toBe(0);
    expect(overlappingPairs([r(0, 0, 40, 8), r(0, 8, 40, 16), r(40, 0, 60, 8)])).toEqual([]);
  });
  it('reports overlapping pairs in index order', () => {
    expect(overlappingPairs([r(0, 0, 10, 10), r(50, 0, 60, 10), r(5, 5, 15, 15), r(55, 5, 70, 9)])).toEqual([
      [0, 2],
      [1, 3],
    ]);
  });
  it('demo footprint: 40×8 + 20×8 adjacent = 480 sf', () => expect(floorFootprintSqFt(DEMO)).toBe(480));
  it('a rotated 20ft box touching a 40ft box is not overlapping', () => {
    // 40hc at (0,0) occupies y 0..8. 20hc rot 90 at (40,0): centre (50,4) → x 46..54, y -6..14 — no contact.
    const f = floor([C('a', '40hc', 0, 0), C('b', '20hc', 40, 0, 90), C('c', '20hc', 0, 0)]);
    const o = overlappingContainerIds(f);
    expect(o.pairs).toEqual([['a', 'c']]);
    expect([...o.ids].sort()).toEqual(['a', 'c']);
  });
});

describe('clampOpeningPosition', () => {
  it('pulls a 3 ft window back onto an 8 ft end wall: max centre 8 − 1.5 = 6.5', () =>
    expect(clampOpeningPosition(30, 8, 3)).toBe(6.5));
  it('minimum centre is half the opening width', () => expect(clampOpeningPosition(-5, 40, 3)).toBe(1.5));
  it('leaves a valid position alone', () => expect(clampOpeningPosition(20, 40, 6)).toBe(20));
  it('centres an opening as wide as (or wider than) the wall', () => {
    expect(clampOpeningPosition(1, 8, 8)).toBe(4);
    expect(clampOpeningPosition(1, 8, 10)).toBe(4);
  });
  it('non-finite input is centred', () => expect(clampOpeningPosition(Number.NaN, 20, 3)).toBe(10));
});

describe('computeFloorElevations', () => {
  it('stacks on the tallest container of the level below', () => {
    // ground: 20std (8.5) → level 2 at 8.5; level 2: 40hc (9.5) → level 3 at 18
    expect(computeFloorElevations([floor([C('a', '20std', 0, 0)]), floor([C('b', '40hc', 0, 0)]), floor([])])).toEqual([
      0, 8.5, 18,
    ]);
  });
  it('uses the tallest when heights are mixed', () => {
    expect(computeFloorElevations([floor([C('a', '20std', 0, 0), C('b', '40hc', 0, 8)]), floor([])])).toEqual([0, 9.5]);
  });
  it('empty levels count 9.5 ft (original rule)', () =>
    expect(computeFloorElevations([floor([]), floor([]), floor([])])).toEqual([0, 9.5, 19]));
});

describe('computeAllowances (placeholder allowances, integer cents)', () => {
  it('reproduces the original demo total of $63,840', () => {
    // containers 6,500 + 4,200; openings 1,900 + 900 + 500 + 800; deck 38×8 = 304 sf × $35 = 10,640;
    // finish 480 sf × $80 = 38,400 → 10,700 + 4,100 + 10,640 + 38,400 = 63,840
    const s = computeAllowances([DEMO], LEGACY);
    expect(s.totalCents).toBe(6_384_000);
    expect(s.categories.map((c) => [c.key, c.amountCents])).toEqual([
      ['containers', 1_070_000],
      ['openings', 410_000],
      ['walls', 0],
      ['outdoor', 1_064_000],
      ['finish', 3_840_000],
    ]);
  });
  it('lines always sum to the total', () => {
    const s = computeAllowances([DEMO], LEGACY);
    expect(s.lines.reduce((a, l) => a + l.amountCents, 0)).toBe(s.totalCents);
    expect(s.categories.reduce((a, c) => a + c.amountCents, 0)).toBe(s.totalCents);
  });
  it('walls are priced per linear foot: 3-4-5 interior wall = 5 lf × $55 = $275', () => {
    const s = computeAllowances([floor([{ id: 'w', kind: 'wall', type: 'interior', x1: 0, y1: 0, x2: 3, y2: 4 }])], LEGACY);
    expect(s.lines).toEqual([
      expect.objectContaining({
        key: 'wall.interior',
        quantity: 5,
        unit: 'lf',
        amountCents: 27_500,
      }),
    ]);
  });
  it('rounds each line to the cent: √2 lf partition × $35 = $49.497… → 4,950¢', () => {
    const s = computeAllowances([
      floor([
        {
          id: 'w',
          kind: 'wall',
          type: 'partition',
          x1: 0,
          y1: 0,
          x2: 1,
          y2: 1,
        },
      ]),
    ], LEGACY);
    expect(s.totalCents).toBe(4_950);
  });
  it('stairs are per each; roofs per plan sf', () => {
    const s = computeAllowances([
      floor([
        {
          id: 's',
          kind: 'outdoor',
          type: 'stairs',
          x: 0,
          y: 0,
          rotation: 0,
          widthFt: 10,
          lengthFt: 20,
        },
        {
          id: 'r',
          kind: 'outdoor',
          type: 'roofPitched',
          x: 0,
          y: 0,
          rotation: 0,
          widthFt: 10,
          lengthFt: 40,
        },
      ]),
    ], LEGACY);
    // stairs 1 × $1,200; roof 400 sf × $18 = $7,200
    expect(s.totalCents).toBe(120_000 + 720_000);
  });
  it('overlapping containers: finish counted on the union footprint', () => {
    // 2 × $6,500 containers + 320 sf × $80 = 13,000 + 25,600
    expect(computeAllowances([floor([C('a', '40hc', 0, 0), C('b', '40hc', 0, 0)])], LEGACY).totalCents).toBe(3_860_000);
  });
  it('uses user-edited rates and reports their source', () => {
    const t = defaultAllowances();
    t['container.40hc'] = {
      ...t['container.40hc']!,
      rateCents: 700_000,
      source: 'user',
    };
    const s = computeAllowances([floor([C('a', '40hc', 0, 0)])], t);
    expect(s.lines[0]).toMatchObject({
      key: 'container.40hc',
      amountCents: 700_000,
      source: 'user',
    });
  });
  it('the default rates are the published averages: middle of each range, every line sourced (ADR 0023)', () => {
    const t = defaultAllowances();
    // 40' high cube one-trip: mean of the dealers' averages ≈ $5,000; door $1,350; interior finish $40/sf
    expect(t['container.40hc']).toMatchObject({ rateCents: 500_000, source: 'market-average' });
    expect(t['opening.door']!.rateCents).toBe(135_000);
    expect(t['finish.interior']!.rateCents).toBe(4_000);
    for (const [k, a] of Object.entries(t)) {
      const m = MARKET_AVERAGES[k]!;
      expect(a.source).toBe('market-average');
      expect(a.rateCents).toBe(Math.round(m.mid * 100));
      // not the low, not the high
      expect(m.mid).toBeGreaterThan(m.low);
      expect(m.mid).toBeLessThan(m.high);
      expect(m.sources.length).toBeGreaterThan(0);
      if (m.sources.length < 2) expect(m.weak).toBeTruthy();
      for (const src of m.sources) expect(src.url).toMatch(/^https:\/\//);
    }
  });
  it('an empty design costs nothing and has no lines', () => {
    const s = computeAllowances([floor([])]);
    expect(s.totalCents).toBe(0);
    expect(s.lines).toEqual([]);
  });
});

describe('snapRotation', () => {
  it.each([
    [0, 0],
    [90, 90],
    [100, 90],
    [-90, 270],
    [360, 0],
    [450, 90],
    [44, 0],
    [46, 90],
  ])('%d° → %d°', (input, out) => expect(snapRotation(input)).toBe(out));
});

describe('ftStr / money', () => {
  it.each([
    [0, "0'"],
    [0.5, '6"'],
    [6.8, `6'-10"`],
    [80 / 12, `6'-8"`],
    [11.99, "12'"], // original printed 11'-12"
    [19.875, `19'-11"`],
    [-3.5, `-3'-6"`],
  ])('ftStr(%d) = %s', (v, s) => expect(ftStr(v)).toBe(s));
  it('non-finite', () => expect(ftStr(Number.NaN)).toBe('—'));
  it('money', () => {
    expect(money(6_384_000)).toBe('$63,840');
    expect(money(4_950, true)).toBe('$49.50');
    expect(money(-12_345)).toBe('-$123');
  });
});
