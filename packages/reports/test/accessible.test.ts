/** Getting about with a walker or wheelchair (directive R2 2026-12-27, section 26). */
import { beforeEach, describe, expect, it } from 'vitest';
import { SampleBuilder, accessLimits, parseAccess, sampleDesign, validateDesign, wizardDesign, type AccessGoal, type Design } from '@contain3r/model/v4';
import { EditorStore, setAccess } from '@contain3r/editor-core';
import { withElectrical, withHvac } from '@contain3r/engine';
import { correctAll, corrections, findings } from '../src/index.js';
import { clearThrough, turningCircle } from '../src/checks/accessible.js';

const NOW = new Date(0);
const about = (d: Design, access?: AccessGoal) => findings({ ...d, ...(access ? { access } : {}) }).filter((x) => x.rule.startsWith('accessible.'));
const box = (minX: number, minY: number, maxX: number, maxY: number) => ({ minX, minY, maxX, maxY });

describe('getting about', () => {
  let home: Design;
  beforeEach(() => { home = sampleDesign('garden-studio', NOW)!; });

  it('is not looked at unless it is asked for', () => {
    expect(about(home)).toEqual([]);
    expect(about(home, { level: 'wheelchair' }).length).toBeGreaterThan(3);
  });
  it('the largest circle: exact in a plain room, around things, and across the seam of two rectangles', () => {
    expect(turningCircle([box(0, 0, 4000, 2000)], []).acrossMm).toBeCloseTo(2000, 0);
    expect(turningCircle([box(0, 0, 2000, 2000)], [box(1500, 0, 2000, 2000)]).acrossMm).toBeCloseTo(1500, 0);
    expect(turningCircle([box(0, 0, 1000, 2000), box(1000, 0, 2000, 2000)], []).acrossMm).toBeCloseTo(2000, 0);
    // from the far corner to the corner of a cabinet, found by stepping: r = 1500·(2 − √2)
    expect(turningCircle([box(0, 0, 2000, 2000)], [box(1500, 1500, 2000, 2000)]).acrossMm).toBeCloseTo(2 * 1500 * (2 - Math.SQRT2), -1);
    expect(turningCircle([], []).acrossMm).toBe(0);
  });
  it('doors: what is left to pass, never rounded up to the limit', () => {
    expect(clearThrough('door', 914)).toBeCloseTo(863.2, 1);
    expect(clearThrough('cutout', 914)).toBe(914);
    expect(clearThrough('slidingDoor', 1829)).toBeCloseTo(863.7, 1);
    const b = new SampleBuilder('Doors', ['Ground'], NOW);
    b.box('a', 0, '20hc', 0, 0, 'A');
    const o = b.opening('a', 'S', 0, 'door', 863);
    expect(about(b.d, { level: 'walker' }).filter((x) => x.rule === 'accessible.door')).toHaveLength(1);
    (b.d.entities[o] as { widthMm: number }).widthMm = 864;
    expect(about(b.d, { level: 'walker' }).filter((x) => x.rule === 'accessible.door')).toHaveLength(0);
  });
  it('says what was measured, where the limit is from, and never that the home complies', () => {
    for (const x of about(home, { level: 'wheelchair' })) {
      expect(x.text).not.toMatch(/compl(ies|iant)|approved/i);
      expect(x.source.verified).toBe(false);
    }
    const turn = about(home, { level: 'wheelchair' }).find((x) => x.rule === 'accessible.turn')!;
    expect(turn.source.title).toBe('2010 ADA Standards, 304.3.1');
    expect(turn.measured!.mm).toBeLessThan(1524);
  });
  it('with a walker no turning circle is asked for; own limits replace those of the standard', () => {
    expect(about(home, { level: 'walker' }).some((x) => x.rule === 'accessible.turn')).toBe(false);
    const own = about(home, { level: 'custom', limits: { turnMm: 800, doorMm: 700 } });
    expect(own.some((x) => x.rule === 'accessible.turn' || x.rule === 'accessible.door')).toBe(false);
    const strict = about(home, { level: 'custom', limits: { doorMm: 900 } }).find((x) => x.rule === 'accessible.door')!;
    expect(strict.source.title).toBe('Your own limit');
  });
  it('a wider door is offered, as the owner’s choice; the design is left alone', () => {
    const b = new SampleBuilder('Doors', ['Ground'], NOW);
    b.box('a', 0, '20hc', 0, 0, 'A');
    const o = b.opening('a', 'S', 0, 'door', 762);
    const d: Design = { ...b.d, access: { level: 'wheelchair' } };
    const was = JSON.stringify(d);
    const r = corrections(d, findings(d).find((x) => x.rule === 'accessible.door')!);
    expect(r.proposals[0]!.asks).toBe(true);
    expect((r.proposals[0]!.next.entities[o] as { widthMm: number }).widthMm).toBe(864);
    expect(JSON.stringify(d)).toBe(was);
  });
  it('Auto-Correct offers the wider door for a yes, and brings what is out of reach down to it, once', () => {
    const home = withHvac(withElectrical(sampleDesign('one-bedroom', NOW)!));
    const d: Design = { ...home, access: { level: 'custom', limits: { doorMm: 34 * 25.4, turnMm: 0, toiletWideMm: 0, bedSideMm: 0 } } };
    const high = (x: Design) => about(x).filter((q) => q.rule === 'accessible.reach-high').flatMap((q) => q.ids);
    expect(high(d).length).toBeGreaterThan(0);
    const r = correctAll(d);
    expect(high(r.next)).toEqual([]);
    expect(r.offers.some((q) => q.finding.rule === 'accessible.door')).toBe(true);
    expect(correctAll(r.next).steps).toEqual([]);
    // a layout made for this home is within reach from the start
    expect(high(withHvac(withElectrical(d)))).toEqual([]);
  }, 60_000);
  it('is kept in the file, read back, undone, and written by the wizard', () => {
    const store = new EditorStore(home);
    expect(store.execute(setAccess({ level: 'custom', limits: { doorMm: 900 } })).ok).toBe(true);
    const v = validateDesign(JSON.parse(JSON.stringify(store.doc)));
    expect(v.ok && v.design.access).toEqual({ level: 'custom', limits: { doorMm: 900 } });
    store.undo();
    expect(store.doc.access).toBeUndefined();
    expect(store.execute(setAccess({ level: 'custom', limits: { doorMm: -1 } })).ok).toBe(false);
    expect(parseAccess({ level: 'flying' }).access).toBeNull();
    expect(parseAccess({ level: 'custom', limits: { doorMm: 'wide', other: 3 } })).toEqual({ access: { level: 'custom' }, bad: ['access.limits.doorMm', 'access.limits.other'] });
    expect(wizardDesign({ access: 'aging' }, NOW).access).toEqual({ level: 'aging' });
    expect(wizardDesign({}, NOW).access).toBeUndefined();
    expect(accessLimits({ level: 'walker' }).turnMm).toBe(0);
  });
});
