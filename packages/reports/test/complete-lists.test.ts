/** Lists of the directive of 2026-12-27 that have to be complete: every field, system, fault and kind of cost it names. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, starterFoundation, validateDesign, type Design } from '@contain3r/model/v4';
import { circuits, computeTakeoffV2, equipment, hvacPlan, plumbingPlan, withElectrical, withHvac } from '@contain3r/engine';
import { CORRECTION_CLASSES, FINDING_CATEGORIES, FINDING_SEVERITY, buildPlans, correctAll, corrections, costDifference, findings, planCost, ruleInfo } from '../src/index.js';
import { costByWork } from '../src/costs.js';

const full = (d: Design) => withHvac(withElectrical(d));
const v = validateDesign(JSON.parse(readFileSync(new URL('./fixtures/reference-pinwheel.json', import.meta.url), 'utf8')));
const reference = (v as { design: Design }).design;
const homes = SAMPLE_DESIGNS.map((s) => [s.id, full(sampleDesign(s.id, new Date(0))!)] as const);

describe('a finding holds all that phase 1 names', () => {
  it.each([['reference', reference] as const, ...homes])('%s', (_, d) => {
    const fs = findings(d, { takeoff: computeTakeoffV2(d) });
    expect(fs.length).toBeGreaterThan(0);
    for (const x of fs) {
      expect(x.id, x.rule).toMatch(/^F-[0-9A-Z]+/);
      expect(x.ruleVersion, x.rule).toBeGreaterThan(0);
      expect(FINDING_CATEGORIES[x.category], x.rule).toBeTruthy();
      expect(FINDING_SEVERITY[x.severity], x.rule).toBeTruthy();
      expect(CORRECTION_CLASSES[x.correction], x.rule).toBeTruthy();
      expect(ruleInfo(x.rule), x.rule).not.toBeNull();
      for (const t of [x.area, x.text, x.why, x.source.title, x.source.status]) expect(t.length, x.rule).toBeGreaterThan(3);
      expect(typeof x.professional).toBe('boolean');
      // what it points at is in the design, and has a place in words and on the drawing
      for (const id of [...x.ids, ...x.containerIds]) expect(d.entities[id], `${x.rule} ${id}`).toBeDefined();
      for (const id of x.containerIds) expect(d.entities[id]!.kind).toBe('container');
      for (const r of x.rooms) expect(r.key && r.name, x.rule).toBeTruthy();
      if (x.levelId) expect(d.levels.some((l) => l.id === x.levelId), x.rule).toBe(true);
      if (x.ids.length || x.rooms.length) {
        expect(x.where, x.rule).not.toBe('');
        expect(x.at, x.rule).not.toBeNull();
      }
      if (x.measured) {
        expect(x.measured.what && x.measured.method, x.rule).toBeTruthy();
        expect(x.measured.shortMm, x.rule).toBeCloseTo(x.measured.requiredMm - x.measured.mm, 3);
      }
      // nobody has compared a rule with its source, so none may say so
      expect(x.source.verified, x.rule).toBe(false);
      if (x.severity === 'professional') expect(x.professional, x.rule).toBe(true);
    }
  });
  it('a proposal says what it does, what goes along and what it costs', () => {
    const fs = findings(reference);
    const x = fs.find((q) => q.rule === 'fixture.toilet-side')!;
    const { proposals } = corrections(reference, x, {}, fs);
    expect(proposals.length).toBeGreaterThan(1);
    for (const p of proposals) {
      expect(p.label.length).toBeGreaterThan(5);
      expect(p.changes.length).toBeGreaterThan(0);
      expect(Number.isFinite(costDifference(reference, p.next).cents)).toBe(true);
    }
  });
});

describe('heating, cooling and ventilation: every part of the list', () => {
  it.each(homes)('%s', (_, d) => {
    const h = hvacPlan(d);
    const of = (t: string) => h.units.filter((u) => u.type === t);
    const system = (s: string) => h.runs.filter((r) => r.system === s);
    expect(of('miniSplit').length).toBeGreaterThan(0);
    expect(of('heatPump').length).toBeGreaterThan(0);
    // a zone for each indoor unit, on an outdoor unit that is there, with its line set and its drain
    const marks = new Set(h.zones.flatMap((z) => z.marks));
    const outdoor = new Set(of('heatPump').map((u) => u.mark));
    for (const u of of('miniSplit')) {
      expect(marks.has(u.mark), u.mark).toBe(true);
      expect(outdoor.has(u.outdoor!), u.mark).toBe(true);
      expect(u.runMm, u.mark).toBeGreaterThan(0);
    }
    expect(system('lineset').length).toBe(of('miniSplit').length);
    expect(system('condensate').length).toBeGreaterThan(0);
    // what leaves the building does so at a named side
    expect(system('exhaust').length).toBeGreaterThan(0);
    for (const e of h.ends) expect(e.side).toMatch(/^(North|East|South|West)$/);
    expect(h.ends.filter((e) => e.what === 'exhaust').length).toBeGreaterThanOrEqual(of('exhaustFan').length);
    for (const t of h.totals) expect(t.lengthMm).toBeGreaterThan(0);
    expect(new Set(h.totals.map((t) => t.system))).toEqual(new Set(h.runs.map((r) => r.system)));
    // each outdoor unit has a circuit, and a price is in the estimate
    const fed = new Set(circuits(d).flatMap((c) => c.devices.map((x) => x.id)));
    for (const u of of('heatPump')) expect(fed.has(u.id), u.mark).toBe(true);
    expect(equipment(d).filter((e) => outdoor.size && /heat pump/i.test(e.label)).length).toBeGreaterThan(0);
    expect(costByWork(planCost(d)).find((w) => w.label === 'Heating and cooling')!.cents).toBeGreaterThan(0);
  });
});

describe('water and drains', () => {
  it.each(homes)('%s: every fixture is joined to each pipe it needs, with its stop and trap', (_, d) => {
    const p = plumbingPlan(d);
    expect(p.fixtures.length).toBeGreaterThan(0);
    expect(p.service).not.toBeNull();
    expect(p.noHeater).toBe(false);
    // one that stands right over the stack drains straight into it, without a pipe along the floor
    const overStack = (at: { x: number; y: number }) => Math.hypot(at.x - p.stack!.x, at.y - p.stack!.y) < 1;
    // a dishwasher empties into the kitchen sink on its floor
    const intoSink = (f: (typeof p.fixtures)[number]) => f.type === 'dishwasher' && p.fixtures.some((x) => x.levelId === f.levelId && /^sink(?!Laundry|Utility)/.test(x.type));
    for (const f of p.fixtures) if (f.drainIn) expect(intoSink(f) || overStack(f.at) || p.runs.some((r) => r.system === 'drain' && r.fixture === f.mark), `${f.mark} ${f.label}`).toBe(true);
    for (const s of ['cold', 'hot', 'drain'] as const) expect(p.pipe.filter((x) => x.system === s).reduce((n, x) => n + x.lengthMm, 0), s).toBeGreaterThan(0);
    const kinds = new Set(p.fittings.map((x) => x.kind));
    for (const k of ['stop', 'trap', 'mainValve', 'closetFlange'] as const) expect(kinds.has(k), k).toBe(true);
    const rules = new Set(findings(d).map((x) => x.rule));
    for (const r of ['plumbing.vents', 'plumbing.design']) expect(rules.has(r), r).toBe(true);
  });
});

describe('the estimate names every kind of work of phase 16', () => {
  const NAMED = ['Containers', 'Delivery', 'Crane and placement', 'Site preparation', 'Foundation', 'Cutting the steel', 'Extra steel and reinforcement', 'Welding', 'Corrosion protection', 'Roof covering and gutters', 'Outside walls: paint, barrier, siding', 'Insulation', 'Interior walls, with their framing', 'Drywall', 'Flooring', 'Painting', 'Doors', 'Windows', 'Electrical', 'Plumbing', 'Heating and cooling', 'Ventilation', 'Appliances', 'Cabinets', 'Countertops', 'Bathroom fixtures', 'Utility connections', 'Engineering', 'Permits', 'Labor and equipment', 'Taxes'];
  it.each(homes)('%s', (_, d) => {
    const c = planCost(d);
    const work = costByWork(c);
    for (const n of NAMED) {
      const w = work.find((x) => x.label.startsWith(n));
      expect(w, n).toBeDefined();
      // a sum, or in words why there is none: never a bare zero
      if (w!.cents === null) expect(w!.where, n).toMatch(/part of|not in the total|nothing of it is drawn/);
      else expect(w!.cents, n).toBeGreaterThan(0);
    }
    // overhead, profit and contingency are the owner's to enter: until then they are named as left out
    const out = c.excluded.map((x) => `${x.label} ${x.what}`).join(' ');
    expect(out).toMatch(/overhead/i);
    expect(out).toMatch(/profit/i);
    expect(out).toMatch(/reserve for surprises/i);
  });
});

describe('what stays with others', () => {
  it('steel cut, stairs through a roof, upper decks and corners on a roof always ask for an engineer', () => {
    let stairs = 0;
    for (const [id, d] of homes) {
      const fs = findings(d, { takeoff: computeTakeoffV2(d) });
      const has = (r: string) => fs.filter((x) => x.rule === r);
      const inside = Object.values(d.entities).filter((e) => e.kind === 'outdoor' && e.type === 'stairsInterior');
      expect(has('structure.cuts.any'), id).toHaveLength(1);
      expect(has('structure.cuts.stairs'), id).toHaveLength(inside.length ? 1 : 0);
      if (inside.length) {
        stairs++;
        const x = has('structure.cuts.stairs')[0]!;
        expect(new Set(x.ids)).toEqual(new Set(inside.map((e) => e.id)));
        expect(x.text).toMatch(/need designed framing/);
      }
      for (const x of fs.filter((q) => q.rule.startsWith('structure.cuts.') && q.severity !== 'info')) {
        expect(x.professional, x.rule).toBe(true);
        expect(x.correction, x.rule).not.toBe('auto');
      }
    }
    expect(stairs).toBeGreaterThan(3);
  });
  it('Auto-Correct All leaves the construction, the look and what is on the outside as chosen', () => {
    const d: Design = { ...reference, foundation: starterFoundation() };
    const r = correctAll(d, { allowAsks: true });
    expect(r.steps.length).toBeGreaterThan(0);
    const { entities: a, corrections: _a, updatedAt: _b, ...before } = d as Design & { corrections?: unknown; updatedAt?: unknown };
    const { entities: b, corrections: _c, updatedAt: _d, ...after } = r.next as Design & { corrections?: unknown; updatedAt?: unknown };
    expect([_a, _b, _c, _d].length).toBe(4);
    expect(after).toEqual(before);
    const outside = (es: Design['entities']) => Object.values(es).filter((e) => e.kind === 'container' || (e.kind === 'outdoor' && e.type !== 'stairsInterior'));
    expect(outside(b)).toEqual(outside(a));
  });
  it('the heating part of the plans has the schedule, zones, ends and lengths, and sizes nothing', () => {
    const d = full(reference);
    const t = computeTakeoffV2(d);
    const s = buildPlans({ project: { name: 'x', revision: t.designRevision, appVersion: '1' }, at: new Date(0), doc: d, takeoff: t, rooms: [], parts: ['hvac'], prices: null, checks: {} } as unknown as Parameters<typeof buildPlans>[0]).doc.sections;
    const heads = s.map((x) => x.heading).join('|');
    for (const h of ['Rooms heated and cooled', 'Where air and condensate leave the building', 'What the design gives for a load calculation', 'Line set, drain, duct and exhaust lengths']) expect(heads).toContain(h);
    const units = s.find((x) => x.table?.columns.some((c) => c.label === 'Joined to'))!;
    expect(units.table!.rows.length).toBe(hvacPlan(d).units.length);
    // the same in every row is said once, above the table
    expect(units.paragraphs!.join(' ')).toMatch(/In every row: .*Size: By the contractor\./);
  });
});
