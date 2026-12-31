/**
 * Each correction by itself (directive 2026-12-27 part 2, section 34.10): a finished home with one thing wrong, the
 * finding that names it, and at least one correction that ends it, brings no new problem and keeps rooms and beds.
 */
import { describe, expect, it } from 'vitest';
import { furnitureFront, sampleDesign, validateDesign, type ContainerEntity, type Design, type DeviceEntity, type Entity, type FurnitureEntity, type JoinEntity, type OpeningEntity, type WallEntity } from '@contain3r/model/v4';
import { containerRect, joinCut, openingHost, openingPlacement, pocketCavity } from '@contain3r/geometry';
import { computeTakeoffV2 } from '@contain3r/engine';
import { correctAll, corrections, finishHome, newProblems } from '../src/index.js';
import { CORRECTABLE, findings } from '../src/checks/findings.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';

type Es = Record<string, Entity>;
type Hosted = OpeningEntity & { hostId: string };
const all = (es: Es) => Object.values(es);
const item = (es: Es, t: RegExp) => all(es).find((e): e is FurnitureEntity => e.kind === 'furniture' && t.test(e.type))!;
const device = (es: Es, t: RegExp) => all(es).find((e): e is DeviceEntity => e.kind === 'device' && t.test(e.type))!;
const hosted = (es: Es, t: RegExp, on: 'wall' | 'container') => all(es).filter((e): e is Hosted => e.kind === 'opening' && !!e.hostId && es[e.hostId]?.kind === on && t.test(e.type));
const join = (es: Es) => all(es).find((e): e is JoinEntity => e.kind === 'join')!;
const drop = (es: Es, f: (e: Entity) => boolean) => all(es).filter(f).forEach((e) => delete es[e.id]);

const far = (d: Design, o: Hosted, t: FurnitureEntity) => { const p = openingPlacement(o, openingHost(d, o))!; return Math.hypot(p.center.x - t.cx, p.center.y - t.cy); };

/** what is done to the home; the second is the home, when it is not the usual one */
const FAULTS: Record<string, [(es: Es, d: Design) => void, string?]> = {
  'layout.overlap': [(es) => { const j = join(es); const [a, b] = [es[j.a] as ContainerEntity, es[j.b] as ContainerEntity]; b.cy += b.cy > a.cy ? -60 : 60; }],
  'layout.opening-in-removal': [(es) => { const j = join(es); const w = hosted(es, /window/i, 'container')[0]!; delete j.removal; es.in = { ...w, id: 'in', hostId: j.a, side: (es[j.b] as ContainerEntity).cy > (es[j.a] as ContainerEntity).cy ? 'S' : 'N', offsetMm: 6000 }; }],
  'openings.wall-end': [(es) => { hosted(es, /window/i, 'container')[0]!.offsetMm = 100; }],
  'openings.overlap': [(es) => { const w = hosted(es, /window/i, 'container')[0]!; es.two = { ...w, id: 'two', offsetMm: w.offsetMm + 100 }; }],
  // a door in one container and a cut-out behind it in the other
  'openings.twice': [(es) => { const j = join(es); const [a, b] = [es[j.a] as ContainerEntity, es[j.b] as ContainerEntity]; const south = b.cy > a.cy; j.removal = { offsetMm: 300, widthMm: 3000, sillMm: 0, headMm: 2100 }; const base = { kind: 'opening', levelId: a.levelId, offsetMm: 6000, widthMm: 762, heightMm: 2032, sillMm: 0 }; es.one = { ...base, id: 'one', type: 'door', hostId: a.id, side: south ? 'S' : 'N' } as OpeningEntity; es.two = { ...base, id: 'two', type: 'cutout', hostId: b.id, side: south ? 'N' : 'S' } as OpeningEntity; }],
  'openings.too-high': [(es) => { hosted(es, /window/i, 'container')[0]!.sillMm = 2300; }],
  'items.through': [(es) => { const w = all(es).find((e): e is WallEntity => e.kind === 'wall' && Math.abs(e.x1 - e.x2) < 1)!; item(es, /^sofa/).cx = w.x1; }],
  'items.before-opening': [(es) => { const o = hosted(es, /door/i, 'container')[0]!; const c = es[o.hostId] as ContainerEntity; const r = containerRect(c); const s = item(es, /^sofa/); [s.cx, s.cy] = [r.minX + o.offsetMm, o.side === 'N' ? r.minY + 600 : r.maxY - 600]; }],
  fixture: [(es) => { const t = item(es, /^toilet$/); const f = furnitureFront(t.type, t.rot); if (f.x) t.cy += 250; else t.cx += 250; }],
  'trades.panel-and-furniture': [(es) => { const p = device(es, /^panel$/); const s = item(es, /^bookshelf|^dresser|^sofa/); const n = { 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0] }[p.rot]!; [s.cx, s.cy] = [p.cx + n[0]! * 700, p.cy + n[1]! * 700]; }],
  'trades.ceiling-fixture-and-beam-line': [(es) => { const j = join(es); const cut = joinCut(es[j.a] as ContainerEntity, es[j.b] as ContainerEntity, j)!; const l = device(es, /^(recessed|light)$/); [l.cx, l.cy] = cut.axis === 'y' ? [(cut.from + cut.to) / 2, cut.at] : [cut.at, (cut.from + cut.to) / 2]; }],
  'trades.pocket-door-and-plumbing': [(es, d) => { const t = item(es, /^toilet$/); const o = hosted(es, /^door$/, 'wall').sort((a, b) => far(d, a, t) - far(d, b, t))[0]!; const p: Hosted = { ...o, type: 'pocketDoor' }; delete p.door; es[o.id] = p; const q = pocketCavity(d, p)!; const s = Math.sign(t.cx - q.mid.x); [t.cx, t.cy, t.rot] = [q.mid.x + s * 460, q.mid.y, s > 0 ? 90 : 270]; }],
  'electrical.in-opening': [(es) => { const s = device(es, /^outlet$/); const o = hosted(es, /door/i, 'container')[0]!; const r = containerRect(es[o.hostId] as ContainerEntity); [s.cx, s.cy, s.rot] = [r.minX + o.offsetMm, o.side === 'N' ? r.minY + 60 : r.maxY - 60, o.side === 'N' ? 180 : 0]; }],
  'electrical.adrift': [(es) => { const s = device(es, /^outlet$/); s.cy += s.cy > 0 ? -700 : 700; }],
  'electrical.no-outlet': [(es) => drop(es, (e) => e.kind === 'device' && /^outlet/.test(e.type))],
  'electrical.no-light': [(es) => drop(es, (e) => e.kind === 'device' && /light|recessed|pendant|ceilingFan/i.test(e.type))],
  'electrical.no-smoke-alarm': [(es) => drop(es, (e) => e.kind === 'device' && e.type === 'smokeAlarm')],
  'electrical.none': [(es) => drop(es, (e) => e.kind === 'device')],
  'hvac.airless': [(es) => drop(es, (e) => e.kind === 'device' && e.type === 'exhaustFan')],
  'hvac.no-hood': [(es) => drop(es, (e) => e.kind === 'device' && e.type === 'rangeHood')],
  'hvac.unserved': [(es) => delete es[device(es, /^miniSplit$/).id]],
  'plumbing.no-heater': [(es) => drop(es, (e) => (e.kind === 'device' && e.type === 'tanklessHeater') || (e.kind === 'furniture' && e.type === 'waterHeater'))],
  'rooms.toilet-without-a-basin': [(es) => drop(es, (e) => e.kind === 'furniture' && /^vanity/.test(e.type))],
  'accessible.door': [(es, d) => { d.access = { level: 'wheelchair' }; for (const o of hosted(es, /^door$/, 'wall')) o.widthMm = 711; }],
  'accessible.reach-high': [(es, d) => { d.access = { level: 'wheelchair' }; device(es, /^(switch|dimmer)/).heightMm = 1700; }],
  'accessible.reach-low': [(es, d) => { d.access = { level: 'wheelchair' }; device(es, /^outlet$/).heightMm = 150; }],
};
const homes = new Map<string, Design>();
const home = (id: string) => {
  if (!homes.has(id)) homes.set(id, finishHome(sampleDesign(id, new Date(0))!).design);
  return structuredClone(homes.get(id)!);
};
const is = (rule: string, x: string) => x === rule || x.startsWith(`${rule}.`);

describe('each correction by itself', () => {
  it.each(Object.entries(FAULTS))('%s', (rule, [spoil, id = 'two-bedroom']) => {
    const d = home(id);
    spoil(d.entities, d);
    const takeoff = computeTakeoffV2(d);
    const list = findings(d, { takeoff });
    const mine = list.filter((x) => is(rule, x.rule));
    expect(mine.length, list.map((x) => x.rule).join(' ')).toBeGreaterThan(0);
    const tried = mine.map((x) => ({ x, r: corrections(d, x, { takeoff, walls: true }, list) }));
    const one = tried.find((t) => t.r.proposals.length);
    expect(one, tried.map((t) => `${t.x.text} -> ${t.r.reason}`).join('\n')).toBeDefined();
    for (const p of one!.r.proposals) {
      const after = findings(p.next, { takeoff: computeTakeoffV2(p.next) });
      expect(after.some((x) => x.id === one!.x.id), p.label).toBe(false);
      expect(newProblems(list, after).map((x) => x.text), p.label).toEqual([]);
      const [was, now] = [homeCounts(designFacts(d)), homeCounts(designFacts(p.next))];
      for (const k of ['bedrooms', 'bathrooms', 'beds', 'containers', 'floors'] as const) expect(now[k], `${p.label}: ${k}`).toBeGreaterThanOrEqual(was[k]);
      expect(validateDesign(JSON.parse(JSON.stringify(p.next))).ok).toBe(true);
    }
  }, 60_000);
  /* faults that do not undo each other, in one home at once */
  it.each([
    ['openings.wall-end', 'fixture', 'electrical.in-opening', 'trades.ceiling-fixture-and-beam-line', 'plumbing.no-heater'],
    ['openings.too-high', 'items.through', 'hvac.airless', 'electrical.no-smoke-alarm', 'rooms.toilet-without-a-basin'],
    ['openings.overlap', 'items.before-opening', 'electrical.no-light', 'hvac.no-hood', 'accessible.reach-high'],
    ['layout.overlap', 'trades.panel-and-furniture', 'electrical.no-outlet', 'hvac.unserved'],
  ])('together: %s, %s, %s, %s, %s', (...rules) => {
    const d = home('two-bedroom');
    const put = rules.filter((r): r is string => !!r);
    for (const r of put) FAULTS[r]![0](d.entities, d);
    const list = findings(d, { takeoff: computeTakeoffV2(d) });
    for (const r of put) expect(list.some((x) => is(r, x.rule)), `${r} is there`).toBe(true);
    const done = correctAll(d, { allowAsks: true, takeoff: computeTakeoffV2(d) });
    const after = findings(done.next, { takeoff: computeTakeoffV2(done.next) });
    for (const r of put) expect(after.filter((x) => is(r, x.rule) && ['critical', 'warning'].includes(x.severity)).map((x) => `${x.text} ${done.stays.find((q) => q.finding.id === x.id)?.reason}`), r).toEqual([]);
    const [was, now] = [homeCounts(designFacts(d)), homeCounts(designFacts(done.next))];
    for (const k of ['bedrooms', 'bathrooms', 'beds', 'containers', 'floors'] as const) expect(now[k], k).toBeGreaterThanOrEqual(was[k]);
  }, 180_000);
  it('says of each rule with a correction whether it is tested here', () => {
    for (const r of Object.keys(FAULTS)) expect(CORRECTABLE.some((c) => is(c, r)), r).toBe(true);
  });
});
