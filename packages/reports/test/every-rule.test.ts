/** Every rule fires on a home that has just that wrong, and is silent on the same home before (directive section 28). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, starterWeatherproofing, type ContainerEntity, type Design, type Entity, type OpeningEntity } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { finishHome } from '../src/index.js';
import { findings } from '../src/checks/findings.js';

type Es = Record<string, Entity>;
const list = (es: Es) => Object.values(es);
const door = (es: Es) => list(es).find((e): e is OpeningEntity & { hostId: string } => e.kind === 'opening' && !!e.hostId && es[e.hostId]?.kind === 'container' && /door/i.test(e.type) && !/garage|roll/i.test(e.type))!;
const windows = (es: Es) => list(es).filter((e): e is OpeningEntity & { hostId: string } => e.kind === 'opening' && !!e.hostId && /window/i.test(e.type));
const drop = (es: Es, f: (e: Entity) => boolean) => list(es).filter(f).forEach((e) => delete es[e.id]);
const join = (es: Es) => list(es).find((e) => e.kind === 'join')!;

/** another container 100 mm from a wall with a window */
const blockedIn = (es: Es) => { const w = windows(es)[0]!; const c = es[w.hostId] as ContainerEntity; const p = w.side === 'N' ? { cx: c.cx, cy: c.cy - 2438 - 100 } : w.side === 'S' ? { cx: c.cx, cy: c.cy + 2438 + 100 } : { cx: c.cx + (w.side === 'E' ? 1 : -1) * 12292, cy: c.cy }; es['near'] = { ...c, id: 'near', ...p }; };

/** what is done to the home, by the rule that has to notice; the second is the home, when it is not the usual one */
const BROKEN: Record<string, [(es: Es, d: Design) => void, string?]> = {
  'layout.join-broken': [(es) => { const j = join(es); if (j.kind === 'join') (es[j.b] as ContainerEntity).cy += 9000; }],
  'layout.removal-overlap': [(es) => { const j = join(es); if (j.kind !== 'join') return; j.removal = { offsetMm: 1000, widthMm: 3000, sillMm: 0, headMm: 2100 }; es['again'] = { ...j, id: 'again', removal: { offsetMm: 2000, widthMm: 3000, sillMm: 0, headMm: 2100 } }; }],
  'layout.opening-in-removal': [(es) => { const j = join(es); const w = windows(es)[0]!; if (j.kind !== 'join') return; delete j.removal; const [a, b] = [es[j.a] as ContainerEntity, es[j.b] as ContainerEntity]; es['in'] = { ...w, id: 'in', hostId: j.a, side: b.cy > a.cy ? 'S' : 'N', offsetMm: 6000 } as Entity; }],
  'layout.cutout-outdoors': [(es) => { const o = door(es); es[o.id] = { ...o, type: 'cutout' } as Entity; delete (es[o.id] as { door?: unknown }).door; }],
  'walls.outside': [(es) => { const w = list(es).find((e) => e.kind === 'wall')!; if (w.kind === 'wall') { w.y1 += 30000; w.y2 += 30000; } }],
  'openings.loose': [(es) => { es['loose'] = { id: 'loose', levelId: door(es).levelId, kind: 'opening', type: 'window', hostId: null, cx: 40000, cy: 40000, rot: 0, widthMm: 900, heightMm: 900, sillMm: 900 } as Entity; }],
  'openings.wall-end': [(es) => { windows(es)[0]!.offsetMm = 100; }],
  'openings.too-high': [(es) => { windows(es)[0]!.sillMm = 2300; }],
  'openings.overlap': [(es) => { const w = windows(es)[0]!; es['two'] = { ...w, id: 'two', offsetMm: w.offsetMm + 100 } as Entity; }],
  'openings.twice': [(es) => { const j = join(es); if (j.kind !== 'join') return; const [a, b] = [es[j.a] as ContainerEntity, es[j.b] as ContainerEntity]; const south = b.cy > a.cy; j.removal = { offsetMm: 300, widthMm: 3000, sillMm: 0, headMm: 2100 }; const base = { kind: 'opening', levelId: a.levelId, offsetMm: 6000, widthMm: 762, heightMm: 2032, sillMm: 0 }; es['one'] = { ...base, id: 'one', type: 'door', hostId: a.id, side: south ? 'S' : 'N' } as OpeningEntity; es['two'] = { ...base, id: 'two', type: 'cutout', hostId: b.id, side: south ? 'N' : 'S' } as OpeningEntity; }],
  'access.no-exit': [(es) => drop(es, (e) => e.kind === 'opening' && /door/i.test(e.type) && !!e.hostId && es[e.hostId]?.kind === 'container')],
  'access.drop': [(es, d) => { const c = list(es).find((e) => e.kind === 'container' && e.levelId === d.levels[1]!.id)!; es['out'] = { ...door(es), id: 'out', levelId: c.levelId, hostId: c.id, side: 'N', offsetMm: 9000 } as Entity; }, 'townhouse'],
  'access.step': [(_, d) => { d.conditions = { floorFt: { value: 13, source: 'own' }, gradeFt: { value: 10, source: 'own' } }; }],
  'rooms.no-window': [(es) => drop(es, (e) => e.kind === 'opening' && /window|glass|slid|french|patio/i.test(e.type))],
  'electrical.no-outlet': [(es) => drop(es, (e) => e.kind === 'device' && /^outlet/.test(e.type))],
  'electrical.no-light': [(es) => drop(es, (e) => e.kind === 'device' && /light|sconce|pendant|fanLight/i.test(e.type))],
  'electrical.no-switch': [(es) => drop(es, (e) => e.kind === 'device' && /switch|dimmer/i.test(e.type))],
  'electrical.adrift': [(es) => { const o = list(es).find((e) => e.kind === 'device' && e.type === 'outlet')!; if (o.kind === 'device') o.cy += 40000; }],
  'electrical.in-opening': [(es) => { const o = list(es).find((e) => e.kind === 'device' && e.type === 'outlet')!; const w = door(es); const c = es[w.hostId] as ContainerEntity; if (o.kind === 'device') { o.levelId = c.levelId; o.cx = c.cx - 6096 + w.offsetMm; o.cy = c.cy + (w.side === 'S' ? 1130 : -1130); } }],
  'plumbing.none': [(es) => drop(es, (e) => (e.kind === 'furniture' && /sink|toilet|vanity|shower|tub|washer|dishwasher|fridge|waterHeater/i.test(e.type)) || (e.kind === 'device' && e.type === 'tanklessHeater'))],
  'plumbing.outdoors': [(es) => { const t = list(es).find((e) => e.kind === 'furniture' && e.type === 'toilet')!; const c = list(es).find((e) => e.kind === 'container')!; if (c.kind !== 'container' || t.kind !== 'furniture') return; es['far'] = { ...c, id: 'far', cx: c.cx, cy: c.cy + 15000 }; es['far-wc'] = { ...t, id: 'far-wc', cx: c.cx, cy: c.cy + 15000 }; }],
  'plumbing.room': [(_, d) => { d.conditions = { floorFt: { value: 10.6, source: 'own' }, gradeFt: { value: 10, source: 'own' } }; }],
  'plumbing.sewer-fall': [(_, d) => { d.conditions = { floorFt: { value: 13, source: 'own' }, gradeFt: { value: 10, source: 'own' }, sewerFt: { value: 9.5, source: 'own' }, sewerAwayFt: { value: 300, source: 'own' } }; }],
  'hvac.airless': [(es) => drop(es, (e) => e.kind === 'device' && e.type === 'exhaustFan')],
  'hvac.no-fan': [(es, d) => { const f = list(es).find((e) => e.kind === 'device' && e.type === 'exhaustFan')!; if (f.kind !== 'device') return; const c = list(es).find((e): e is ContainerEntity => e.kind === 'container' && e.levelId === f.levelId && Math.abs(e.cx - f.cx) < 6096 && Math.abs(e.cy - f.cy) < 1219)!; const north = !list(es).some((e) => e.kind === 'container' && e.id !== c.id && e.cy < c.cy); es['bath-window'] = { id: 'bath-window', levelId: f.levelId, kind: 'opening', type: 'window', hostId: c.id, side: north ? 'N' : 'S', offsetMm: Math.round(north ? f.cx - (c.cx - 6096) : c.cx + 6096 - f.cx), widthMm: 500, heightMm: 500, sillMm: 1500 } as Entity; void d; delete es[f.id]; }],
  'rooms.no-daylight': [(es) => { for (const w of windows(es)) { es[w.id] = { ...w, type: 'door', widthMm: 900, heightMm: 2032, sillMm: 0 } as Entity; } }],
  'layout.opening-blocked': [blockedIn],
  // the light outdoors has a wall right in front of it
  'electrical.off-surface': [blockedIn],
  'layout.product-orphaned': [(_, d) => { d.selections = { s: { id: 's', entityId: 'gone', slot: 'main', selectedAt: '2026-12-28T00:00:00.000Z', product: { id: 'p', manufacturer: 'Maker', name: 'Door 36' } } } as unknown as NonNullable<Design['selections']>; }],
  'weather.outfall': [(_, d) => { d.weatherproofing = starterWeatherproofing(); d.weatherproofing.drainage = { ...d.weatherproofing.drainage, courtyards: true } as NonNullable<typeof d.weatherproofing.drainage>; }, 'courtyard-six'],
};
const homes = new Map<string, Design>();
const home = (id: string) => {
  if (!homes.has(id)) homes.set(id, finishHome(sampleDesign(id)!, { electrical: true, hvac: true, space: false }).design);
  return structuredClone(homes.get(id)!);
};
const rules = (d: Design) => new Set(findings(d, { takeoff: computeTakeoffV2(d) }).map((x) => x.rule));
const has = (r: ReadonlySet<string>, rule: string) => [...r].some((x) => x === rule || x.startsWith(`${rule}.`));

describe('each rule, on a home with that one thing wrong', () => {
  it.each(Object.entries(BROKEN))('%s', (rule, [spoil, id = 'two-bedroom']) => {
    const d = home(id);
    expect(has(rules(d), rule), 'silent before').toBe(false);
    spoil(d.entities, d);
    const r = rules(d);
    expect(has(r, rule), [...r].join(' ')).toBe(true);
  }, 20_000);
  it('what no drawing can answer is said for every home', () => {
    const r = rules(home('two-bedroom'));
    for (const x of ['structure.loads', 'structure.foundation.none', 'plumbing.design', 'plumbing.vents', 'plumbing.fall']) expect(has(r, x), x).toBe(true);
  });
});
