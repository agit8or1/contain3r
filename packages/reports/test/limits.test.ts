/** Every limit just under, at and just over what is measured (directive sections 19.6 and 34.3). */
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, SampleBuilder, sampleDesign, type AccessLimits, type Design } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { conflicts, findings, fixtureLimits } from '../src/index.js';

const NOW = new Date(0);
const put = (b: SampleBuilder, type: string) => {
  const e = { id: type, kind: 'furniture', levelId: b.d.levels[0]!.id, type, cx: 0, cy: 0, rot: 0 };
  (b.d.entities as Record<string, unknown>)[type] = e;
  return type;
};

describe('limits of getting about: the limit moves past what was measured', () => {
  const homes = ['garden-studio', 'two-bedroom', 'three-bedroom', 'kitchen-theater-six', 'courtyard-six'].map((id) => sampleDesign(id, NOW)!);
  const strict: AccessLimits = { doorMm: 5000, hallMm: 5000, turnMm: 9000, toiletWideMm: 9000, toiletDeepMm: 9000, aisleMm: 9000, aisleUMm: 9000, bedSideMm: 9000 } as AccessLimits;
  const about = (d: Design, limits: Partial<AccessLimits>) => findings({ ...d, access: { level: 'custom', limits } }).filter((x) => x.rule.startsWith('accessible.') && x.measured);
  for (const [key, rule] of [['doorMm', 'door'], ['hallMm', 'hall'], ['turnMm', 'turn'], ['aisleMm', 'aisle'], ['bedSideMm', 'bed']] as const)
    it(key, () => {
      let seen = 0;
      for (const d of homes) {
        const all = about(d, { [key]: strict[key]! }).filter((x) => x.rule === `accessible.${rule}`);
        for (const x of all.slice(0, 3)) {
          const mm = x.measured!.mm;
          const still = (limit: number) => about(d, { [key]: limit }).some((q) => q.id === x.id);
          if (!(mm > 10)) continue;
          seen++;
          expect(still(mm - 2), `${d.name}: ${x.text} limit under it`).toBe(false);
          expect(still(mm), `${d.name}: ${x.text} limit the same`).toBe(false);
          expect(still(mm + 2), `${d.name}: ${x.text} limit over it`).toBe(true);
        }
      }
      expect(seen, 'nothing of this kind was measured').toBeGreaterThan(0);
    });
});

describe('room at a toilet, to the side', () => {
  const need = fixtureLimits().sideMm;
  const at = (extra: number) => {
    const b = new SampleBuilder('t', ['Ground'], NOW);
    b.box('a', 0, '40hc', 0, 0, 'A');
    const t = put(b, 'toilet');
    const v = put(b, 'vanity');
    const e = b.d.entities as unknown as Record<string, Record<string, unknown>>;
    // side by side: the middle of the toilet to the edge of the vanity
    const half = FURNITURE_DEFS.vanity.widthMm / 2;
    e[v]!.cx = (e[t]!.cx as number) + need + extra + half;
    const x = findings(b.d).find((q) => q.rule === 'fixture.toilet-side');
    return x?.measured?.mm ?? null;
  };
  it('under it is said, with the measurement; at it and over it is not', () => {
    expect(at(-2)).toBeCloseTo(need - 2, 0);
    expect(at(0)).toBeNull();
    expect(at(2)).toBeNull();
  });
});

describe('room in front of an electrical panel', () => {
  const at = (gap: number) => {
    const b = new SampleBuilder('t', ['Ground'], NOW);
    b.box('a', 0, '40hc', 0, 0, 'A');
    const d = b.d;
    const e = d.entities as Record<string, unknown>;
    e.p = { id: 'p', kind: 'device', levelId: d.levels[0]!.id, type: 'panel', cx: 0, cy: -1000, rot: 180, heightMm: 1500 };
    const s = put(b, 'sofa');
    // front of the panel faces the sofa: rot 0 faces plan north
    e[s] = { ...(e[s] as object), cy: -1000 + gap + FURNITURE_DEFS.sofa.depthMm / 2 };
    return conflicts(d).some((c) => c.kind === 'Panel and furniture');
  };
  it('is kept clear to the planned depth', () => {
    // an overlap of less than 100 cm² is not said: 914 mm deep, 762 mm wide
    expect(at(890)).toBe(true);
    expect(at(914)).toBe(false);
    expect(at(930)).toBe(false);
  });
});

describe('a design in metric units', () => {
  const homes = ['two-bedroom', 'courtyard-six', 'guest-house'];
  const FEET = /\d['′]-?\d|\d["″]|\bsq ft\b|\bft²/;
  it.each(homes)('%s: the same findings as in feet and inches, in metric words', (id) => {
    const d = withHvac(withElectrical(sampleDesign(id, NOW)!));
    const m: Design = { ...d, units: 'metric' };
    const [a, b] = [findings(d), findings(m)];
    expect(b.map((x) => [x.id, x.severity])).toEqual(a.map((x) => [x.id, x.severity]));
    // names of catalog items such as “40' High Cube” are names, not measurements
    const names = Object.values(d.entities).flatMap((e) => ('label' in e && typeof e.label === 'string' ? [e.label] : []));
    const plain = (t: string) => [...names, "20' High Cube", "40' High Cube", "45' High Cube", "10' High Cube", "20' Standard", "40' Standard"].reduce((s, n) => s.split(n).join(''), t);
    expect(b.map((x) => plain(x.text)).filter((t) => FEET.test(t))).toEqual([]);
  });
});
