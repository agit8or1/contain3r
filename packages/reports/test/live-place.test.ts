/** The live check while placing against the full check: what it says must not differ (directive 2026-12-27, phase 22). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { TOILET_ROOM, designSnapshot, nearestPlace, placeAdvice, placeWorld, type PlaceFloor } from '@contain3r/engine';
import { designFacts, noStanding } from '../src/checks/facts.js';
import { findings, fixtureLimits } from '../src/checks/findings.js';

const floors = (d: Design): PlaceFloor[] => designSnapshot(d).rooms.map((r) => ({ levelId: r.levelId, name: r.name, rects: r.finished?.rects ?? [] }));

it('uses the room at toilets of the code draft', () => {
  const lim = fixtureLimits();
  expect(TOILET_ROOM.sideMm).toBeCloseTo(lim.sideMm, 1);
  expect(TOILET_ROOM.frontMm).toBeCloseTo(lim.frontMm, 1);
});

it('agrees with the full check on everything in every sample', () => {
  const wrong: string[] = [];
  for (const s of SAMPLE_DESIGNS) {
    const d = sampleDesign(s.id)!;
    const f = designFacts(d);
    const none = new Set(f.rooms.flatMap((r) => noStanding(f, r).map((e) => e.id)));
    for (const l of d.levels) {
      const w = placeWorld(d, l.id, floors(d));
      for (const e of Object.values(d.entities)) {
        if (e.levelId !== l.id) continue;
        const a = placeAdvice(w, e);
        for (const i of a?.issues ?? []) {
          const stands = i.text.startsWith('Nowhere to stand') ? e.id : i.text.startsWith('Takes the place') ? i.by! : null;
          if (i.state === 'conflict' || (stands && !none.has(stands))) wrong.push(`${s.id} ${e.id}: ${i.text}`);
        }
      }
    }
  }
  expect(wrong).toEqual([]);
}, 120_000);

describe('a toilet put into a bathroom', () => {
  const d = sampleDesign('two-bedroom')!;
  const old = Object.values(d.entities).find((e): e is FurnitureEntity => e.kind === 'furniture' && e.type === 'toilet')!;
  const w = placeWorld(d, old.levelId, floors(d), new Set([old.id]));
  const at = (dx: number, dy: number, rot = old.rot) => placeAdvice(w, { ...old, cx: old.cx + dx, cy: old.cy + dy, rot })!;
  it('is right where it was, and a conflict in walls and other things, with words for it', () => {
    expect(at(0, 0).state).toBe('valid');
    expect(at(0, 0).needs).toHaveLength(2);
    const states = [[2000, 0], [-2000, 0], [0, 2000], [0, -2000]].map(([x, y]) => at(x!, y!));
    expect(states.filter((a) => a.state === 'conflict').length).toBeGreaterThan(1);
    for (const a of states) if (a.state !== 'valid') expect(a.issues[0]!.text.length).toBeGreaterThan(8);
  });
  it('the place proposed instead is right in the whole home too', () => {
    const before = findings(d).filter((x) => x.severity === 'critical').map((x) => x.id);
    let n = 0;
    for (const [dx, dy] of [[250, 0], [-250, 0], [0, 250], [0, -250], [400, 400]] as const) {
      const e = { ...old, cx: old.cx + dx, cy: old.cy + dy };
      if (placeAdvice(w, e)!.state === 'valid') continue;
      const p = nearestPlace(w, e);
      if (!p) continue;
      n++;
      const next = { ...d, entities: { ...d.entities, [old.id]: p } };
      expect(findings(next).filter((x) => x.severity === 'critical' && x.ids.includes(old.id) && !before.includes(x.id)).map((x) => x.text)).toEqual([]);
    }
    expect(n).toBeGreaterThan(0);
  }, 60_000);
});

it('looks at containers, openings and devices as well', () => {
  const d = sampleDesign('two-bedroom')!;
  const L = d.levels[0]!.id;
  const w = placeWorld(d, L, floors(d));
  const box = Object.values(d.entities).find((e) => e.kind === 'container')!;
  expect(placeAdvice(w, { ...box, id: 'n', cy: box.cy + 100 } as typeof box)!.state).toBe('conflict');
  expect(placeAdvice(w, { ...box, id: 'n', cy: box.cy + 20_000 } as typeof box)!.state).toBe('valid');
  const door = Object.values(d.entities).find((e) => e.kind === 'opening' && e.hostId !== null)!;
  expect(placeAdvice(w, { ...door, id: 'n' } as typeof door)!.issues[0]!.text).toMatch(/^Overlaps the/);
  expect(placeAdvice(w, { id: 'n', kind: 'opening', type: 'door', levelId: L, hostId: null, cx: 0, cy: 0, rot: 0, widthMm: 900, heightMm: 2000, sillMm: 0 } as never)!.state).toBe('concern');
});
