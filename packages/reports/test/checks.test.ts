import { describe, expect, it } from 'vitest';
import { OPENING_DEFS, SAMPLE_DESIGNS, emptyDesign, sampleDesign, validateDesign, wizardDesign, type Design, type Entity, type FurnitureEntity, type OpeningEntity, type OutdoorEntity } from '@contain3r/model/v4';
import { computeTakeoffV2, withElectrical, withHvac } from '@contain3r/engine';
import { EditorStore, setProps } from '@contain3r/editor-core';
import { detectRooms, detectSpaces, outdoorSupports, supportIndex } from '@contain3r/geometry';
import { CHECK_STATUS, CODE_CHECK_NOTICE, CONTAINER_PACK, FLORIDA_PACKS, buildPlans, codeCheck, editionFor, planCheck, ruleKey, ruleStamp, structureCheck, tally, wallCuts, type CodeRule, type RulePack, type RuleReviews } from '../src/index.js';

const full = (d: Design) => withHvac(withElectrical(d));
const of = <K extends Entity['kind']>(d: Design, kind: K) => Object.values(d.entities).filter((e): e is Extract<Entity, { kind: K }> => e.kind === kind);
const fixes = (d: Design) => planCheck(d).filter((i) => i.status === 'fix').map((i) => i.text);
const HOME = () => full(sampleDesign('demonstration-home')!);

type HostedOpening = Extract<OpeningEntity, { hostId: string }>;

describe('plan check', () => {
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s works as drawn', (id) => {
    expect(fixes(full(sampleDesign(id)!))).toEqual([]);
  });
  it('a wizard home works as drawn', () => expect(fixes(full(wizardDesign({})))).toEqual([]));
  it('says what it looked at when it finds nothing, and never that the design is safe or approved', () => {
    const items = planCheck(HOME());
    expect(items.filter((i) => i.status === 'clear').length).toBeGreaterThan(3);
    expect(CHECK_STATUS.clear).toBe('Nothing found');
    expect(items.map((i) => i.text).join(' ')).not.toMatch(/\b(approved|safe|compliant)\b/i);
  });
  it('no way in, no way to a room, a door onto a drop', () => {
    const d = HOME();
    for (const o of of(d, 'opening')) if (o.levelId === d.levels[0]!.id && d.entities[o.hostId!]?.kind === 'container' && OPENING_DEFS[o.type].kind === 'door') delete d.entities[o.id];
    expect(fixes(d).join('\n')).toMatch(/no door to the outside/);
    const e = HOME();
    for (const s of of(e, 'outdoor')) if (/^stairs/.test(s.type)) delete e.entities[s.id];
    expect(fixes(e).join('\n')).toMatch(/Nobody can walk into/);
    const f = full(sampleDesign('roof-terrace')!);
    for (const s of of(f, 'outdoor')) if (s.levelId !== f.levels[0]!.id) delete f.entities[s.id];
    expect(fixes(f).join('\n')).toMatch(/opens onto a drop/);
  });
  it('items through each other, openings that overlap or hang loose', () => {
    const d = HOME();
    const [a, b] = of(d, 'furniture').filter((e) => /^bed/.test(e.type)) as [FurnitureEntity, FurnitureEntity];
    Object.assign(b, { cx: a.cx + 100, cy: a.cy, levelId: a.levelId });
    expect(fixes(d).join('\n')).toMatch(/stands through/);
    const e = HOME();
    const w = of(e, 'opening').find((o): o is HostedOpening => o.type === 'window' && o.hostId !== null)!;
    e.entities.twin = { ...w, id: 'twin', offsetMm: w.offsetMm + 200 };
    const { offsetMm: _o, ...rest } = w;
    void _o;
    e.entities.loose = { ...rest, id: 'loose', hostId: null, cx: 0, cy: 9000, rot: 0 };
    const said = fixes(e).join('\n');
    expect(said).toMatch(/overlap in one wall/);
    expect(said).toMatch(/not in any wall/);
  });
  it('services: nothing laid out, no hot water, no fan', () => {
    const d = sampleDesign('demonstration-home')!;
    const items = planCheck(d);
    expect(items.find((i) => i.area === 'Electrical')!.status).toBe('unknown');
    expect(items.map((i) => i.text).join('\n')).toMatch(/Nothing heats or cools[\s\S]*|no water heater/);
    expect(fixes(d).join('\n')).toMatch(/no water heater/);
  });
  it('an empty design: nothing to check, not “nothing found”', () => {
    expect(planCheck(emptyDesign()).map((i) => i.status)).toEqual(['unknown']);
    expect(structureCheck(emptyDesign(), computeTakeoffV2(emptyDesign())).map((i) => i.status)).toEqual(['unknown']);
  });
});

describe('structural check', () => {
  it.each(['demonstration-home', 'cantilever', 'three-storey', 'garden-studio'])('%s: every cut needs a professional, loads are never checked, no approval', (id) => {
    const d = full(sampleDesign(id)!);
    const items = structureCheck(d, computeTakeoffV2(d));
    expect(items.some((i) => i.area === 'Loads' && i.status === 'unknown')).toBe(true);
    expect(items.filter((i) => i.area === 'Steel cut away').every((i) => i.status === 'professional')).toBe(true);
    expect(items.map((i) => i.text).join(' ')).not.toMatch(/\b(strong enough|adequate|passes|approved)\b/i);
  });
  it('a container with nothing under two corners will not work', () => {
    const d = HOME();
    const up = of(d, 'container').find((c) => c.levelId === d.levels[1]!.id)!;
    up.cx += 20000;
    expect(structureCheck(d, computeTakeoffV2(d)).some((i) => i.status === 'fix' && /have nothing below/.test(i.text))).toBe(true);
  });
  it('measures the length of steel cut from each wall', () => {
    const d = emptyDesign();
    const L = d.levels[0]!.id;
    d.entities.c = { id: 'c', levelId: L, kind: 'container', spec: '40std', cx: 0, cy: 0, rot: 0 };
    const cut = (id: string, offsetMm: number, widthMm: number, heightMm = 2032): OpeningEntity => ({ id, levelId: L, kind: 'opening', type: 'cutout', hostId: 'c', side: 'N', offsetMm, widthMm, heightMm, sillMm: 0 });
    d.entities.a = cut('a', 3000, 2000);
    d.entities.b = cut('b', 4000, 2000);
    const [w] = wallCuts(d);
    expect(w).toMatchObject({ side: 'north', long: true, cutMm: 3000, goneMm: 0, widestMm: 3000 });
    expect(w!.ids.sort()).toEqual(['a', 'b']);
    // 40 ft standard: 12,192 mm outside and 12,032 inside, so 80 mm of post at each end; the cut starts 2,000 mm from the outside corner
    expect(w!.postMm).toBeCloseTo(1920, 0);
    // the wall is 2,393 mm high inside
    expect(w!.headMm).toBeCloseTo(2393 - 2032, 0);
    const text = () => structureCheck(d, computeTakeoffV2(d)).find((x) => x.rule === 'structure.cuts.wall' && x.ids?.includes('c'))!.text;
    expect(text()).toMatch(/Nearest to a corner post: .*; wall left over the highest opening: /);
    // two floors above: one stands on it, two come down through it
    d.levels = [...d.levels, { id: 'l2', name: 'Second' }, { id: 'l3', name: 'Third' }];
    for (const l of ['l2', 'l3']) d.entities[l] = { id: l, levelId: l, kind: 'container', spec: '40std', cx: 0, cy: 0, rot: 0 };
    d.entities.a = cut('a', 1000, 2000);
    expect(text()).toMatch(/An opening reaches a corner post/);
    expect(text()).toMatch(/1 container stands on this one, and 2 in all bear down through it\./);
  });
});

/** a review of every rule of a pack */
const reviewed = (p: RulePack): RuleReviews => Object.fromEntries(p.rules.map((r) => [ruleKey(p, r), { by: 'Synthetic Reviewer', at: '2026-12-23', stamp: ruleStamp(r) }]));
const row = (d: Design, p: RulePack, id: string, on = true) => codeCheck(d, p, on ? reviewed(p) : {}).find((r) => r.rule.id === id)!;

describe('code check', () => {
  const [p8, p9] = FLORIDA_PACKS as [RulePack, RulePack];
  it('every rule cites its section, source, edition and jurisdiction; every pack is a draft until a person verifies it', () => {
    for (const p of [...FLORIDA_PACKS, CONTAINER_PACK]) {
      expect(p.jurisdiction && p.code && p.edition && p.transcribedBy && p.transcribedAt).toBeTruthy();
      expect(p).toMatchObject({ status: 'draft', verifiedBy: null, verifiedAt: null });
      expect(new Set(p.rules.map((r) => r.id)).size).toBe(p.rules.length);
      for (const r of p.rules) {
        expect(r.sourceUrl, r.id).toMatch(/^https:\/\//);
        expect(r.section && r.topic && r.text && r.read, r.id).toBeTruthy();
      }
    }
    // nothing of the 9th Edition is said to be read on its own pages
    expect(p9.rules.filter((r) => r.read === 'direct')).toEqual([]);
  });
  it('the permit application date chooses the edition', () => {
    expect(editionFor('2026-12-30').edition).toMatch(/^8th/);
    expect(editionFor('2026-12-31').edition).toMatch(/^9th/);
    expect(editionFor('2020-01-01').edition).toMatch(/^8th/);
  });
  it('a rule nobody compared never gives a result', () => {
    for (const p of [p8, p9, CONTAINER_PACK]) for (const r of codeCheck(HOME(), p)) {
      expect(['compare', 'none', 'outside'], r.rule.id).toContain(r.result);
      expect(r.measured.some((m) => m.below)).toBe(false);
      expect(r.screening === null).toBe(r.result !== 'compare');
    }
  });
  it('a rule nobody compared is screened: what looks short is named, as provisional', () => {
    const d = HOME();
    of(d, 'furniture').forEach((e) => e.type === 'toilet' && delete d.entities[e.id]);
    const list = codeCheck(d, p8);
    const r = list.find((x) => x.rule.id === 'fixtures')!;
    expect([r.result, r.screening]).toEqual(['compare', 'short']);
    expect(r.measured.some((m) => m.short)).toBe(true);
    expect(tally(list)).toMatch(/Against limits nobody has verified, \d+ looks? short: a place to look first, not a result\./);
    // a limit for one container says nothing about several
    expect(codeCheck(d, CONTAINER_PACK).filter((x) => x.result === 'outside').every((x) => x.screening === null)).toBe(true);
    // compared by a person, it is a result, and no longer provisional
    expect(codeCheck(d, p8, reviewed(p8)).every((x) => x.screening === null)).toBe(true);
  });
  it('a review counts only for the text that was compared', () => {
    const rev = reviewed(p8);
    const changed: RulePack = { ...p8, rules: p8.rules.map((r): CodeRule => (r.id === 'ceiling' ? { ...r, params: { minIn: 90 } } : r)) };
    expect(codeCheck(HOME(), changed, rev).find((r) => r.rule.id === 'ceiling')!.result).toBe('compare');
    expect(codeCheck(HOME(), p9, rev).every((r) => ['compare', 'none'].includes(r.result)), 'another edition').toBe(true);
  });
  it('measures every rule it has, or says there is nothing', () => {
    for (const p of [p8, p9, CONTAINER_PACK]) for (const r of codeCheck(HOME(), p, reviewed(p))) if (!r.measured.length) expect(['hall'], r.rule.id).toContain(r.rule.id);
  });
  /* one design that meets each rule and one that does not */
  const cases: [string, 'meets' | 'confirm' | 'unknown' | 'product', (d: Design) => void][] = [
    ['ceiling', 'meets', (d) => of(d, 'container').forEach((c) => Object.assign(c, { spec: 'custom', custom: { lengthMm: 12192, widthMm: 2438, heightMm: 2200 } }))],
    ['escape-count', 'product', (d) => of(d, 'opening').forEach((o) => d.entities[o.hostId!]?.kind === 'container' && delete d.entities[o.id])],
    ['escape-area', 'product', (d) => of(d, 'opening').forEach((o) => /window/i.test(o.type) && Object.assign(o, { heightMm: 400 }))],
    ['escape-size', 'product', (d) => of(d, 'opening').forEach((o) => /window/i.test(o.type) && Object.assign(o, { widthMm: 400 }))],
    ['escape-sill', 'product', (d) => of(d, 'opening').forEach((o) => /window/i.test(o.type) && Object.assign(o, { sillMm: 1400 }))],
    ['exit-door', 'product', (d) => of(d, 'opening').forEach((o) => o.type === 'door' && Object.assign(o, { widthMm: 700 }))],
    ['stair-riser', 'meets', (d) => of(d, 'outdoor').forEach((s) => /^stairs/.test(s.type) && Object.assign(s, { risers: 9 }))],
    ['smoke', 'meets', (d) => of(d, 'device').forEach((e) => e.type === 'smokeAlarm' && delete d.entities[e.id])],
    ['fixtures', 'meets', (d) => of(d, 'furniture').forEach((e) => e.type === 'toilet' && delete d.entities[e.id])],
    ['bath-air', 'meets', (d) => of(d, 'device').forEach((e) => e.type === 'exhaustFan' && delete d.entities[e.id])],
    ['kitchen-sink', 'meets', (d) => of(d, 'furniture').forEach((e) => ['sink', 'island'].includes(e.type) && delete d.entities[e.id])],
  ];
  it.each(cases)('%s: meets it, and does not', (id, good, spoil) => {
    expect(row(HOME(), p8, id).result).toBe(good);
    // measurements are kept per design object, which the editor never changes in place: a changed design is a new one
    const d = HOME();
    spoil(d);
    const bad = row(d, p8, id);
    expect(bad.result, bad.measured.map((m) => m.text).join('; ')).toBe('below');
    expect(bad.measured.some((m) => m.below)).toBe(true);
  });
  it('a frame size never proves a way out or fresh air, and a picture window is neither', () => {
    const d = HOME();
    for (const id of ['escape-count', 'escape-area', 'escape-size', 'escape-sill', 'light']) expect(['product', 'below'], id).toContain(row(d, p8, id).result);
    const fixed = HOME();
    for (const o of of(fixed, 'opening')) if (/window/i.test(o.type)) Object.assign(o, { type: 'picWindow' });
    for (const id of ['escape-count', 'escape-area', 'escape-size', 'escape-sill']) expect(row(fixed, p8, id).result, id).toBe('below');
    expect(row(fixed, p8, 'escape-count').measured.map((m) => m.text).join()).toMatch(/cannot open/);
  });
  it('says how many rules gave what, and never that the design complies', () => {
    expect(tally(codeCheck(HOME(), p8))).toMatch(/^\d+ rules looked at: .*not verified.*not a finding that the design complies\.$/);
  });
  it('guards and handrails are compared once their height is entered', () => {
    const d = emptyDesign('rails');
    const [low, up] = [d.levels[0]!.id, 'up'];
    d.levels.push({ ...d.levels[0]!, id: up, name: 'Upper' });
    d.entities.box = { id: 'box', levelId: low, kind: 'container', spec: '40std', cx: 0, cy: 0, rot: 0 };
    d.entities.deck = { id: 'deck', levelId: up, kind: 'outdoor', type: 'deck', cx: 0, cy: 0, rot: 0, widthMm: 3000, depthMm: 2400 };
    d.entities.steps = { id: 'steps', levelId: low, kind: 'outdoor', type: 'stairs', cx: 0, cy: 4000, rot: 0, widthMm: 1000, depthMm: 3600 };
    expect(row(d, p8, 'guards').result).toBe('unknown');
    expect(row(d, p8, 'handrail').result).toBe('unknown');
    const s = new EditorStore(d);
    expect(s.execute(setProps('deck', { guardMm: 36 * 25.4 })).ok).toBe(true);
    expect(s.execute(setProps('steps', { railMm: 36 * 25.4 })).ok).toBe(true);
    expect(row(s.doc, p8, 'guards').result).not.toMatch(/unknown|below/);
    expect(row(s.doc, p8, 'handrail').result).not.toMatch(/unknown|below/);
    // drawn as entered, and kept when saved
    expect(outdoorSupports(s.doc, s.doc.entities.deck as OutdoorEntity, supportIndex(s.doc)).guards.every((g) => g.heightMm === 36 * 25.4)).toBe(true);
    const back = validateDesign(JSON.parse(JSON.stringify(s.doc)));
    expect(back.ok && back.design.entities.deck).toMatchObject({ guardMm: 36 * 25.4 });
    expect(s.execute(setProps('deck', { guardMm: 35 * 25.4 })).ok).toBe(true);
    expect(row(s.doc, p8, 'guards').result).toBe('below');
    // only where they belong, and within reason
    expect(s.execute(setProps('steps', { guardMm: 900 })).ok).toBe(false);
    expect(s.execute(setProps('deck', { guardMm: 10 })).ok).toBe(false);
    expect(s.execute(setProps('deck', { guardMm: undefined })).ok).toBe(true);
    expect(row(s.doc, p8, 'guards').result).toBe('unknown');
  });
  it('what the design does not say stays unknown', () => {
    for (const id of ['handrail', 'guards', 'exhaust', 'heat', 'air']) expect(row(HOME(), p8, id).result, id).toMatch(/unknown|product|below/);
    // an alarm at every bedroom is enough whatever burns fuel; a person confirms it
    expect(row(HOME(), p8, 'co').result).toBe('confirm');
    expect(row(HOME(), p8, 'exhaust').result).toBe('product');
  });
  it('the model code’s container limits: one uncut-frame container alone', () => {
    const d = HOME();
    expect(row(d, CONTAINER_PACK, 'ibc-single').result).toBe('below');
    // with several containers its limits for one say nothing
    for (const id of ['ibc-frame', 'ibc-half', 'ibc-four']) expect(row(d, CONTAINER_PACK, id).result).toBe('outside');
    expect(row(d, CONTAINER_PACK, 'ibc-half').measured.some((m) => m.below)).toBe(false);
    expect(row(d, CONTAINER_PACK, 'ibc-single').measured[0]!.text).toMatch(/full analysis by an engineer/);
    const s = full(sampleDesign('garden-studio')!);
    expect(row(s, CONTAINER_PACK, 'ibc-single').result).toBe('meets');
    expect(row(s, CONTAINER_PACK, 'ibc-half').result).toBe('meets');
    expect(row(s, CONTAINER_PACK, 'ibc-frame').result).toBe('unknown');
  });
});

describe('checks in the build plans', () => {
  it('prints the chosen checks with their notices, before the drawings; none without asking', () => {
    const d = HOME();
    const make = (checks?: Parameters<typeof buildPlans>[0]['checks']) => buildPlans({ project: { name: d.name, revision: 1, appVersion: 'test' }, at: new Date('2026-12-23T00:00:00Z'), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, parts: ['plans'], ...(checks ? { checks } : {}) }).doc.sections;
    expect(make().map((s) => s.heading).join()).not.toMatch(/plan check|structural check|code check/i);
    const all = make({ plan: true, structure: true, code: { permitDate: '2027-01-05', reviews: {} } });
    // the state of the design first, then the checks that were asked for
    expect(all.slice(0, 6).map((x) => x.heading)).toEqual(['Summary', 'What is known and what is open', 'Where the project stands', 'Design health', 'What is still open', 'Corrections made']);
    const s = all.slice(all.findIndex((x) => x.heading.startsWith('Plan check')));
    expect(s.map((x) => x.heading).slice(0, 7)).toEqual(['Plan check: will it work as drawn?', 'Fire and life safety, subject by subject', 'For engineers, trades and makers, by discipline', 'Structural check', 'Compared with the model code’s limits for containers', 'Who decides at this place, and what has to be known', 'Code check: Florida Building Code, Residential, 9th Edition (2026)']);
    expect(s[6]!.paragraphs![0]).toBe(CODE_CHECK_NOTICE);
    for (const x of s.slice(0, 7)) for (const r of x.table!.rows) expect(r.length).toBe(x.table!.columns.length);
    expect(JSON.stringify(s.slice(0, 7))).not.toMatch(/undefined|NaN/);
  });
});
