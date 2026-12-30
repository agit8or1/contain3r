/** The space-planning engine (directive 2026-12-28): what it measures, that it explains itself, and that recovery keeps the home. */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, SCORE_PARTS, sampleDesign, validateDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { AREA_KINDS, findings, finishHome, furnitureFit, lackOf, placeScores, recover, roomComfort, scoreBand, spaceFloor, spaceReport } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';
import old from './fixtures/homes-build-100.json' with { type: 'json' };
import { drawnBefore } from './drawn-before.js';

/** Plans of build 100, kept as they were: they have the faults the engine is to find and mend. The samples of today no longer have them. */
const OLD = old as unknown as Record<keyof typeof old, Design>;

const area = (rs: readonly { minX: number; maxX: number; minY: number; maxY: number }[]) => rs.reduce((n, r) => n + (r.maxX - r.minX) * (r.maxY - r.minY), 0);
const bedroomWith = (type: FurnitureEntity['type']) => {
  const d = structuredClone(sampleDesign('one-bedroom')!);
  const bed = Object.values(d.entities).find((e): e is FurnitureEntity => e.kind === 'furniture' && /^bed/.test(e.type))!;
  bed.type = type;
  return { d, id: bed.id };
};

describe('where the floor goes', () => {
  it.each(SAMPLE_DESIGNS.map((s) => s.id))('%s: every part of the floor once, and never all free floor as waste', (id) => {
    const d = sampleDesign(id)!;
    const f = spaceFloor(d);
    for (const r of f.rooms) {
      const sum = r.areas.reduce((n, a) => n + a.areaMm2, 0);
      expect(Math.abs(sum - area(r.room.finished!.rects)), r.room.name).toBeLessThan(2000);
      for (const a of r.areas) {
        expect(a.spareMm2, a.id).toBeGreaterThanOrEqual(0);
        expect(a.spareMm2, a.id).toBeLessThanOrEqual(a.areaMm2 + 1);
        expect(AREA_KINDS[a.kind]).toBeDefined();
        if (a.spareMm2 > 0) expect(a.ideas.length, a.id).toBeGreaterThan(0);
        if (a.rects.length && a.kind !== 'dead-end') expect(Math.abs(area(a.rects) - a.areaMm2), a.id).toBeLessThan(2000);
      }
    }
    expect(new Set(f.rooms.flatMap((r) => r.areas.map((a) => a.id))).size).toBe(f.rooms.flatMap((r) => r.areas).length);
    expect(f.spareMm2).toBeLessThan(f.totalMm2);
  });
  it('a room the owner wants open has no spare floor', () => {
    const d = structuredClone(sampleDesign('pinwheel-eight')!);
    const before = spaceFloor(d);
    const big = [...before.rooms].sort((a, b) => b.areas.reduce((n, x) => n + x.spareMm2, 0) - a.areas.reduce((n, x) => n + x.spareMm2, 0))[0]!;
    d.space = { open: [big.room.room.key] };
    expect(spaceFloor(d).spareMm2).toBeLessThan(before.spareMm2);
    expect(spaceFloor(d).rooms.find((r) => r.room.room.key === big.room.room.key)!.areas.some((a) => a.kind === 'spare')).toBe(false);
  });
  it('a workshop is not measured as a home', () => {
    const d = structuredClone(sampleDesign('one-bedroom')!);
    for (const e of Object.values(d.entities)) if (e.kind === 'furniture') delete d.entities[e.id];
    const r = spaceReport(d);
    expect(r.floor.home).toBe(false);
    expect(r.floor.rooms.every((x) => x.target === null)).toBe(true);
    for (const k of ['rooms', 'furniture', 'privacy', 'storage']) expect(r.score.parts.find((p) => p.part === k)!.value, k).toBeNull();
  });
});

describe('room to use the furniture', () => {
  it('a king bed across a container is not said to fit; nothing is exchanged', () => {
    const { d, id } = bedroomWith('bedKing');
    const f = designFacts(d);
    const r = f.rooms.find((q) => q.furniture.some((e) => e.id === id))!;
    expect(furnitureFit(f, r).find((x) => x.id === id)!.state).toBe('poor');
    expect((d.entities[id] as FurnitureEntity).type).toBe('bedKing');
    expect(spaceReport(d).score.parts.find((p) => p.part === 'furniture')!.why.some((w) => /too small for it whichever way/.test(w.text))).toBe(true);
  });
});

describe('the score', () => {
  it('every missing point is explained, and the shares add up', () => {
    for (const s of SAMPLE_DESIGNS) {
      const { score } = spaceReport(sampleDesign(s.id)!);
      expect(score.value, s.id).toBeGreaterThan(0);
      expect(score.value, s.id).toBeLessThanOrEqual(100);
      expect(score.parts.reduce((n, p) => n + p.share, 0)).toBeCloseTo(1, 9);
      for (const p of score.parts) {
        if (p.value === null) expect(p.share, `${s.id} ${p.part}`).toBe(0);
        else expect(p.value, `${s.id} ${p.part}`).toBeCloseTo(Math.max(0, 100 - p.why.reduce((n, w) => n + w.points, 0)), 6);
        for (const w of p.why) expect(w.text, `${s.id} ${p.part}`).toMatch(/\.$/);
      }
    }
  }, 120_000);
  it('the usual shares are 100 together, and every number has the word of its band', () => {
    expect(Object.values(SCORE_PARTS).reduce((n, p) => n + p.share, 0)).toBe(100);
    expect([100, 90, 89.5, 89.4, 80, 79, 70, 69, 0].map((v) => scoreBand(v)[1])).toEqual(['excellent', 'excellent', 'excellent', 'good', 'good', 'improve', 'improve', 'poor', 'poor']);
  });
  it('an inch less than is comfortable costs less than a foot, and that less than no room at all', () => {
    const { d } = bedroomWith('bedQueen');
    const one = furnitureFit(designFacts(d), designFacts(d).rooms.find((r) => r.furniture.some((e) => /^bed/.test(e.type)))!)[0]!;
    const lack = (mm: number) => lackOf({ ...one, short: [{ where: 'before it', mm, leastMm: 457, goodMm: 762 }] });
    const all = [762, 737, 610, 457, 440, 200, 0].map(lack);
    expect(all).toEqual([...all].sort((a, b) => a - b));
    expect(new Set(all).size).toBe(all.length);
    expect([all[0], all[3], all.at(-1)]).toEqual([0, 0.5, 1]);
    expect(all[4]).toBeGreaterThan(0.6);
  });
  it('every storey and every room has a score of its own, and a worse room a lower one', () => {
    const d = structuredClone(sampleDesign('three-storey')!);
    const r = spaceReport(d);
    const all = placeScores(r);
    expect(all.filter((p) => !p.room).map((p) => p.levelId).sort()).toEqual(d.levels.map((l) => l.id).sort());
    expect(all.filter((p) => p.room).length).toBe(r.floor.rooms.length);
    for (const p of all) if (p.value !== null) expect(p.value >= 0 && p.value <= 100, p.room?.name ?? p.levelId).toBe(true);
    const lived = all.find((p) => p.room?.kind === 'bedroom' && p.room.openings.some((o) => o.outside))!;
    for (const o of lived.room!.openings) if (o.outside) delete d.entities[o.o.id];
    const dark = placeScores(spaceReport(d));
    expect(dark.find((p) => p.room?.room.key === lived.room!.room.key)!.value!).toBeLessThan(lived.value!);
    expect(dark.find((p) => !p.room && p.levelId === lived.levelId)!.value!).toBeLessThan(all.find((p) => !p.room && p.levelId === lived.levelId)!.value!);
  });
  it('shares, sizes and people are the owner’s to set', () => {
    const d = structuredClone(sampleDesign('three-bedroom')!);
    const usual = spaceReport(d);
    d.space = { shares: Object.fromEntries(Object.keys(SCORE_PARTS).map((k) => [k, k === 'light' ? 10 : 0])) };
    const light = spaceReport(d);
    expect(light.score.value).toBeCloseTo(light.score.parts.find((p) => p.part === 'light')!.value!, 9);
    const r = usual.floor.rooms.find((x) => x.target?.uses[0] === 'primary')!;
    d.space = { sizes: { primary: [5, 60] } };
    const own = spaceFloor(d).rooms.find((x) => x.room.room.key === r.room.room.key)!;
    expect(own.target!.own).toBe(true);
    expect(roomComfort(own, 'metric').met).toBeGreaterThanOrEqual(roomComfort(r, 'metric').met);
    d.space = { people: { adults: 2, children: 7 } };
    expect(spaceReport(d).score.parts.find((p) => p.part === 'rooms')!.why.some((w) => /Seats at the table: \d+ for 9 people\./.test(w.text))).toBe(true);
  });
  it('what stands in the way of building is listed, whatever the score', () => {
    const d = structuredClone(sampleDesign('three-bedroom')!);
    for (const e of Object.values(d.entities)) if (e.kind === 'opening' && e.hostId && d.entities[e.hostId]?.kind === 'container') delete d.entities[e.id];
    const list = findings(d);
    expect(list.some((x) => x.severity === 'critical')).toBe(true);
    expect(spaceReport(d, { findings: list }).score.mustSolve.length).toBe(list.filter((x) => x.severity === 'critical').length);
  });
  it('the wishes survive a file, and what cannot be read is named', () => {
    const d = structuredClone(sampleDesign('one-bedroom')!) as Design;
    d.space = { people: { adults: 2, guests: 1 }, mode: 'compact', sizes: { living: [12, 20] }, shares: { storage: 30 } };
    const back = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(back.ok && back.design.space).toEqual(d.space);
    const bad = validateDesign({ ...JSON.parse(JSON.stringify(d)), space: { people: { adults: -1 }, mode: 'huge', sizes: { attic: [1, 2] } } });
    expect(bad.ok && bad.design.space).toBeUndefined();
  });
});

describe('recovery', () => {
  it.each(['three-bedroom', 'courtyard-six'])('%s: the score only rises, nothing new is wrong, and the home stays what it is', (id) => {
    const d = sampleDesign(id)!;
    const was = JSON.stringify(d);
    const r = recover(d, { most: 3 });
    expect(JSON.stringify(d)).toBe(was);
    expect(r.steps.length).toBeGreaterThan(0);
    let last = r.base.score.value!;
    for (const s of r.steps) {
      expect(s.before).toBeCloseTo(last, 6);
      expect(s.after).toBeGreaterThan(s.before);
      last = s.after;
    }
    expect(r.report.score.value).toBeCloseTo(last, 6);
    expect(homeCounts(designFacts(r.next))).toEqual(homeCounts(designFacts(d)));
    const [a, b] = [d, r.next].map((x) => findings(x).filter((q) => q.severity === 'critical' || q.severity === 'warning').length);
    expect(b).toBeLessThanOrEqual(a!);
    // nothing anybody placed is gone or of another size
    for (const e of Object.values(d.entities)) if (e.kind === 'furniture') expect(r.next.entities[e.id], e.id).toBeDefined();
    const types = (x: Design) => Object.values(x.entities).flatMap((e) => (e.kind === 'furniture' && /^bed/.test(e.type) ? [e.type] : [])).sort();
    expect(types(r.next)).toEqual(types(d));
  }, 120_000);
  it('a limit of work gives the same plan every time, the first steps of the whole one', () => {
    const d = finishHome(OLD['three-bedroom'], { electrical: true, hvac: true, space: false }).design;
    const [a, b, all] = [recover(d, { looks: 30 }), recover(d, { looks: 30 }), recover(d)];
    const labels = (r: typeof a) => r.steps.map((s) => s.label);
    expect(labels(a)).toEqual(labels(b));
    expect(a.steps.length).toBeLessThan(all.steps.length);
    expect(labels(all).slice(0, a.steps.length)).toEqual(labels(a));
  }, 120_000);
  it('a wider bedroom is not paid for with a passage one squeezes through', () => {
    const d = finishHome(drawnBefore('courtyard-ten'), { electrical: true, hvac: true, space: false }).design;
    const r = recover(d);
    const lack = (x: typeof r.report) => x.floor.facts.rooms.reduce((n, q) => n + q.halls.reduce((m, h) => m + Math.max(0, 914 - h.widthMm), 0), 0);
    expect(lack(r.report)).toBeLessThanOrEqual(lack(r.base) + 25 * r.steps.length);
    const beds = (x: typeof r.report) => x.floor.facts.rooms.reduce((n, q) => n + (q.kind === 'bedroom' ? q.areaMm2 : 0), 0);
    expect(beds(r.report)).toBeGreaterThan(beds(r.base) * 1.1);
  }, 240_000);
});

describe('two changes that are worth it only together', () => {
  it('the king bed goes to a room that is made larger for it, once no single change helps; every step is whole', () => {
    const d = finishHome(OLD['large-residence'], { electrical: true, hvac: true, space: false }).design;
    const king = (x: Design) => { const r = spaceReport(x).floor.rooms.find((q) => q.room.furniture.some((e) => e.type === 'bedKing'))!; return r.netMm2 / 92903.04; };
    expect(king(d)).toBeLessThan(90);
    const r = recover(d, { looks: 160 });
    expect(king(r.next)).toBeGreaterThan(130);
    expect(r.steps.some((s) => s.kind === 'exchange' && / and move the wall of /.test(s.label))).toBe(true);
    const first = r.steps.findIndex((s) => / and move the wall of /.test(s.label));
    expect(first).toBeGreaterThan(0);
    for (const s of r.steps) {
      expect(s.after).toBeGreaterThan(s.before);
      expect(findings(s.next).filter((x) => x.rule === 'access.stair-wall')).toEqual([]);
    }
    const beds = (x: Design) => Object.values(x.entities).flatMap((e) => (e.kind === 'furniture' && /^bed/.test(e.type) ? [e.type] : [])).sort();
    expect(beds(r.next)).toEqual(beds(d));
    // without leave to exchange beds there is none
    expect(recover(d, { looks: 40, kinds: ['wall', 'storage'] }).steps.every((s) => s.kind !== 'exchange')).toBe(true);
  }, 240_000);
});

describe('an inside door moved along its wall', () => {
  it('over the samples and the homes of build 100: some home gains by it; the door keeps its size, its wall and its two rooms, and no wall moves', () => {
    let moved = 0;
    const homes: [string, Design][] = [...SAMPLE_DESIGNS.map(({ id }): [string, Design] => [id, sampleDesign(id, new Date(0))!]), ...Object.entries(OLD).map(([id, d]): [string, Design] => [`${id} (build 100)`, d])];
    for (const [id, home] of homes) {
      const d = finishHome(home, { electrical: true, hvac: true, space: false }).design;
      const r = recover(d, { looks: 40, kinds: ['door'] });
      const joins = (x: Design, door: string) => { const o = designFacts(x).openings.find((q) => q.o.id === door)!; return [o.a?.key, o.b?.key].sort(); };
      let was = d;
      for (const s of r.steps) {
        expect(s.after, id).toBeGreaterThan(s.before);
        const changed = Object.values(was.entities).filter((e) => e.kind === 'opening' && JSON.stringify(e) !== JSON.stringify(s.next.entities[e.id]));
        expect(changed.length, id).toBe(1);
        const [a, b] = [changed[0]!, s.next.entities[changed[0]!.id]!];
        expect({ ...b, offsetMm: 0 }, id).toEqual({ ...a, offsetMm: 0 });
        expect(joins(s.next, a.id), id).toEqual(joins(was, a.id));
        expect(Object.values(s.next.entities).filter((e) => e.kind === 'wall'), id).toEqual(Object.values(was.entities).filter((e) => e.kind === 'wall'));
        was = s.next;
        moved++;
      }
    }
    expect(moved).toBeGreaterThan(0);
  }, 600_000);
});
