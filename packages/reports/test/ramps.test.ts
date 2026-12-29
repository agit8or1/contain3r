/** Ramps up to a door (directive R2 2026-12-27, section 26): measured by the elevations entered, never assumed. */
import { describe, expect, it } from 'vitest';
import { SampleBuilder, sampleDesign, stairUp, validateDesign, type Design, type OutdoorEntity } from '@contain3r/model/v4';
import { containsPt, entityRect, envelope, rampRuns } from '@contain3r/geometry';
import { EditorStore, rotateEntities } from '@contain3r/editor-core';
import { correctAll, corrections, findings } from '../src/index.js';
import { RAMP, floorAboveGround, rampPlaces, ramps } from '../src/checks/ramps.js';
import { designFacts } from '../src/checks/facts.js';

const NOW = new Date(0);
const home = (floorFt?: number, id = 'garden-studio'): Design => ({
  ...sampleDesign(id, NOW)!,
  access: { level: 'wheelchair' },
  ...(floorFt === undefined ? {} : { conditions: { gradeFt: { value: 100, source: 'own' }, floorFt: { value: 100 + floorFt, source: 'own' } } }),
});
const entry = (d: Design) => findings(d).filter((x) => /^accessible\.(entry|ramp)/.test(x.rule));
const rules = (d: Design) => entry(d).map((x) => x.rule).sort();
const offer = (d: Design, rule: string) => corrections(d, findings(d).find((x) => x.rule === rule)!);
const withRamp = (floorFt: number) => offer(home(floorFt), 'accessible.entry').proposals[0]!.next;
const ramp = (d: Design) => Object.values(d.entities).find((e): e is OutdoorEntity => e.kind === 'outdoor' && e.type === 'ramp')!;

describe('a way in without steps', () => {
  it('is unknown without the elevations, and no ramp is guessed', () => {
    expect(floorAboveGround(home())).toBeNull();
    expect(rules(home())).toEqual(['accessible.entry']);
    expect(entry(home())[0]!.severity).toBe('missing');
    const r = offer(home(), 'accessible.entry');
    expect(r.proposals).toEqual([]);
    expect(rampPlaces(home(), designFacts(home()))).toEqual([]);
  });
  it('a floor within half an inch of the ground needs none', () => {
    expect(rules(home(0.04))).toEqual([]);
    expect(rules(home(0.05))).toEqual(['accessible.entry']);
    expect(rules(home(-1))).toEqual(['accessible.entry']);
  });
  it('offers a ramp of 1 in 12 with a landing, for a yes, and it is measured as good', () => {
    const d = home(1.5);
    const was = JSON.stringify(d);
    const { proposals } = offer(d, 'accessible.entry');
    expect(proposals.length).toBeGreaterThan(0);
    for (const p of proposals) {
      expect(p.asks).toBe(true);
      expect(rules(p.next)).toEqual(['accessible.ramp']);
      const [r] = ramps(p.next, designFacts(p.next));
      expect(r!.goodMm).toBeCloseTo(18 * 12 * 25.4, 1);
      expect(r!.landingMm).toBeGreaterThanOrEqual(RAMP.landingMm - 0.5);
      expect(r!.doors.length).toBeGreaterThan(0);
      expect(r!.before).toEqual([]);
      expect(validateDesign(JSON.parse(JSON.stringify(p.next))).ok).toBe(true);
    }
    expect(JSON.stringify(d)).toBe(was);
    const all = correctAll(d);
    expect(Object.values(all.next.entities).some((e) => e.kind === 'outdoor' && e.type === 'ramp')).toBe(false);
    expect(all.offers.some((q) => q.finding.rule === 'accessible.entry')).toBe(true);
  }, 120_000);
  it('a ramp too short, too narrow, without a landing or beside every door is said; one short by a hair does not pass', () => {
    const d = withRamp(1.5);
    const r = ramp(d);
    const set = (x: Partial<OutdoorEntity>, y: Design = d): Design => ({ ...y, entities: { ...y.entities, [r.id]: { ...r, ...x } } });
    const up = stairUp(r.rot);
    const short = set({ depthMm: r.depthMm - 1, cx: r.cx + up.x / 2, cy: r.cy + up.y / 2 });
    expect(rules(short)).toEqual(['accessible.ramp', 'accessible.ramp-length']);
    const longer = offer(short, 'accessible.ramp-length').proposals[0]!;
    expect(longer.asks).toBe(true);
    expect(ramp(longer.next).depthMm).toBeCloseTo(r.depthMm, 1);
    expect(ramp(longer.next).cx).toBeCloseTo(r.cx, 1);
    expect(ramp(longer.next).cy).toBeCloseTo(r.cy, 1);
    expect(rules(set({ widthMm: 900 }))).toContain('accessible.ramp-width');
    expect(rules(set({ cx: r.cx + 60000 }))).toEqual(['accessible.ramp-place']);
    // turned round, it falls towards the door
    expect(rules(set({ rot: ((r.rot + 180) % 360) as OutdoorEntity['rot'] }))).toEqual(['accessible.ramp-place']);
    const noLanding = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'outdoor' && /^(deck|porch)$/.test(e.type)))) };
    expect(rules(noLanding)).not.toEqual(['accessible.ramp']);
    const foot = { x: r.cx - up.x * (r.depthMm / 2 + 700), y: r.cy - up.y * (r.depthMm / 2 + 700) };
    const shrub: OutdoorEntity = { ...r, id: 'shrub1', type: 'shrub', cx: foot.x, cy: foot.y, widthMm: 900, depthMm: 900 };
    expect(rules({ ...d, entities: { ...d.entities, shrub1: shrub } })).toContain('accessible.ramp-foot');
  }, 120_000);
  it('a floor too high for one run: two are offered, with a landing between them, and one alone is said to be too little', () => {
    const d = home(3.5);
    const { proposals } = offer(d, 'accessible.entry');
    expect(proposals.length).toBeGreaterThan(0);
    for (const p of proposals) {
      expect(p.asks).toBe(true);
      expect(rules(p.next)).toEqual(['accessible.ramp']);
      const [r] = ramps(p.next, designFacts(p.next));
      expect(r!.runs.length).toBe(2);
      expect(r!.goodMm).toBeCloseTo(42 * 12 * 25.4, 1);
      expect(r!.tight).toEqual([]);
      expect(validateDesign(JSON.parse(JSON.stringify(p.next))).ok).toBe(true);
    }
    const one = withRamp(1.5);
    const high = { ...one, conditions: d.conditions! };
    expect(rules(high)).toContain('accessible.ramp-rise');
    expect(rules(high)).not.toContain('accessible.ramp-length');
    expect(offer(home(5.1), 'accessible.entry').proposals).toEqual([]);
  }, 120_000);
  it('two runs: the landing between them stands lower, and counts for no door; too small a one is said', () => {
    const d = withRamp(3.5);
    const [r] = ramps(d, designFacts(d));
    const [top, low] = r!.runs;
    const { landings } = rampRuns(d);
    expect([...landings.keys()]).toEqual([low!.top!.id]);
    expect(top!.to).toBe(1);
    expect(top!.from).toBeCloseTo(landings.get(low!.top!.id)!, 6);
    expect(low!.to).toBeCloseTo(top!.from, 6);
    expect(low!.from).toBe(0);
    // a run longer than 30 ft rises no more than 30 in all the same
    const e = low!.e;
    const long = { ...d, entities: { ...d.entities, [e.id]: { ...e, depthMm: 20000, cx: e.cx - (low!.up.x * (20000 - e.depthMm)) / 2, cy: e.cy - (low!.up.y * (20000 - e.depthMm)) / 2 } } };
    expect(ramps(long, designFacts(long))[0]!.goodMm).toBeCloseTo(top!.e.depthMm + 9144, 1);
    // pull the lower run off its landing: the upper one ends in the air of a deck, the lower one nowhere
    const off = { ...d, entities: { ...d.entities, [e.id]: { ...e, cx: e.cx + 40000 } } };
    expect(rules(off)).toContain('accessible.ramp-place');
    expect(rules(off)).toContain('accessible.ramp-rise');
  }, 120_000);
  it('where no straight ramp fits, one with a turn is offered', () => {
    const d = home(1.5);
    const door = designFacts(d).openings.find((o) => o.outside && o.passage)!;
    // hedges leave a yard of 5 m before the door: 18 ft of ramp, a landing and level ground do not fit in one line
    const hedge = (id: string, x0: number, y0: number, x1: number, y1: number): OutdoorEntity => ({ id, levelId: 'ground', kind: 'outdoor', type: 'hedge', cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rot: 0, widthMm: x1 - x0, depthMm: y1 - y0 });
    const [x, y] = [door.at.x, 1219];
    const shut: Design = { ...d, entities: { ...d.entities, h1: hedge('h1', x - 6000, y + 6300, x + 6000, y + 6900), h2: hedge('h2', x - 6600, y + 200, x - 6000, y + 6900), h3: hedge('h3', x + 6000, y + 200, x + 6600, y + 6900) } };
    const { proposals } = offer(shut, 'accessible.entry');
    expect(proposals.length).toBeGreaterThan(0);
    for (const p of proposals) {
      expect(p.label).toMatch(/two runs/);
      expect(rules(p.next)).toEqual(['accessible.ramp']);
    }
  }, 120_000);
  it('turns with the plan: its top stays at the door', () => {
    const d = withRamp(1.5);
    const s = new EditorStore(d);
    for (let i = 0; i < 4; i++) {
      s.execute(rotateEntities(Object.keys(d.entities)));
      expect(ramps(s.doc, designFacts(s.doc))[0]!.doors.length, String(i)).toBeGreaterThan(0);
    }
  });
});

describe('ways to the places outdoors', () => {
  const HIGH = { gradeFt: { value: 100, source: 'own' }, floorFt: { value: 101.5, source: 'own' } } as const;
  const said = (d: Design) => findings(d).filter((x) => x.rule === 'accessible.outdoor');
  const add = (d: Design, id: string, type: OutdoorEntity['type'], x: number, y: number, w: number, h: number, rot: OutdoorEntity['rot'] = 0): Design => ({ ...d, entities: { ...d.entities, [id]: { id, levelId: d.levels[0]!.id, kind: 'outdoor', type, cx: x, cy: y, rot, widthMm: w, depthMm: h } as OutdoorEntity } });
  /** one container with a door in the middle of its south side */
  const box = (high = true): Design => {
    const b = new SampleBuilder('Outdoors', ['Ground'], NOW);
    b.box('a', 0, '20hc', 0, 0, 'A');
    b.opening('a', 'S', 0, 'door', 914);
    return { ...b.d, access: { level: 'wheelchair' }, ...(high ? { conditions: { ...HIGH } } : {}) };
  };
  const r = entityRect(box(), box().entities.a!)!;
  const mid = (r.minX + r.maxX) / 2;
  it('a deck needs a door onto it, its own or over the deck beside it', () => {
    const before = add(box(), 'deck', 'deck', mid, r.maxY + 1000, 3000, 2000);
    expect(said(before)).toEqual([]);
    const behind = add(box(), 'deck', 'deck', mid, r.minY - 1000, 3000, 2000);
    expect(said(behind).map((x) => x.text)).toEqual([expect.stringMatching(/^No door opens onto the /)]);
    expect(said(behind)[0]!.ids).toEqual(['deck']);
    expect(said(add(before, 'more', 'deck', mid + 2500, r.maxY + 1000, 2000, 2000))).toEqual([]);
    // only when getting about is asked for
    const { access: _, ...plain } = behind;
    expect(_).toBeDefined();
    expect(said(plain as Design)).toEqual([]);
  });
  it('a patio lies on the ground: said once the floor is known to be higher, until a ramp leads down', () => {
    const patio = (d: Design) => add(d, 'patio', 'patio', mid + 9000, r.maxY + 9000, 3000, 3000);
    expect(said(patio(box(false)))).toEqual([]);
    expect(said(patio(box())).map((x) => x.text)).toEqual([expect.stringMatching(/lies 1'-6" below the floor, and no ramp/)]);
    const ramped = add(add(patio(box()), 'land', 'deck', mid, r.maxY + 800, 1600, 1600), 'ramp', 'ramp', mid, r.maxY + 1600 + 2750, 1000, 5500, 180);
    expect(ramps(ramped, designFacts(ramped))[0]!.doors.length).toBeGreaterThan(0);
    expect(said(ramped)).toEqual([]);
  });
  it('a courtyard: a deck level with the floor before its door is a way out into it, a small one is not', () => {
    const d: Design = { ...sampleDesign('courtyard-six-three', NOW)!, access: { level: 'wheelchair' }, conditions: { ...HIGH } };
    const court = envelope(d, d.levels[0]!.id).courtyards[0]!;
    const own = Object.values(d.entities).filter((e) => e.kind === 'outdoor').map((e) => e.id);
    const bare: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([id]) => !own.includes(id))) };
    expect(said(bare).map((x) => x.text)).toEqual([expect.stringMatching(/^The courtyard lies/)]);
    const door = designFacts(bare).openings.find((o) => o.passage && o.outside && o.beyond && court.rects.some((q) => containsPt(q, o.beyond!)))!;
    expect(said(add(bare, 'deck', 'deck', (court.bounds.minX + court.bounds.maxX) / 2, (court.bounds.minY + court.bounds.maxY) / 2, court.bounds.maxX - court.bounds.minX, court.bounds.maxY - court.bounds.minY))).toEqual([]);
    expect(said(add(bare, 'step', 'deck', door.beyond!.x, door.beyond!.y, 900, 900)).some((x) => x.text.startsWith('The courtyard'))).toBe(true);
  });
});
