/** Faults the owner found in the plans of a six-container courtyard home (directive 2026-12-27 in 32 sections: 5, 9, 11). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCorrection, sampleDesign, validateDesign, type Design, type DeviceEntity, type Entity } from '@contain3r/model/v4';
import { circuits, withElectrical, withHvac } from '@contain3r/engine';
import { FLORIDA_PACKS, ruleKey, ruleStamp, codeCheck, correctAll, correctionRecord, corrections, findings, planCheck, stateSections, exportState } from '../src/index.js';

const full = (d: Design) => withHvac(withElectrical(d));
const home = full(sampleDesign('courtyard-six')!);
const drop = (d: Design, gone: (e: Entity) => boolean): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !gone(e))) as Record<string, Entity> });
const type = (e: Entity) => ('type' in e ? String(e.type) : '');
const electrical = (d: Design) => planCheck(d).filter((i) => i.area === 'Electrical');

describe('a kitchen sink is not a bathroom basin', () => {
  const row = (d: Design) => FLORIDA_PACKS.flatMap((p) => codeCheck(d, p, Object.fromEntries(p.rules.map((r) => [ruleKey(p, r), { by: 'Test', at: '2026-12-27', stamp: ruleStamp(r) }])))).filter((r) => r.rule.id === 'fixtures');
  it('the home with its basins has them in each bathroom', () => {
    expect(row(home).length).toBeGreaterThan(0);
    for (const r of row(home)) expect(r.measured.some((m) => m.below)).toBe(false);
  });
  it('without them the kitchen sink does not count', () => {
    const d = drop(home, (e) => type(e).startsWith('vanity'));
    expect(Object.values(d.entities).some((e) => type(e) === 'sink')).toBe(true);
    for (const r of row(d)) {
      expect(r.measured.some((m) => m.below)).toBe(true);
      expect(JSON.stringify(r)).toContain('0 bathroom basins');
    }
  });
  it('one bathroom without a basin is named, though another has one', () => {
    const first = Object.values(home.entities).find((e) => type(e).startsWith('vanity'))!;
    for (const r of row(drop(home, (e) => e.id === first.id))) expect(r.measured.some((m) => m.below)).toBe(true);
  });
});

describe('equipment without a circuit', () => {
  it('a tankless water heater keeps the electrical check from passing', () => {
    expect(Object.values(home.entities).some((e) => type(e) === 'tanklessHeater')).toBe(true);
    const items = electrical(home);
    expect(items.some((i) => i.rule === 'electrical.no-circuit' && i.status === 'unknown')).toBe(true);
    expect(items.some((i) => i.status === 'clear')).toBe(false);
  });
  it('nor does a device that is on no circuit; with every device on one it passes', () => {
    const named = drop(home, (e) => type(e) === 'tanklessHeater');
    expect(circuits(named).length).toBeGreaterThan(5);
    expect(electrical(named).some((i) => i.rule === 'electrical.no-circuit')).toBe(false);
    const hp = Object.values(named.entities).find((e): e is DeviceEntity => type(e) === 'heatPump')!;
    const bare = { ...hp };
    delete bare.circuit;
    const d: Design = { ...named, entities: { ...named.entities, [hp.id]: bare } };
    expect(electrical(d).find((i) => i.rule === 'electrical.no-circuit')).toMatchObject({ status: 'look', ids: [hp.id] });
  });
});

describe('the history says what was done and what is still open', () => {
  const cold = drop(home, (e) => type(e) === 'tanklessHeater');
  const x = findings(cold).find((f) => f.rule === 'plumbing.no-heater')!;
  const p = corrections(cold, x).proposals[0]!;
  it('a missing water heater is corrected by adding a water heater, and nothing else', () => {
    expect(p.label).toMatch(/^Add the .*water heater/i);
    const added = Object.values(p.next.entities).filter((e) => !cold.entities[e.id]);
    expect(added.map(type)).toEqual(['tanklessHeater']);
  });
  it('it waits for the choice of equipment, says why, where it stands, and survives a file', () => {
    const r = correctionRecord(x, p, p.label, p.after, 120_00, '2026-12-27T10:00:00.000Z');
    expect(r.status).toBe('equipment');
    expect(r.remaining!.join(' ')).toMatch(/no circuit/);
    const [q] = r.places!;
    expect(q!.before).toBeUndefined();
    expect(q!.after).toMatchObject({ x: expect.any(Number), y: expect.any(Number) });
    expect(parseCorrection(JSON.parse(JSON.stringify(r)))).toEqual(r);
    const row = stateSections(exportState({ ...p.next, corrections: [r] })).find((x) => x.heading === 'Corrections made')!.table!.rows[0]!.join(' | ');
    expect(row).toMatch(/Waits for the choice of equipment/);
    expect(row).not.toMatch(/Lay out heating/);
  });
  it('entries of older files are kept, without a state', () => {
    const old = { at: '2026-12-27T10:00:00.000Z', finding: 'a', findingId: 'F-1', label: 'b' };
    expect(parseCorrection(old)).toEqual(old);
    expect(parseCorrection({ ...old, status: 'done', places: [{ id: 3 }], changes: 'x' })).toEqual(old);
  });
  it('no step of a full run is called resolved while its own finding is still there', () => {
    const plan = correctAll(cold);
    for (const s of plan.steps) {
      const r = correctionRecord(s.finding, s.proposal, s.proposal.label, plan.after, null);
      if (plan.after.some((a) => a.id === s.finding.id)) expect(r.status).not.toBe('resolved');
    }
    expect(plan.steps.some((s) => s.finding.rule === 'plumbing.no-heater')).toBe(true);
  }, 60_000);
});

describe('the owner’s courtyard home, revision 2', () => {
  const v = validateDesign(JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')));
  const plan = correctAll((v as { design: Design }).design);
  const did = Object.fromEntries(plan.steps.map((s) => [s.finding.rule, s.proposal.label]));
  it('every step is named for what it answers', () => {
    expect(did['plumbing.no-heater']).toMatch(/^Add the .*water heater/);
    expect(did['electrical.none']).toMatch(/electrical/);
    expect(did['hvac.none']).toMatch(/heating, cooling/);
    expect(did['hvac.airless']).toBeUndefined();
  });
  it('a second run changes nothing', () => {
    expect(correctAll(plan.next).steps).toEqual([]);
  });
});
