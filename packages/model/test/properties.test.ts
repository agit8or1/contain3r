/** Property-based tests (fast-check) with independent brute-force oracles. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  catalog,
  clampOpeningPosition,
  computeAllowances,
  importDesign,
  overlappingPairs,
  serializeDesign,
  sideLength,
  unionArea,
  type Rect,
} from '../src/index.js';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const RUNS = Number(env.FC_RUNS ?? 2000);

/** Integer-coordinate rectangles in a small grid so a raster count is an exact oracle. */
const intRect = fc
  .tuple(
    fc.integer({ min: -12, max: 12 }),
    fc.integer({ min: -12, max: 12 }),
    fc.integer({ min: 0, max: 10 }),
    fc.integer({ min: 0, max: 10 }),
  )
  .map(([x, y, w, h]): Rect => ({
    minX: x,
    minY: y,
    maxX: x + w,
    maxY: y + h,
  }));

function rasterArea(rs: Rect[]): number {
  let n = 0;
  for (let x = -12; x < 22; x++)
    for (let y = -12; y < 22; y++)
      if (rs.some((r) => x >= r.minX && x + 1 <= r.maxX && y >= r.minY && y + 1 <= r.maxY)) n++;
  return n;
}

describe('unionArea properties', () => {
  it('equals an exact raster count (independent oracle)', async () => {
    await fc.assert(
      fc.property(fc.array(intRect, { maxLength: 12 }), (rs) => unionArea(rs) === rasterArea(rs)),
      { numRuns: RUNS },
    );
  });
  it('is bounded by max(single) and sum, and unchanged by duplicates or order', async () => {
    await fc.assert(
      fc.property(fc.array(intRect, { minLength: 1, maxLength: 12 }), (rs) => {
        const areas = rs.map((r) => (r.maxX - r.minX) * (r.maxY - r.minY));
        const u = unionArea(rs);
        return (
          u >= Math.max(...areas) &&
          u <= areas.reduce((a, b) => a + b, 0) &&
          unionArea([...rs, ...rs]) === u &&
          unionArea([...rs].reverse()) === u
        );
      }),
      { numRuns: RUNS },
    );
  });
  it('is translation invariant', async () => {
    await fc.assert(
      fc.property(
        fc.array(intRect, { maxLength: 10 }),
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: -1000, max: 1000 }),
        (rs, dx, dy) =>
          unionArea(rs) ===
          unionArea(
            rs.map((r) => ({
              minX: r.minX + dx,
              maxX: r.maxX + dx,
              minY: r.minY + dy,
              maxY: r.maxY + dy,
            })),
          ),
      ),
      { numRuns: RUNS },
    );
  });
});

describe('overlappingPairs', () => {
  it('matches brute force', async () => {
    await fc.assert(
      fc.property(fc.array(intRect, { maxLength: 14 }), (rs) => {
        const brute: [number, number][] = [];
        for (let i = 0; i < rs.length; i++)
          for (let j = i + 1; j < rs.length; j++) {
            const a = rs[i]!,
              b = rs[j]!;
            const w = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
            const h = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
            if (w > 0 && h > 0) brute.push([i, j]);
          }
        expect(overlappingPairs(rs)).toEqual(brute);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('clampOpeningPosition', () => {
  it('keeps any opening that fits fully on its wall', async () => {
    await fc.assert(
      fc.property(
        fc.double({ noNaN: false }),
        fc.double({ min: 1, max: 60, noNaN: true }),
        fc.double({ min: 0.5, max: 60, noNaN: true }),
        (p, len, w) => {
          const c = clampOpeningPosition(p, len, w);
          return w >= len ? c === len / 2 : c - w / 2 >= -1e-9 && c + w / 2 <= len + 1e-9;
        },
      ),
      { numRuns: RUNS },
    );
  });
});

/** Designs built from arbitrary (often invalid) item-like objects. */
const ctypes = Object.keys(catalog.CONTAINERS);
const otypes = Object.keys(catalog.OPENINGS);
const anyItem = fc.oneof(
  fc.record({
    id: fc.constantFrom('i1', 'i2', 'i3', 'i4', 'x"y', ''),
    kind: fc.constant('container'),
    type: fc.constantFrom(...ctypes, '45hc'),
    x: fc.oneof(fc.double(), fc.integer({ min: -200, max: 200 })),
    y: fc.integer({ min: -200, max: 200 }),
    rotation: fc.oneof(fc.integer({ min: -720, max: 720 }), fc.constant(undefined)),
  }),
  fc.record({
    id: fc.constantFrom('o1', 'o2', 'o3'),
    kind: fc.constant('opening'),
    type: fc.constantFrom(...otypes, 'portal'),
    parentId: fc.constantFrom('i1', 'i2', 'zz'),
    side: fc.constantFrom('N', 'E', 'S', 'W', 'Q'),
    positionFt: fc.double({ min: -100, max: 100 }),
  }),
  fc.record({
    id: fc.constantFrom('d1', 'd2'),
    kind: fc.constant('outdoor'),
    type: fc.constantFrom('deck', 'stairs', 'roofFlat'),
    x: fc.integer(),
    y: fc.integer({ min: -9, max: 9 }),
    widthFt: fc.oneof(fc.double(), fc.string()),
    lengthFt: fc.double({ min: 0, max: 100 }),
  }),
  fc.anything(),
);
const anyDesign = fc.record({
  version: fc.constantFrom(2, 3, undefined, 'x'),
  nextId: fc.oneof(fc.integer(), fc.string()),
  floors: fc.array(
    fc.oneof(
      fc.record({
        name: fc.oneof(fc.string(), fc.integer()),
        items: fc.array(anyItem, { maxLength: 8 }),
      }),
      fc.anything(),
    ),
    { maxLength: 4 },
  ),
  allowances: fc.anything(),
});

describe('importDesign properties', () => {
  it('generator exercises the success path (guards against vacuous properties)', async () => {
    // fixed seed: the thresholds are statistical (openings ranged 16–43 per 1,000 unseeded draws),
    // so an unseeded sample failed now and then; a seed keeps the guard and makes it deterministic
    const designs = await fc.sample(anyDesign, { numRuns: 1000, seed: 20261214 });
    expect(designs).toHaveLength(1000);
    const samples = designs.map((d) => importDesign(d));
    const withItems = samples.filter((r) => r.ok && r.design.floors.some((f) => f.items.length > 0)).length;
    const withOpenings = samples.filter(
      (r) => r.ok && r.design.floors.some((f) => f.items.some((i) => i.kind === 'opening')),
    ).length;
    expect(withItems).toBeGreaterThan(150);
    expect(withOpenings).toBeGreaterThan(20);
  });

  it('never throws, on arbitrary JSON values or strings', async () => {
    await fc.assert(
      fc.property(
        fc.oneof(fc.anything(), fc.string(), fc.json(), anyDesign),
        (x) => typeof importDesign(x).ok === 'boolean',
      ),
      { numRuns: RUNS },
    );
  });

  it('output always satisfies the model invariants', async () => {
    await fc.assert(
      fc.property(anyDesign, (raw) => {
        const r = importDesign(raw);
        if (!r.ok) return true;
        const ids = new Set<string>();
        let prevElev = -1;
        for (const f of r.design.floors) {
          expect(f.elevation).toBeGreaterThan(prevElev);
          prevElev = f.elevation;
          const hosts = new Map(f.items.filter((i) => i.kind === 'container').map((c) => [c.id, c]));
          for (const it of f.items) {
            expect(ids.has(it.id)).toBe(false);
            ids.add(it.id);
            expect(it.id).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
            for (const v of Object.values(it)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
            if ('rotation' in it) expect([0, 90, 180, 270]).toContain(it.rotation);
            if (it.kind === 'opening' && !('free' in it)) {
              const host = hosts.get(it.parentId);
              expect(host?.kind).toBe('container');
              if (host?.kind === 'container') {
                const len = sideLength(host.type, it.side);
                const w = catalog.OPENINGS[it.type].widthFt;
                if (w < len) expect(it.positionFt - w / 2).toBeGreaterThanOrEqual(-1e-9);
                if (w < len) expect(it.positionFt + w / 2).toBeLessThanOrEqual(len + 1e-9);
              }
            }
          }
        }
        for (const f of r.design.floors)
          for (const it of f.items)
            if (/^i\d+$/.test(it.id)) expect(Number(it.id.slice(1))).toBeLessThan(r.design.nextId);
        const s = computeAllowances(r.design.floors, r.design.allowances);
        expect(Number.isInteger(s.totalCents)).toBe(true);
        return true;
      }),
      { numRuns: RUNS },
    );
  });

  it('is idempotent: re-importing a serialised result changes nothing and reports nothing', async () => {
    await fc.assert(
      fc.property(anyDesign, (raw) => {
        const r = importDesign(raw);
        if (!r.ok) return true;
        const again = importDesign(serializeDesign(r.design));
        expect(again.ok).toBe(true);
        if (again.ok) {
          expect(again.issues).toEqual([]);
          expect(again.design).toEqual(r.design);
        }
        return true;
      }),
      { numRuns: RUNS },
    );
  });

  it('regression (fast-check seed 2052923926): -0 coordinates import as 0, so re-import is identical', () => {
    const raw = { version: 2, nextId: '', floors: [{ name: '', items: [{ id: 'i1', kind: 'container', type: '20std', x: -0, y: 0, rotation: -0 }] }], allowances: {} };
    const r = importDesign(raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const c = r.design.floors[0]!.items[0] as { x: number; rotation: number };
    expect(Object.is(c.x, -0)).toBe(false);
    expect(Object.is(c.rotation, -0)).toBe(false);
    const again = importDesign(serializeDesign(r.design));
    expect(again.ok && again.design).toEqual(r.design);
  });
});
