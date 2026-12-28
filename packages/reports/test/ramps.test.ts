/** Ramps up to a door (directive R2 2026-12-27, section 26): measured by the elevations entered, never assumed. */
import { describe, expect, it } from 'vitest';
import { sampleDesign, stairUp, validateDesign, type Design, type OutdoorEntity } from '@contain3r/model/v4';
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
      expect(r!.runMm).toBeCloseTo(18 * 12 * 25.4, 1);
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
  it('a floor too high for one run is for a designer: nothing is offered', () => {
    expect(offer(home(2.6), 'accessible.entry').proposals).toEqual([]);
    const d = withRamp(1.5);
    const high = { ...d, conditions: home(2.6).conditions! };
    expect(rules(high)).toContain('accessible.ramp-rise');
    expect(rules(high)).not.toContain('accessible.ramp-length');
  });
  it('turns with the plan: its top stays at the door', () => {
    const d = withRamp(1.5);
    const s = new EditorStore(d);
    for (let i = 0; i < 4; i++) {
      s.execute(rotateEntities(Object.keys(d.entities)));
      expect(ramps(s.doc, designFacts(s.doc))[0]!.doors.length, String(i)).toBeGreaterThan(0);
    }
  });
});
