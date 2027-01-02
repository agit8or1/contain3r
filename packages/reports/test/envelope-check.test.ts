/** Causes, warm shell, wet places and layer prices (cost directive, sections 46 to 48). */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, parseDesignFile, sampleDesign, serializeDesignV4, type Design } from '@contain3r/model/v4';
import { assemblySchedule, boundaryText, computeTakeoffV2, envelopeCauses, insulationSurvey, thermalBoundary, wetPlaces } from '@contain3r/engine';
import { constructionReport, layerCosts, planCost, withConstruction } from '../src/index.js';

const home = (id = 'pinwheel-eight-c'): Design => structuredClone(sampleDesign(id, new Date(0))!);
const cavity = (d: Design, change: Record<string, unknown>) => {
  for (const s of Object.values(d.insulation!.systems)) for (const l of s.layers) if (l.kind === 'service-cavity') Object.assign(l, change);
  return d;
};
const of = (d: Design) => envelopeCauses(d).filter((c) => /service cavity/i.test(c.layer));

describe('why a layer is not settled', () => {
  it('furring nobody decided about is presumed, never wrong as entered', () => {
    const c = of(home());
    expect(c.length).toBeGreaterThan(0);
    expect(c.filter((x) => x.cause === 'policy').every((x) => x.status === 'presumed')).toBe(true);
    expect(c.some((x) => x.cause === 'hold' && x.status === 'missing')).toBe(true);
    expect(c.some((x) => x.cause !== 'bridge' && x.status === 'confirmed')).toBe(false);
  });
  it('entered as screwed it is wrong by the policy, and by another policy only the papers are missing', () => {
    const d = cavity(home(), { held: 'shell-fastened' });
    expect(of(d).filter((x) => x.cause === 'policy').every((x) => x.status === 'confirmed')).toBe(true);
    const free = of({ ...d, attachmentPolicy: { kind: 'conventional' } });
    expect(free.some((x) => x.cause === 'policy')).toBe(false);
    expect(new Set(free.filter((x) => x.cause !== 'bridge').map((x) => x.status))).toEqual(new Set(['missing']));
    expect(free.map((x) => x.cause)).toEqual(expect.arrayContaining(['water', 'corrosion', 'review']));
  });
  it('screws that are too long say how long they may be, and that length passes', () => {
    const long = (mm: number) => {
      const d = cavity(home(), { held: 'framing' });
      for (const s of Object.values(d.insulation!.systems)) for (const l of s.layers) if (l.kind === 'drywall') l.screwMm = mm;
      return envelopeCauses(d).filter((c) => c.cause === 'screws');
    };
    const bad = long(200);
    expect(bad.length).toBeGreaterThan(0);
    for (const b of bad) {
      const most = Number(/at most (\d+) mm/.exec(b.next)![1]);
      expect(long(most).some((x) => x.mark === b.mark)).toBe(false);
      expect(long(most + 1).some((x) => x.mark === b.mark)).toBe(true);
    }
  });
  it('every layer that is failed or not verified has a cause, in every sample', () => {
    for (const s of SAMPLE_DESIGNS) {
      const d = home(s.id);
      const c = envelopeCauses(d);
      for (const b of assemblySchedule(d)) for (const x of b.layers) if (x.state === 'failed' || x.state === 'unverified') expect(c.some((y) => y.mark === b.mark && y.layerId === x.layer.id && y.cause !== 'bridge'), `${s.id} ${b.mark} ${x.name}`).toBe(true);
    }
  });
});
describe('the warm shell', () => {
  it('names the floor that has no insulation, and is closed when it has', () => {
    const d = home();
    const t = thermalBoundary(d)!;
    expect(t.closed).toBe(false);
    expect(boundaryText(t)).toMatch(/floor.*cannot be called energy optimized/);
    for (const p of t.parts.filter((x) => x.state !== 'closed')) d.insulation!.surfaces[p.surface] = d.insulation!.surfaces['exterior-wall']!;
    expect(thermalBoundary(d)!.closed).toBe(true);
  });
});
describe('a home that is made new', () => {
  const make = (foundation: 'piers' | 'slab', insulation: 'A' | 'B') => withConstruction({ ...home('two-bedroom') }, { insulation, foundation } as never);
  it('has its floor insulated from below, and the rooms keep their height', () => {
    for (const k of ['A', 'B'] as const) {
      const d = make('piers', k);
      expect(thermalBoundary(d)!.closed, k).toBe(true);
      const back = parseDesignFile(serializeDesignV4(d)) as { ok: true; design: Design };
      expect(back.design.insulation, 'saved and opened again').toEqual(d.insulation);
      const bare = { ...d, insulation: { ...d.insulation!, surfaces: { ...d.insulation!.surfaces, floor: null } } };
      expect(insulationSurvey(d).finishedMm2).toBe(insulationSurvey(bare).finishedMm2);
      expect(insulationSurvey(d).containers.map((c) => c.finished)).toEqual(insulationSurvey(bare).containers.map((c) => c.finished));
      const foam = (x: Design) => computeTakeoffV2(x).records.filter((r) => r.itemKey === 'insulation.spray-foam').reduce((t, r) => t + (r.required ?? 0), 0);
      const sf = thermalBoundary(d)!.parts.find((p) => p.surface === 'floor')!.areaMm2 / 92903.04;
      // it lies under the whole container, the area above is that of the floor inside
      const share = (foam(d) - foam(bare)) / (sf * (51 / 25.4));
      expect(share).toBeGreaterThan(1);
      expect(share).toBeLessThan(1.08);
      expect(planCost(d).totalCents).toBeGreaterThan(planCost(bare).totalCents);
    }
  });
  it('on a slab the floor stays open and is named', () => {
    expect(boundaryText(thermalBoundary(make('slab', 'A'))!)).toMatch(/floor/);
  });
});
describe('wet places', () => {
  it('asks for all of it without a design, and takes what is entered', () => {
    const d = home();
    delete d.weatherproofing;
    const all = wetPlaces(d);
    expect(all.every((p) => p.missing.length > 0 && p.entered.length === 0)).toBe(true);
    expect(all.map((p) => p.id)).toEqual(expect.arrayContaining(['roof', 'underbody', 'cut-edges', 'container-roof-seam', 'window', 'door', 'courtyard']));
    d.weatherproofing = { joints: { 'container-vertical': { enabled: true, sealant: 'silicone' } }, penetrations: {}, protection: { roof: { prep: ['cleaning'], layers: [{ product: 'elastomeric-roof' } as never], scope: 'full' } } };
    const now = wetPlaces(d);
    expect(now.find((p) => p.id === 'roof')!.missing).toEqual([]);
    expect(now.find((p) => p.id === 'container-vertical')!.missing).toEqual([]);
  });
});
describe('what a layer costs', () => {
  it('uses the rates of the estimate and changes nothing in it', () => {
    const d = home();
    const c = planCost(d);
    const xs = layerCosts(d, c);
    if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ xs, c: envelopeCauses(d).slice(0, 14), t: thermalBoundary(d), w: wetPlaces(d) }, null, 1));
    const wall = xs.filter((x) => /drywall/i.test(x.name) && !/roof|ceiling/i.test(x.surface));
    expect(wall.length).toBeGreaterThan(0);
    for (const w of wall) expect(w.cents).toBe(c.rows.find((r) => r.key === 'plan.finBoardWall')!.rateCents);
    expect(xs.some((x) => x.cents !== null && x.cents <= 0)).toBe(false);
  });
});
it('all of it is in the construction report, every row as wide as its table', () => {
  const d = home();
  const r = constructionReport({ project: { name: 'P', revision: 1 } as never, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), prices: null }, { prices: false, sections: ['insulation', 'waterproofing'] });
  for (const h of ['Why a layer is not settled, cause by cause', 'Insulation all round the home', 'Places where water and rust start']) {
    const s = r.sections.find((x) => x.heading.endsWith(h))!;
    expect(s, h).toBeTruthy();
    for (const row of s.table!.rows) expect(row.length).toBe(s.table!.columns.length);
  }
});
