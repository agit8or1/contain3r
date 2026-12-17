/**
 * Door opening animation and cargo doors (realistic-renderer directive §2, §3): how far a door is
 * open is a view state (0 … 1). Hinged leaves turn about the hinge on the swing face, rigidly, and
 * meet the shut and open leaves at the ends; sliding panels slide; a container's cargo doors swing
 * out to 270°, against the side walls. Collision and the design never see the in-between states.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { emptyDesign, type ContainerEntity, type Design, type Entity, type HostedOpening, type OpeningEntity, type WallEntity } from '@contain3r/model/v4';
import { containerRect, openingHost, openingPlacement } from '@contain3r/geometry';
import {
  CARGO_OPEN_DEG,
  DesignScene,
  LEAF_MM,
  containerVisualParts,
  doorFace,
  entityParts,
  hasCargoDoors,
  openingLayout,
  openingVisualParts,
  partsContext,
  turnPart,
  type Part,
  type VisualPart,
} from '../src/index.js';

const box = (id: string, rot: ContainerEntity['rot'] = 0): ContainerEntity => ({ id, levelId: 'g', kind: 'container', spec: '20std', cx: 1000, cy: -500, rot });
const wall: WallEntity = { id: 'w', levelId: 'g', kind: 'wall', x1: 20000, y1: 0, x2: 23000, y2: 2000, thicknessMm: 120 } as WallEntity;
const opening = (id: string, type: OpeningEntity['type'], hostId: string, side: HostedOpening['side'] = 'N', widthMm = 900): OpeningEntity =>
  ({ id, levelId: 'g', kind: 'opening', type, hostId, side, offsetMm: 800, widthMm, heightMm: 2000, sillMm: 0 }) as unknown as OpeningEntity;

function design(...es: Entity[]): Design {
  const d = emptyDesign('doors');
  d.levels = [{ id: 'g', name: 'Ground' }] as Design['levels'];
  for (const e of es) d.entities[e.id] = e;
  return d;
}
const ctxAt = (d: Design, amounts: Record<string, number>) =>
  partsContext(d, { openDoors: new Set(Object.keys(amounts).filter((k) => amounts[k]! >= 1)), doorAmount: (id) => amounts[id] ?? 0 });
const leaves = (d: Design, id: string, t: number) => (entityParts(d, d.entities[id]!, 2896, ctxAt(d, { [id]: t })) as Part[]).filter((p) => p.bucket === 'door');

/** Plan corners of a part (mm), from its centre, size and rotY (parts.ts convention). */
function corners(p: Part): [number, number][] {
  const ex = [Math.cos(-p.rotY), Math.sin(-p.rotY)];
  const ez = [Math.sin(p.rotY), Math.cos(p.rotY)];
  const out: [number, number][] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push([p.cx + (sx * p.sx * ex[0]! + sz * p.sz * ez[0]!) / 2, p.cz + (sx * p.sx * ex[1]! + sz * p.sz * ez[1]!) / 2]);
  return out;
}
/** Same plan rectangle, whatever order or axes the corners come in. */
function sameRect(p: Part, q: Part, tol = 1) {
  const a = corners(p);
  for (const [x, y] of corners(q)) expect(Math.min(...a.map(([u, v]) => Math.hypot(u - x, v - y)))).toBeLessThan(tol);
  expect(p.y0).toBeCloseTo(q.y0, 6);
  expect(p.sy).toBeCloseTo(q.sy, 6);
}

describe('turnPart', () => {
  it('turns a part rigidly about a plan point (counter-clockwise in plan x, y)', () => {
    const p: Part = { bucket: 'door', cx: 1000, cz: 0, y0: 0, sx: 800, sy: 2000, sz: 40, rotY: 0, color: 0 };
    const q = turnPart(p, 0, 0, Math.PI / 2);
    expect(q.cx).toBeCloseTo(0, 6);
    expect(q.cz).toBeCloseTo(1000, 6);
    // the long side now runs along plan y
    const ys = corners(q).map((c) => c[1]);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(800, 6);
  });
});

describe('hinged doors swing about their hinge', () => {
  for (const [name, hostId, side] of [
    ['container side', 'c', 'N'],
    ['container end (rotated host)', 'c', 'W'],
    ['interior wall', 'w', 'S'],
  ] as const)
    for (const type of ['door', 'doubleDoor'] as const)
      it(`${type} in a ${name}: continuous at shut and open, rigid, never through the far face`, () => {
        const d = design({ ...box('c', 90) }, wall, opening('o', type, hostId, side, type === 'doubleDoor' ? 1600 : 900));
        const o = d.entities.o as OpeningEntity;
        const host = openingHost(d, o)!;
        const pl = openingPlacement(o, host)!;
        const shut = leaves(d, 'o', 0);
        const open = leaves(d, 'o', 1);
        expect(shut.length).toBe(type === 'doubleDoor' ? 2 : 1);
        // the ends of the swing meet the shut and the open leaves
        leaves(d, 'o', 1e-7).forEach((p, i) => sameRect(p, shut[i]!));
        leaves(d, 'o', 1 - 1e-7).forEach((p, i) => sameRect(p, open[i]!));
        const L = openingLayout(o, pl, host as ContainerEntity | WallEntity, 2896, ctxAt(d, {}));
        const far = L.swing === 1 ? L.n0 : L.n1; // the face the leaves never pass
        for (const t of [0.1, 0.25, 0.5, 0.75, 0.9]) {
          const mid = leaves(d, 'o', t);
          mid.forEach((p, i) => {
            // rigid: the same leaf, turned by 90° × t from the shut one
            expect(p.sx * p.sz).toBeCloseTo(shut[i]!.sx * shut[i]!.sz, 6);
            const turn = Math.abs(Math.atan2(Math.sin(p.rotY - shut[i]!.rotY), Math.cos(p.rotY - shut[i]!.rotY)));
            expect(turn).toBeCloseTo((Math.PI / 2) * t, 6);
            for (const [x, y] of corners(p)) {
              const n = (x - pl.center.x) * pl.normal.x + (y - pl.center.y) * pl.normal.y;
              expect(n * L.swing).toBeGreaterThanOrEqual(far * L.swing - LEAF_MM / 2 - 0.01);
            }
          });
        }
      });

  it('handles and panels go with the leaf; hinges stay on the jamb', () => {
    const d = design(box('c'), opening('o', 'door', 'c'));
    const o = d.entities.o as OpeningEntity;
    const host = d.entities.c as ContainerEntity;
    const pl = openingPlacement(o, host)!;
    const at = (t: number) => openingVisualParts(o, pl, host, 2896, ctxAt(d, { o: t }));
    const shut = at(0);
    const half = at(0.5);
    expect(half.length).toBe(shut.length);
    const moved = half.filter((p, i) => Math.abs(p.cx - shut[i]!.cx) + Math.abs(p.cz - shut[i]!.cz) > 1);
    // 2 faces × (2 panels + rose + lever + spindle) turn; threshold, casings, flashing, hinges stay
    expect(moved.length).toBe(10);
    for (const p of moved) expect(Math.abs(Math.abs(p.rotY - shut[0]!.rotY) % Math.PI)).toBeGreaterThan(0.1);
    // fully open: the hinges are hidden, as before
    expect(at(1).length).toBe(shut.length - 3);
  });

  it('a sliding door slides its panel part way', () => {
    const d = design(box('c'), opening('o', 'slidingDoor', 'c', 'N', 1800));
    const glass = (t: number) => (entityParts(d, d.entities.o!, 2896, ctxAt(d, { o: t })) as Part[]).filter((p) => p.bucket === 'window');
    const [, s0] = glass(0);
    const [, s1] = glass(1);
    const [, sh] = glass(0.5);
    expect(sh!.cx).toBeCloseTo((s0!.cx + s1!.cx) / 2, 6);
    expect(sh!.cz).toBeCloseTo((s0!.cz + s1!.cz) / 2, 6);
  });

  it('collision contexts (no amounts) stay shut or open: the animation is never walked into', () => {
    const d = design(box('c'), opening('o', 'door', 'c'));
    const plain = (open: boolean) => JSON.stringify(entityParts(d, d.entities.o!, 2896, partsContext(d, { openDoors: new Set(open ? ['o'] : []) })));
    expect(JSON.stringify(entityParts(d, d.entities.o!, 2896, ctxAt(d, { o: 0 })))).toBe(plain(false));
    expect(JSON.stringify(entityParts(d, d.entities.o!, 2896, ctxAt(d, { o: 1 })))).toBe(plain(true));
  });
});

describe('cargo doors', () => {
  const visual = (c: ContainerEntity, t: number) => {
    const d = design(c);
    return containerVisualParts(c, entityParts(d, c, 2896, partsContext(d)) as Part[], 'full', t);
  };
  for (const rot of [0, 90, 180, 270] as const)
    it(`at ${rot}°: shut by default; opened they fold back outside the side walls, and the end wall shows`, () => {
      const c = box('a', rot);
      const d = design(c);
      expect(hasCargoDoors(c, entityParts(d, c, 2896, partsContext(d)) as Part[])).toBe(true);
      const shut = visual(c, 0);
      expect(JSON.stringify(shut)).toBe(JSON.stringify(containerVisualParts(c, entityParts(d, c, 2896, partsContext(d)) as Part[], 'full')));
      const R = containerRect(c);
      const inside = (x: number, y: number) => x > R.minX + 1 && x < R.maxX - 1 && y > R.minY + 1 && y < R.maxY - 1;
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const v = visual(c, t);
        const turned = v.filter((p): p is VisualPart => !!p.decor);
        // both leaves with their bars, guides, handles and hinges
        expect(turned.filter((p) => p.shape === 'bar').length).toBe(4);
        for (const p of turned) for (const [x, y] of corners(p)) expect(inside(x, y)).toBe(false);
        if (t === 1) {
          // 270°: each leaf lies along a side wall, just outside it, beside the door end
          const f = doorFace(c);
          const along = f === 'minX' || f === 'maxX' ? 'x' : 'y';
          for (const p of turned.filter((q) => q.shape === 'bar')) {
            const [x, y] = [p.cx, p.cz];
            if (along === 'x') expect(y < R.minY || y > R.maxY).toBe(true);
            else expect(x < R.minX || x > R.maxX).toBe(true);
          }
          expect(((CARGO_OPEN_DEG * Math.PI) / 180) % (Math.PI / 2)).toBeCloseTo(0, 9);
        }
        // the end steel is drawn as corrugated wall behind the open leaves
        expect(v.filter((p) => p.shape === 'corrugated' && !p.decor).length).toBeGreaterThan(shut.filter((p) => p.shape === 'corrugated').length - 40);
      }
    });

  it('shell parts never change with the cargo doors', () => {
    const c = box('a', 90);
    const d = design(c);
    const before = JSON.stringify(entityParts(d, c, 2896, partsContext(d)));
    expect(JSON.stringify(entityParts(d, c, 2896, ctxAt(d, { a: 1 })))).toBe(before);
  });

  it('a door end cut by an opening has no cargo doors to open', () => {
    const c = box('a');
    const d = design(c, opening('o', 'window', 'a', 'E'));
    expect(hasCargoDoors(c, entityParts(d, c, 2896, partsContext(d)) as Part[])).toBe(false);
  });
});

describe('scene animation', () => {
  it('opens a door over time, then stops; the open state (collision) changes at once', () => {
    const d = design(box('c'), opening('o', 'door', 'c'));
    const s = new DesignScene();
    s.sync(d);
    const t0 = performance.now();
    s.setDoorOpen('o', true, 1000);
    expect(s.isDoorOpen('o')).toBe(true);
    expect(s.doorsMoving).toBe(true);
    expect(s.stepDoors(t0 + 400)).toBe(true);
    expect(s.stepDoors(t0 + 5000)).toBe(false);
    expect(s.doorsMoving).toBe(false);
    // shutting again without animation is immediate
    s.setDoorOpen('o', false);
    expect(s.doorsMoving).toBe(false);
    s.dispose();
  });

  it('with the cargo doors open, the end wall shows behind them (steel, not the gasket or the inside)', () => {
    const d = design({ ...box('a'), cx: 0, cy: 0 });
    const s = new DesignScene();
    s.sync(d);
    s.setDoorOpen('a', true);
    for (let z = -0.9; z <= 0.9; z += 0.05) {
      const h = new THREE.Raycaster(new THREE.Vector3(6, 1.2, z), new THREE.Vector3(-1, 0, 0)).intersectObject(s.root, true)[0];
      expect(h?.object.userData.key).toBe('container|corrugated');
    }
    s.dispose();
  });

  it('open cargo doors stay out of the container bounds (picking, framing)', () => {
    const d = design(box('a'));
    const s = new DesignScene();
    s.sync(d);
    s.setDoorOpen('a', true);
    const b = s.entityBoxMm('a')!;
    const R = containerRect(d.entities.a as ContainerEntity);
    expect(b.min.x).toBeGreaterThanOrEqual(R.minX - 0.5);
    expect(b.max.x).toBeLessThanOrEqual(R.maxX + 0.5);
    expect(b.min.z).toBeGreaterThanOrEqual(R.minY - 0.5);
    expect(b.max.z).toBeLessThanOrEqual(R.maxY + 0.5);
    s.dispose();
  });
});
