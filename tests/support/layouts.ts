/**
 * Deterministic large-home layouts for tests, screenshots and performance runs.
 *
 * Containers are 40' high cubes arranged in "wings" of four side by side (combined with joins:
 * shared walls removed), three wings per row with a 5 ft gap, on several levels. Upper levels
 * sit exactly on the corner castings of the level below. Each box gets windows/doors, an
 * interior partition and a furniture item, so every renderer path and the takeoff are exercised.
 */
import { CONTAINER_SPECS, SCHEMA_ID, SCHEMA_VERSION, defaultAllowances, type Design, type Entity } from '../../packages/model/src/v4/index.js';

const L = CONTAINER_SPECS['40hc'].external.lengthMm; // 12192
const W = CONTAINER_SPECS['40hc'].external.widthMm; // 2438
const GAP = 1524;
const WING_ROWS = 4;
const WINGS_PER_ROW = 3;

export function levelsFor(n: number) {
  return n <= 16 ? 2 : n <= 48 ? 3 : 4;
}

export function largeHome(n: number, opts: { levels?: number; name?: string } = {}): Design {
  const levels = opts.levels ?? levelsFor(n);
  const perLevel = Array.from({ length: levels }, (_, i) => Math.floor(n / levels) + (i < n % levels ? 1 : 0));
  const d: Design = {
    schema: SCHEMA_ID,
    schemaVersion: SCHEMA_VERSION,
    id: `perf-${n}`,
    name: opts.name ?? `Large home — ${n} containers`,
    units: 'imperial',
    createdAt: '2026-12-12T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z',
    levels: Array.from({ length: levels }, (_, i) => ({ id: `L${i}`, name: i === 0 ? 'Ground' : `Level ${i + 1}` })),
    entities: {},
    spaces: {},
    allowances: defaultAllowances(),
  };
  const add = (e: Entity) => (d.entities[e.id] = e);
  let seq = 0;
  const id = (p: string) => `${p}${String(seq++).padStart(5, '0')}`;
  for (let lv = 0; lv < levels; lv++) {
    const levelId = `L${lv}`;
    const ids: string[] = [];
    for (let k = 0; k < perLevel[lv]!; k++) {
      const wing = Math.floor(k / WING_ROWS);
      const row = k % WING_ROWS;
      const col = wing % WINGS_PER_ROW;
      const wr = Math.floor(wing / WINGS_PER_ROW);
      const cx = col * (L + GAP) + L / 2;
      const cy = wr * (WING_ROWS * W + 2 * GAP) + row * W + W / 2;
      const cid = id('c');
      ids.push(cid);
      add({ id: cid, levelId, kind: 'container', spec: '40hc', cx, cy, rot: 0, label: `L${lv + 1}-W${wing + 1}-${row + 1}` });
      if (row > 0) add({ id: id('j'), levelId, kind: 'join', a: ids[k - 1]!, b: cid, status: 'preliminary-engineering' });
      const lastInWing = row === WING_ROWS - 1 || k === perLevel[lv]! - 1;
      if (row === 0) {
        add({ id: id('o'), levelId, kind: 'opening', type: 'window', hostId: cid, side: 'N', offsetMm: 3000, widthMm: 914.4, heightMm: 1219.2, sillMm: 914.4 });
        add({ id: id('o'), levelId, kind: 'opening', type: 'window', hostId: cid, side: 'N', offsetMm: 9000, widthMm: 914.4, heightMm: 1219.2, sillMm: 914.4 });
      }
      if (lastInWing)
        add(
          lv === 0
            ? { id: id('o'), levelId, kind: 'opening', type: 'slidingDoor', hostId: cid, side: 'S', offsetMm: 6096, widthMm: 1828.8, heightMm: 2032, sillMm: 0 }
            : { id: id('o'), levelId, kind: 'opening', type: 'largeWindow', hostId: cid, side: 'S', offsetMm: 6096, widthMm: 1524, heightMm: 1219.2, sillMm: 914.4 },
        );
      add({ id: id('o'), levelId, kind: 'opening', type: 'picWindow', hostId: cid, side: 'E', offsetMm: W / 2, widthMm: 1219.2, heightMm: 1524, sillMm: 609.6 });
      // partition across the box, 3.6 m from its west end
      add({ id: id('w'), levelId, kind: 'wall', type: 'partition', x1: cx - L / 2 + 3600, y1: cy - W / 2 + 60, x2: cx - L / 2 + 3600, y2: cy + W / 2 - 60, thicknessMm: 101.6 });
      const furn = (['bedQueen', 'sofa', 'diningTable6', 'desk'] as const)[row]!;
      add({ id: id('f'), levelId, kind: 'furniture', type: furn, cx: cx + 2000, cy, rot: 0 });
    }
    if (lv === 0) {
      // a deck south of every full wing row
      const wings = Math.ceil(perLevel[0]! / WING_ROWS);
      for (let w = 0; w < wings; w += WINGS_PER_ROW) {
        const wr = Math.floor(w / WINGS_PER_ROW);
        const y = wr * (WING_ROWS * W + 2 * GAP) + WING_ROWS * W + GAP / 2;
        add({ id: id('d'), levelId, kind: 'outdoor', type: 'deck', cx: (Math.min(WINGS_PER_ROW, wings - w) * (L + GAP) - GAP) / 2, cy: y, rot: 0, widthMm: Math.min(WINGS_PER_ROW, wings - w) * (L + GAP) - GAP, depthMm: GAP - 200 });
      }
    }
  }
  return d;
}

export const PERF_SIZES = [16, 32, 48, 100] as const;
