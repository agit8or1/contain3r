/** Every code rule says what it applies to, how it is measured and in which unit; each has a design that falls short of it (directive 2026-12-27 part 2, sections 14.4, 14.5, 14.8, 12.20). */
import { describe, expect, it } from 'vitest';
import { OUTDOOR_DEFS, sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { CONTAINER_PACK, FLORIDA_PACKS, codeCheck, ruleKey, ruleStamp, type RulePack } from '../src/checks/code.js';
import { RULE_METHOD, limitsOf, unitOf } from '../src/checks/rule-method.js';
import { checkSections } from '../src/checks/sections.js';
import { computeTakeoffV2 } from '@contain3r/engine';
import { finishHome } from '../src/index.js';

const PACKS = [...FLORIDA_PACKS, CONTAINER_PACK];
const reviewed = (p: RulePack) => Object.fromEntries(p.rules.map((r) => [ruleKey(p, r), { by: 'Synthetic Reviewer', at: '2026-12-28', stamp: ruleStamp(r) }]));
const print = (d: Design) => JSON.stringify(checkSections(d, computeTakeoffV2(d), { code: { permitDate: '2027-01-15' } } as never));

describe('what every rule has', () => {
  it.each(PACKS.map((p) => [`${p.code} ${p.edition}`, p] as const))('%s', (_, p) => {
    for (const k of ['jurisdiction', 'code', 'edition', 'transcribedBy', 'transcribedAt', 'status'] as const) expect(String(p[k]).length, k).toBeGreaterThan(1);
    expect(p.effective.from === null || /^\d{4}-\d\d-\d\d$/.test(p.effective.from)).toBe(true);
    expect(new Set(p.rules.map((r) => r.id)).size).toBe(p.rules.length);
    for (const r of p.rules) {
      expect(RULE_METHOD[r.id], r.id).toBeDefined();
      for (const v of Object.values(RULE_METHOD[r.id]!)) expect(v.length, r.id).toBeGreaterThan(4);
      expect(r.sourceUrl).toMatch(/^https:\/\//);
      for (const [k, v] of Object.entries(r.params)) {
        expect(unitOf(k), `${r.id}.${k}`).not.toBeNull();
        expect(v).toBeGreaterThan(0);
      }
    }
  });
  it('no method is left over, and limits read like limits', () => {
    const ids = new Set(PACKS.flatMap((p) => p.rules.map((r) => r.id)));
    expect(Object.keys(RULE_METHOD).filter((id) => !ids.has(id))).toEqual([]);
    expect(limitsOf({ params: { maxIn: 7.75 } })).toBe('at most 7.75 inches');
    expect(limitsOf({ params: { minSqft: 5.7, gradeSqft: 5 } })).toBe('at least 5.7 square feet, at ground level 5 square feet');
  });
  it('each rule that measures something tells a home that is short of an impossible limit from one that is not', () => {
    const made = finishHome(sampleDesign('demonstration-home', new Date(0))!).design;
    // the height of a guard is only known once someone enters it
    const d: Design = { ...made, entities: Object.fromEntries(Object.entries(made.entities).map(([id, e]) => [id, e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'deck' ? { ...e, guardMm: 1000 } : e])) };
    const p = FLORIDA_PACKS[0]!;
    const run = (f: (k: string, v: number) => number) => {
      const q: RulePack = { ...p, rules: p.rules.map((r) => ({ ...r, params: Object.fromEntries(Object.entries(r.params).map(([k, v]) => [k, f(k, v)])) })) };
      return new Map(codeCheck(d, q, reviewed(q)).map((r) => [r.rule.id, r.result]));
    };
    const [hard, easy] = [run((k, v) => (/^max/.test(k) ? v / 1000 : v * 1000)), run((k, v) => (/^max/.test(k) ? v * 1000 : v / 1000))];
    // counts, fuel and products have no limit that a number could change; the risers of a handrail say where the rule applies
    const limits = p.rules.filter((r) => r.automation !== 'manual' && Object.keys(r.params).some((k) => k !== 'min') && !['escape-area', 'bath-air', 'handrail'].includes(r.id) && easy.get(r.id) !== 'none');
    expect(limits.length).toBeGreaterThan(12);
    for (const r of limits) expect([r.id, hard.get(r.id), easy.get(r.id) !== 'below']).toEqual([r.id, 'below', true]);
  });
});

describe('before any rule is applied', () => {
  it('a home of four stories is not under the residential code, and that is said', () => {
    const d = sampleDesign('three-storey', new Date(0))!;
    expect(codeCheck(d, FLORIDA_PACKS[0]!).some((r) => r.result === 'outside')).toBe(false);
    const top = { ...d.levels.at(-1)!, id: 'l4', name: 'Fourth' };
    const box = Object.values(d.entities).find((e) => e.kind === 'container' && e.levelId === d.levels.at(-1)!.id)!;
    const four: Design = { ...d, levels: [...d.levels, top], entities: { ...d.entities, top: { ...box, id: 'top', levelId: 'l4' } } };
    expect(codeCheck(four, FLORIDA_PACKS[0]!).every((r) => r.result === 'outside' || r.result === 'none')).toBe(true);
    expect(print(four)).toMatch(/This home has 4 stories/);
    expect(print(d)).not.toMatch(/stories with containers/);
  });
  it('local changes to the code are printed as entered, with their source, and change no result', () => {
    const d = sampleDesign('two-bedroom', new Date(0))!;
    expect(print(d)).toMatch(/none are written down: ask the building department/);
    const own: Design = { ...d, conditions: { localCode: { value: 'Ceilings of 7 ft 6 in', source: 'official', reference: 'Ordinance 12' } } };
    expect(print(own)).toMatch(/entered for this project \(Ordinance 12\): Ceilings of 7 ft 6 in\. They are not applied/);
    const r = validateDesign(JSON.parse(JSON.stringify(own)));
    expect(r.ok && r.design.conditions?.localCode?.value).toBe('Ceilings of 7 ft 6 in');
    expect(codeCheck(own, FLORIDA_PACKS[0]!)).toEqual(codeCheck(d, FLORIDA_PACKS[0]!));
  });
});
