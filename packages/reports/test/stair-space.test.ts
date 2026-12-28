/** Headroom and landings at stairs, and carbon monoxide alarms by what burns fuel (directive 2026-12-27, phases 27.3 and 14.16). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design, type OutdoorEntity } from '@contain3r/model/v4';
import { FLORIDA_PACKS, codeCheck, ruleKey, ruleStamp, type RuleReviews } from '../src/checks/code.js';
import { designFacts } from '../src/checks/facts.js';
import { livabilityRemarks } from '../src/checks/livability.js';
import { stairSpace } from '../src/checks/stair-space.js';

const PACK = FLORIDA_PACKS[0]!;
const all: RuleReviews = Object.fromEntries(PACK.rules.map((r) => [ruleKey(PACK, r), { by: 'Synthetic Reviewer', at: '2026-12-28', stamp: ruleStamp(r) }]));
const row = (d: Design, id: string) => codeCheck(d, PACK, all).find((r) => r.rule.id === id)!;
const stairs = (d: Design) => Object.values(d.entities).find((e): e is OutdoorEntity => e.kind === 'outdoor' && /^stairs/.test(e.type))!;
const withOne = (d: Design, e: Design['entities'][string]): Design => ({ ...d, entities: { ...d.entities, [e.id]: e } });

describe('stairs', () => {
  it('a deck over an outside stair leaves too little headroom under its beams; without it nothing is above', () => {
    const d = sampleDesign('stacked-duplex')!;
    const s = stairs(d);
    expect(stairSpace(designFacts(d), s)!.headMm).toBeNull();
    expect(row(d, 'stair-head').result).toBe('meets');
    const over = withOne(d, { id: 'over', kind: 'outdoor', type: 'deck', levelId: d.levels[1]!.id, cx: s.cx, cy: s.cy, rot: 0, widthMm: 8000, depthMm: 8000 } as OutdoorEntity);
    const q = stairSpace(designFacts(over), s)!;
    expect(q.headMm).toBeLessThan(2032);
    expect(q.under).toBe('a deck');
    expect(row(over, 'stair-head').result).toBe('below');
  });
  it('measures the free floor at the foot, and names what stands on it', () => {
    const d = sampleDesign('townhouse')!;
    const s = stairs(d);
    const q = stairSpace(designFacts(d), s)!;
    expect(Math.min(q.footMm, q.topMm)).toBeGreaterThanOrEqual(914);
    expect(row(d, 'stair-landing').result).toBe('meets');
    // a chair 300 mm before the first step
    const along = s.rot === 0 || s.rot === 180;
    const sign = s.rot === 0 || s.rot === 90 ? -1 : 1;
    const off = sign * (s.depthMm / 2 + 300 + 300);
    const near = withOne(d, { id: 'near', kind: 'furniture', type: 'officeChair', levelId: s.levelId, cx: s.cx + (along ? 0 : off), cy: s.cy + (along ? off : 0), rot: 0 });
    const f = designFacts(near);
    const n = stairSpace(f, s)!;
    expect(n.footBy).toBe('near');
    expect(n.footMm).toBeGreaterThan(200);
    expect(n.footMm).toBeLessThan(400);
    expect(row(near, 'stair-landing').result).toBe('below');
    const said = livabilityRemarks(near, f).find((x) => x.rule === 'livable.stair-landing')!;
    expect(said.text).toMatch(/at the foot of those from .*, up to the office chair/);
    expect(said.ids).toContain('near');
    expect(livabilityRemarks(d, designFacts(d)).some((x) => x.rule === 'livable.stair-landing')).toBe(false);
  });
});
describe('carbon monoxide alarms', () => {
  const home = (energy: Design['energy']): Design => ({ ...sampleDesign('two-bedroom')!, energy });
  it('gas without an alarm near a bedroom does not meet the rule; what is not chosen stays unknown', () => {
    const gas = row(home({ range: 'gas', water: 'electric', dryer: 'electric' }), 'co');
    expect(gas.result).toBe('below');
    expect(gas.measured[0]!.text).toMatch(/gas is chosen for: range/);
    expect(row(home(undefined), 'co').result).toBe('unknown');
    const none = row(home({ range: 'electric', water: 'electric', dryer: 'electric' }), 'co');
    expect(none.result).toBe('unknown');
    expect(none.measured[0]!.text).toMatch(/no appliance in the design burns fuel/);
  });
});
