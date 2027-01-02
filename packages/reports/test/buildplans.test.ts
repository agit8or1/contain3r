import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, containerDims, emptyDesign, levelElevationsMm, sampleDesign, starterFoundation, wizardDesign, type Design } from '@contain3r/model/v4';
import { STUD_MM, computeTakeoffV2, wallFrame, plumbingPlan, wiringRuns, withElectrical, withHvac } from '@contain3r/engine';
import { containerRect, detectRooms, detectSpaces, openingPlacement, wallLength } from '@contain3r/geometry';
import { IMPERIAL_SCALES, PAPER, composeSheets, planSheet, type Part, type Prim, type Sheet } from '@contain3r/render2d';
import { CUT, STEEL } from '../src/sheetparts.js';
import { elevationParts, gableAt, sectionCuts, sectionParts } from '../src/elevations.js';
import { finishHome, BUILD_PLAN_PARTS, EXTRA_PLAN_PARTS, BUILD_PLAN_PROFILES, buildPlans, contentsEntries, openingMarks, planViews, wallFraming } from '../src/index.js';
import { drawnBefore } from './drawn-before.js';

const at = new Date('2026-12-22T00:00:00Z');
const plans = (d: Design, parts?: Parameters<typeof buildPlans>[0]['parts']) =>
  buildPlans({ project: { name: d.name, revision: 1, appVersion: 'test' }, at, doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, ...(parts ? { parts } : {}) });
const texts = (s: Sheet) => s.prims.flatMap((p) => (p.t === 'text' ? [p.text] : []));
const points = (p: Prim) => (p.t === 'line' ? [[p.x1, p.y1], [p.x2, p.y2]] : p.t === 'poly' ? p.pts.map((q) => [q.x, q.y]) : [[p.x, p.y]]);
/** drawing primitives off the paper, or without a position */
const off = (s: Sheet) => s.prims.filter((p) => points(p).some(([x, y]) => !(x! >= 0 && x! <= s.widthMm && y! >= 0 && y! <= s.heightMm)));
/** drawings on their sheets, as the build plans lay them out */
const laid = (d: Design, parts: Part[]) => composeSheets({ design: d, parts, papers: [PAPER.ansiD!, PAPER.ansiB!], scales: IMPERIAL_SCALES, readable: 64, title: () => 'Elevations', number: (n) => `A-${201 + n}`, date: '2026-12-23' }).sheets;
const IDS = ['garden-studio', 'demonstration-home', 'kitchen-theater-six', 'entertainer-two-storey', 'l-shaped-long-wings'];

describe('build plans', () => {
  it.each(IDS)('%s: every part, every drawing on its paper, unique sheet numbers, no undefined text', (id) => {
    const d = withHvac(withElectrical(sampleDesign(id)!));
    const r = plans(d);
    for (const h of Object.values(BUILD_PLAN_PARTS)) if (h !== BUILD_PLAN_PARTS.framing) expect(r.doc.sections.some((s) => s.heading === h), h).toBe(true);
    const refs = r.doc.sections.flatMap((s) => s.figures ?? []).map((f) => f.ref);
    expect([...refs].sort()).toEqual([...r.sheets.keys(), ...r.views.map((v) => v.ref)].sort());
    const numbers = [...r.sheets.values()].map((s) => texts(s).find((t) => /^[AEMSPX]-\d{3}$/.test(t)));
    expect(new Set(numbers).size).toBe(r.sheets.size);
    for (const [ref, s] of r.sheets) {
      expect(off(s), `${ref} off the paper`).toEqual([]);
      expect(texts(s).filter((t) => /undefined|NaN|null/.test(t)), ref).toEqual([]);
    }
    for (const s of r.doc.sections) for (const row of s.table?.rows ?? []) {
      expect(row.length, s.heading).toBe(s.table!.columns.length);
      expect(row.filter((c) => c === undefined || (typeof c === 'string' && /undefined|NaN/.test(c))), s.heading).toEqual([]);
    }
    expect(contentsEntries(r.doc).length).toBeGreaterThan(20);
  });

  it('making the plans changes nothing in the design', () => {
    for (const id of ['courtyard-six', 'townhouse']) {
      const d = withHvac(withElectrical(sampleDesign(id)!));
      const before = JSON.stringify(d);
      plans(d);
      expect(JSON.stringify(d), id).toBe(before);
    }
  });

  it('every sheet, the cover and the footer say which version made them', () => {
    const d = withHvac(withElectrical(sampleDesign('two-bedroom') ?? sampleDesign('kitchen-theater-six')!));
    const r = buildPlans({ project: { name: d.name, revision: 1, appVersion: '1.2.3', build: 'Build 78, 0b94999' }, at, doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms });
    const maker = 'Contain3r v1.2.3 (Build 78, 0b94999)';
    expect(r.sheets.size).toBeGreaterThan(5);
    for (const [ref, s] of r.sheets) expect(texts(s).filter((t) => t === maker), ref).toHaveLength(1);
    expect(r.doc.meta.find(([k]) => k === 'Made with')![1]).toBe(maker);
    expect(r.doc.footer).toContain(maker);
  });

  it('says on the cover and on each trade’s sheets that professionals must design the work, and shows no price without the cost pages', () => {
    const r = plans(withElectrical(sampleDesign('kitchen-theater-six')!), (Object.keys(BUILD_PLAN_PARTS) as (keyof typeof BUILD_PLAN_PARTS)[]).filter((p) => p !== 'costs'));
    expect(r.doc.cover!.notice).toMatch(/licensed professionals/);
    expect(texts(r.sheets.get('electrical-0')!).join(' ')).toMatch(/electrician/);
    expect(texts(r.sheets.get('plumbing-0')!).join(' ')).toMatch(/plumber/);
    expect(r.doc.sections.flatMap((s) => s.table?.columns ?? []).filter((c) => c.kind === 'money')).toEqual([]);
    expect(JSON.stringify(r.doc)).not.toMatch(/\$\d/);
  });

  it('the pinwheel: areas, rooms, openings and steel, against values worked by hand', () => {
    const d = drawnBefore('pinwheel-eight');
    const r = plans(d, ['plans', 'containers', 'schedules', 'costs']);
    const table = (h: string) => r.doc.sections.find((s) => s.heading === h)!.table!;
    const area = (label: string) => String(table('Areas').rows.find((x) => x[0] === label)!.at(-1));
    // eight times 40 × 8 ft
    expect(area('Nominal container area')).toBe('2,560 sq ft');
    // eight times 12,192 × 2,438 mm = 237.79 m²
    expect(area('Gross floor area')).toBe('2,559.6 sq ft');
    // the square in the middle: 12,192 − 2 × 2,438 = 7,316 mm a side = 53.52 m²
    expect(area('Courtyards')).toBe('576.1 sq ft');
    expect(table('Openings in container steel').rows).toHaveLength(23);
    // the same for every one: said once over the list
    expect(r.doc.sections.find((s) => s.heading === 'Openings in container steel')!.paragraphs!.at(-1)).toMatch(/^In every row: .*Engineering: UNRESOLVED/);
    expect(r.doc.sections.find((s) => s.heading === 'Openings in container steel')!.paragraphs![0]).toMatch(/^23 openings need 31 cuts/);
    expect(table('Container sizes').rows).toHaveLength(8);
    expect(r.doc.sections.find((s) => s.heading === 'Geometry check')!.table).toBeUndefined();
    // every room of the schedule is on the plan with the same name and area
    const plan = texts(r.sheets.get('plan-0')!);
    for (const x of table('Rooms').rows) expect(plan.some((t) => t === `${x[0]} ${x[1]}` || t === x[0]), String(x[1])).toBe(true);
    expect(plan.join(' ')).toMatch(/CY1 Courtyard/);
    const at = table('Rooms').columns.findIndex((c) => c.label === 'Finished floor');
    const sum = table('Rooms').rows.reduce((t, x) => t + Number(String(x[at]).replace(/[^\d.]/g, '')), 0);
    expect(sum).toBeCloseTo(Number(area('Finished usable floor').replace(/[^\d.]/g, '')), 0);
    expect(r.doc.sections.flatMap((s) => s.paragraphs ?? []).join(' ')).toMatch(/per square foot of finished floor/);
  });

  it('draws each container with its cuts, using the marks of the schedule', () => {
    const d = sampleDesign('demonstration-home')!;
    const r = plans(d, ['containers', 'schedules']);
    const marks = openingMarks(d);
    const drawn = new Set([...r.sheets].filter(([k]) => k.startsWith('container-')).flatMap(([, s]) => texts(s)));
    const hosted = Object.values(d.entities).filter((e) => e.kind === 'opening' && e.hostId && d.entities[e.hostId]?.kind === 'container');
    expect(hosted.length).toBeGreaterThan(3);
    for (const o of hosted) expect(drawn.has(marks.get(o.id)!), marks.get(o.id)).toBe(true);
    const schedule = r.doc.sections.find((s) => s.heading === BUILD_PLAN_PARTS.schedules)!.table!.rows.map((x) => x[0]);
    expect(schedule).toHaveLength(marks.size);
    expect(new Set(schedule).size).toBe(marks.size);
  });

  it('frames a wall with studs at its spacing and leaves the door open', () => {
    const d = sampleDesign('kitchen-theater-six')!;
    const door = Object.values(d.entities).find((e) => e.kind === 'opening' && e.hostId !== null && d.entities[e.hostId]?.kind === 'wall')!;
    if (door.kind !== 'opening' || door.hostId === null) throw new Error('no door');
    const wall = d.entities[door.hostId]!;
    if (wall.kind !== 'wall') throw new Error('no wall');
    const f = wallFraming(d, wall, 'IW1')!;
    expect(f.lengthMm).toBeCloseTo(wallLength(wall));
    expect(f.stops[0]).toBe(0);
    expect(f.stops).toContain(door.offsetMm - door.widthMm / 2);
    expect(f.studs).toBeLessThanOrEqual(Math.ceil(f.lengthMm / f.spacingMm) + 3);
    expect(f.jacks).toBeGreaterThan(0);
  });

  it('the framing drawn and the studs of the takeoff are one count, in every sample, and no stud stands in a pocket (brief of 2026-12-31, section 14)', () => {
    let pockets = 0;
    for (const s of SAMPLE_DESIGNS) {
      const d = sampleDesign(s.id)!;
      const t = computeTakeoffV2(d);
      for (const w of Object.values(d.entities)) {
        if (w.kind !== 'wall') continue;
        const rec = t.records.filter((r) => r.itemKey.startsWith('framing.stud') && r.sources.some((q) => q.entityId === w.id));
        const f = wallFrame(d, w)!.frame;
        expect(rec.map((r) => r.required), `${s.id} ${w.id}`).toEqual([f.buy]);
        expect(wallFraming(d, w, 'IW1')!.heightMm).toBe(f.heightMm);
        for (const o of f.openings) {
          if (!o.pocket) continue;
          pockets++;
          for (const x of f.studs) if (x.h0 < o.high - 1) expect(x.x + STUD_MM <= o.pocket.from + 0.5 || x.x >= o.pocket.to - 0.5, `${s.id} ${o.id}`).toBe(true);
        }
      }
    }
    expect(pockets).toBeGreaterThan(20);
  }, 120_000);

  it('says where a wall ends against a pocket, by both marks', () => {
    const r = plans(sampleDesign('pinwheel-eight')!, ['framing']);
    const said = r.doc.sections.flatMap((s) => s.paragraphs ?? []).filter((x) => /ends against the pocket/.test(x));
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/^Wall IW\d+ ends against the pocket of D14: no stud/);
  });

  it('3D views: outside with the roof on, roof off, ceilings off, and each floor on its own', () => {
    const d = sampleDesign('entertainer-two-storey')!;
    const v = planViews(d);
    expect(new Set(v.map((x) => x.ref)).size).toBe(v.length);
    expect(v.filter((x) => !x.hidden.length).length).toBe(2);
    expect(v.some((x) => x.hidden.includes('roofs') && !x.hidden.includes('ceilings'))).toBe(true);
    expect(v.filter((x) => x.explode)).toHaveLength(1);
    for (const l of d.levels) expect(v.filter((x) => x.floor === l.id && x.hidden.includes('ceilings')).length, l.name).toBe(2);
    // a wired home: one more of each floor, with its devices
    expect(planViews(withElectrical(d)).filter((x) => x.wallOpacity && !x.hidden.includes('electrical')).map((x) => x.floor)).toEqual(d.levels.map((l) => l.id));
    const r = plans(d, ['views']);
    expect(r.views).toEqual(v);
    // the state of the design comes first, always
    expect(r.doc.sections.slice(0, 6).map((s) => s.heading)).toEqual(['Summary', 'What is known and what is open', 'Where the project stands', 'Design health', 'What is still open', 'Corrections made']);
    expect(r.doc.sections.find((x) => x.heading === BUILD_PLAN_PARTS.views)!.figures!.map((f) => f.ref)).toEqual(v.map((x) => x.ref));
    // one floor: nothing to pull apart; none without the part, or without containers
    expect(planViews(sampleDesign('garden-studio')!).some((x) => x.explode)).toBe(false);
    expect(plans(d, ['cuts']).views).toEqual([]);
    expect(planViews(emptyDesign('Empty'))).toEqual([]);
  });

  it('includes only the parts asked for, and works for an empty design', () => {
    const d = sampleDesign('garden-studio')!;
    const r = plans(d, ['cuts']);
    expect([...r.sheets.keys()].every((k) => k.startsWith('cutting-'))).toBe(true);
    expect(r.doc.sections.map((s) => s.heading).filter((h) => h !== 'Not confirmed' && h !== 'Advice').slice(0, 7)).toEqual(['Summary', 'What is known and what is open', 'Where the project stands', 'Design health', 'What is still open', 'Corrections made', BUILD_PLAN_PARTS.cuts]);
    expect(() => plans(emptyDesign('Empty'))).not.toThrow();
  });

  it('cutting diagrams: every bar and every surface that is cut another way, and none for an empty design', () => {
    const d = sampleDesign('demonstration-home')!;
    d.foundation = { ...starterFoundation(), floor: { treatment: 'replace', sheetWidthIn: 48, sheetLengthIn: 96 } };
    const r = plans(d, ['cuts']);
    const s = r.doc.sections.find((x) => x.heading === 'Cutting diagrams')!;
    expect(s.figures!.length).toBeGreaterThan(0);
    const words = s.figures!.flatMap((f) => r.sheets.get(f.ref)!.prims.flatMap((p) => (p.t === 'text' ? [p.text] : [])));
    for (const w of [/ — ceiling/, / — floor/, /^\d+ ×$/, /sheets/]) expect(words.some((x) => w.test(x)), String(w)).toBe(true);
    // the number of bars is what the heading of its list says
    const total = r.doc.sections.reduce((n, x) => n + Number(/: (\d+) pieces of /.exec(x.heading)?.[1] ?? 0), 0);
    expect(words.reduce((n, x) => n + Number(/^(\d+) ×$/.exec(x)?.[1] ?? 0), 0)).toBe(total);
    expect(plans(emptyDesign('Empty'), ['cuts']).doc.sections.some((x) => x.heading === 'Cutting diagrams')).toBe(false);
  });
  it('a fitting without a number says why, and is never zero', () => {
    const t = plans(sampleDesign('courtyard-ten')!, ['materials']).doc.sections.find((q) => q.heading === 'Fittings and valves')!.table!;
    const how = t.columns.findIndex((c) => c.label === 'How known');
    const n = t.columns.findIndex((c) => c.label === 'Number');
    for (const x of t.rows) expect(x[n] === null ? /^(Not counted|Unknown)/.test(String(x[how])) : Number(x[n]) > 0 && /^(Counted|Estimated)$/.test(String(x[how]))).toBe(true);
    expect(new Set(t.rows.map((x) => String(x[how]).split(/[: ]/)[0]))).toEqual(new Set(['Counted', 'Estimated', 'Not', 'Unknown']));
  });
  it('floor plans show the stairs inside the home', () => {
    const d = sampleDesign('entertainer-two-storey')!;
    const s = planSheet(d, d.levels[0]!.id, {});
    // after the white floors of the containers, or they would hide them
    const lastFloor = s.prims.findLastIndex((p) => p.t === 'poly' && p.fill === '#ffffff' && p.w === 0.5);
    expect(s.prims.findIndex((p) => p.t === 'text' && p.text === 'UP')).toBeGreaterThan(lastFloor);
  });
});

describe('building elevations and sections', () => {
  const words = (s: Sheet, w: string) => s.prims.filter((p) => p.t === 'text' && p.text === w) as Extract<Prim, { t: 'text' }>[];
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s: on the paper, four sides, every outside door and window of the outer walls', (id) => {
    const d = sampleDesign(id)!;
    const marks = openingMarks(d);
    const sheets = laid(d, elevationParts(d, marks));
    const all = [...sheets, ...laid(d, sectionParts(d, detectRooms(d, detectSpaces(d)).rooms))];
    for (const s of all) {
      expect(off(s)).toEqual([]);
      expect(texts(s).filter((t) => /undefined|NaN|Infinity/.test(t))).toEqual([]);
    }
    const drawn = sheets.flatMap(texts);
    for (const v of ['North', 'South', 'East', 'West']) expect(drawn).toContain(`${v} elevation`);
    // named once, unless a container of a storey at its height stands in front of it, however far away
    const base = levelElevationsMm(d);
    const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [{ id: e.id, r: containerRect(e), from: base[d.levels.findIndex((l) => l.id === e.levelId)]!, high: containerDims(e).heightMm }] : []));
    for (const o of Object.values(d.entities)) {
      const host = o.kind === 'opening' && boxes.find((b) => b.id === o.hostId);
      if (o.kind !== 'opening' || !host) continue;
      const { center: c, normal: n } = openingPlacement(o, d.entities[host.id] as never)!;
      const middle = host.from + o.sillMm + o.heightMm / 2;
      const hidden = boxes.some((b) => {
        const beside = Math.abs(n.x) > 0.5 ? c.y > b.r.minY && c.y < b.r.maxY : c.x > b.r.minX && c.x < b.r.maxX;
        const ahead = Math.max((b.r.minX - c.x) * n.x, (b.r.maxX - c.x) * n.x) + Math.max((b.r.minY - c.y) * n.y, (b.r.maxY - c.y) * n.y);
        return b.id !== host.id && beside && ahead > 100 && middle > b.from && middle < b.from + b.high;
      });
      expect(drawn.filter((t) => t === marks.get(o.id)), marks.get(o.id)).toHaveLength(hidden ? 0 : 1);
    }
    expect(sectionCuts(d)).toHaveLength(2);
  });
  it('shows each side as seen from outside: east is on the left of the north side and on the right of the south side', () => {
    const d = structuredClone(sampleDesign('garden-studio')!);
    const box = Object.values(d.entities).find((e) => e.kind === 'container')!;
    if (box.kind !== 'container') throw new Error('no container');
    const [w] = Object.values(d.entities).filter((e) => e.kind === 'opening' && e.hostId === box.id);
    d.entities = { [box.id]: { ...box, cx: 0, cy: 0, rot: 0 } };
    for (const side of ['N', 'S'] as const) d.entities[side] = { ...w!, id: side, side, offsetMm: 1500 } as never;
    const [s] = laid(d, elevationParts(d, new Map([['N', 'WN'], ['S', 'WS']])));
    const mid = words(s!, 'North elevation')[0]!.x;
    const plan = (id: string) => openingPlacement(d.entities[id] as never, box)!.center.x;
    expect(Math.sign(words(s!, 'WN')[0]!.x - mid)).toBe(-Math.sign(plan('N')));
    expect(Math.sign(words(s!, 'WS')[0]!.x - mid)).toBe(Math.sign(plan('S')));
  });
  it('nearer containers cover the openings behind them', () => {
    const d = structuredClone(sampleDesign('garden-studio')!);
    const box = Object.values(d.entities).find((e) => e.kind === 'container')!;
    if (box.kind !== 'container') throw new Error('no container');
    d.entities = { far: { ...box, id: 'far', cx: 0, cy: 0, rot: 0 }, near: { ...box, id: 'near', cx: 0, cy: 9000, rot: 0 } };
    const w = Object.values(sampleDesign('garden-studio')!.entities).find((e) => e.kind === 'opening')!;
    d.entities.w = { ...w, id: 'w', hostId: 'far', side: 'S' } as never;
    const [s] = laid(d, elevationParts(d, new Map([['w', 'W9']])));
    // on the south side the near container is drawn after the door, over it, and the door is not named
    const boxes = s!.prims.filter((p) => p.t === 'poly' && p.fill === STEEL);
    const door = s!.prims.findIndex((p) => p.t === 'poly' && p.fill === CUT);
    expect(door).toBeGreaterThan(-1);
    expect(boxes.some((p) => s!.prims.indexOf(p) > door)).toBe(true);
    expect(words(s!, 'W9')).toEqual([]);
    // with nothing in front of it, it is
    delete d.entities.near;
    expect(words(laid(d, elevationParts(d, new Map([['w', 'W9']])))[0]!, 'W9')).toHaveLength(1);
  });
  it('cuts through both storeys, and dimensions only the storeys it cuts', () => {
    const d = wizardDesign({ layout: 'u', storeys: 2, bedrooms: 4, bathrooms: 3 });
    for (const c of sectionCuts(d)) {
      const through = Object.values(d.entities).filter((e) => e.kind === 'container' && ((r) => (c.axis === 'x' ? r.minX < c.at && r.maxX > c.at : r.minY < c.at && r.maxY > c.at))(containerRect(e as never)));
      expect(new Set(through.map((e) => (e as { levelId: string }).levelId)).size, c.mark).toBe(2);
    }
  });
  it('a pitched roof is highest at its ridge and nothing at its eaves', () => {
    expect(gableAt(0, 8000, 4000)).toBe(2000);
    expect(gableAt(0, 8000, 2000)).toBe(1000);
    expect(gableAt(0, 8000, 0)).toBe(0);
  });
});

describe('plumbing plan', () => {
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s: every wet fixture is reached by each pipe it needs', (id) => {
    const d = sampleDesign(id)!;
    const w = plumbingPlan(d);
    for (const f of w.fixtures) {
      const near = (sys: string) => w.runs.some((r) => r.levelId === f.levelId && r.system === sys && r.pts.some((p) => Math.hypot(p.x - f.at.x, p.y - f.at.y) < 400)) || w.runs.some((r) => r.levelId === f.levelId && r.system === sys && touches(r.pts, f.at));
      if (f.cold) expect(near('cold'), `${f.mark} ${f.label} cold`).toBe(true);
      if (f.hot && f.type !== 'waterHeater') expect(near('hot'), `${f.mark} ${f.label} hot`).toBe(true);
      // a dishwasher empties into the sink on its floor, which has the drain
      const bySink = f.type === 'dishwasher' && w.fixtures.some((x) => x.levelId === f.levelId && x.type === 'sink');
      if (f.drainIn && !bySink) expect(near('drain'), `${f.mark} ${f.label} drain`).toBe(true);
    }
    for (const p of w.pipe) expect(p.lengthMm).toBeGreaterThan(0);
    // a toilet has its flange, every other drain but the dishwasher's a trap
    const sum = (kind: string) => w.fittings.filter((f) => f.kind === kind).reduce((n, f) => n + f.qty, 0);
    expect(sum('closetFlange')).toBe(w.fixtures.filter((f) => f.type === 'toilet').length);
    expect(sum('trap')).toBe(w.fixtures.filter((f) => f.drainIn && f.type !== 'toilet' && f.type !== 'dishwasher').length + w.fixtures.filter((f) => f.type === 'vanityDouble').length);
    // every run but the first of its floor and system branches off with a tee
    expect(sum('tee')).toBeLessThan(Math.max(1, w.runs.length));
    expect(sum('elbow')).toBeGreaterThanOrEqual(w.runs.length);
    expect(new Set(w.fixtures.map((f) => f.mark)).size).toBe(w.fixtures.length);
  });
  it('hot pipe is listed with as much insulation as there is pipe, drains with none', () => {
    const d = sampleDesign('two-bedroom')!;
    for (const [part, heading] of [['materials', 'Pipe'], ['plumbing', 'Pipe lengths']] as const) {
      const rows = plans(d, [part]).doc.sections.find((q) => q.heading === heading)!.table!.rows;
      const hot = rows.filter((r) => /hot/i.test(String(r[0])));
      expect(hot.length).toBeGreaterThan(0);
      for (const r of hot) expect(String(r[3])).toContain(String(r[2]));
      for (const r of rows.filter((q) => /drain/i.test(String(q[0])))) expect(r[3]).toBe('-');
    }
  });
  it('the list of materials and the plumbing part count the same fittings, and neither says they are not counted', () => {
    const d = sampleDesign('courtyard-ten')!;
    const make = (part: 'materials' | 'plumbing') => buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: [part] }).doc.sections;
    const table = (part: 'materials' | 'plumbing') => make(part).find((q) => q.heading === 'Fittings and valves')!.table!.rows;
    expect(table('materials').length).toBeGreaterThan(3);
    expect(table('materials')).toEqual(table('plumbing'));
    expect(JSON.stringify(make('materials'))).not.toMatch(/Fittings[^.]*not counted/);
  });
  it('is the same each time, and empty without fixtures', () => {
    expect(plumbingPlan(sampleDesign('spa-retreat')!)).toEqual(plumbingPlan(sampleDesign('spa-retreat')!));
    expect(plumbingPlan(emptyDesign('Empty')).fixtures).toEqual([]);
  });
});

function touches(pts: readonly { x: number; y: number }[], at: { x: number; y: number }) {
  return pts.some((b, i) => {
    if (!i) return false;
    const a = pts[i - 1]!;
    const x = Math.max(Math.min(a.x, b.x), Math.min(Math.max(a.x, b.x), at.x));
    const y = Math.max(Math.min(a.y, b.y), Math.min(Math.max(a.y, b.y), at.y));
    return Math.hypot(x - at.x, y - at.y) < 400;
  });
}

describe('the summary and the sets for one reader', () => {
  const d = finishHome(sampleDesign('courtyard-six')!).design;
  it('the summary says what the home is, what it costs and what is open', () => {
    const rows = new Map(plans(d).doc.sections[0]!.table!.rows.map((r) => [r[0], String(r[1])]));
    expect(rows.get('Design')).toContain('6 containers');
    expect(rows.get('Bedrooms')).toMatch(/^\d+: /);
    expect(rows.get('Bathrooms')).toMatch(/^\d+ (full|half)[^:]*: /);
    expect(rows.get('Finished floor')).toContain('sq ft');
    expect(rows.get('Outside')).toContain('courtyard');
    expect(rows.get('Estimated cost')).toMatch(/not a quote.*Not in it: /);
    for (const k of ['Critical and unresolved', 'For the owner to decide', 'The program can correct', 'For professionals to review', 'Changed by corrections']) expect(rows.get(k), k).toBeTruthy();
    // a set without costs does not give them away on its first page
    expect(JSON.stringify(plans(d, ['plans']).doc.sections[0])).not.toContain('$');
  });
  it('notes are not listed as open points', () => {
    const s = plans(d).doc.sections;
    expect(s.find((x) => x.heading === 'What is still open')!.table!.rows.some((r) => r[1] === 'Information')).toBe(false);
  });
  it('every set names parts that exist; the full one has them all', () => {
    for (const p of Object.values(BUILD_PLAN_PROFILES)) for (const x of p.parts) expect([...Object.keys(BUILD_PLAN_PARTS), ...Object.keys(EXTRA_PLAN_PARTS)]).toContain(x);
    expect(BUILD_PLAN_PROFILES.full!.parts).toHaveLength(Object.keys(BUILD_PLAN_PARTS).length);
  });
});

describe('cables on the electrical plan', () => {
  const dashes = (d: Design) => [...buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, parts: ['electrical'] }).sheets]
    .filter(([k]) => /^electrical-\d+$/.test(k)).map(([, x]) => x.prims.filter((q) => q.t === 'poly' && q.stroke === '#55657d' && q.pts.length === 2));
  it('every stretch once, square to the walls, and named beside the plan; none without devices', () => {
    const d = withElectrical(sampleDesign('two-bedroom')!);
    const [lines] = dashes(d);
    const ends = lines!.map((q) => (q.t === 'poly' ? q.pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).sort().join(' ') : ''));
    const want = new Set(wiringRuns(d).flatMap((w) => w.pts.slice(1).map((b, i) => [w.pts[i]!, b].map((q) => `${Math.round(q.x)},${Math.round(q.y)}`).sort().join(' '))));
    // the sample line of the key is one more
    expect(lines!.length).toBeGreaterThanOrEqual(want.size);
    // a stretch is in pieces where a number stands on it: together no longer than what there is, and hardly shorter
    const { ratio } = [...plans(d, ['electrical']).sheets.values()].find((q) => q.number === 'E-101')!.scale;
    const total = [...want].reduce((n, w) => { const [a, b] = w.split(' ').map((q) => q.split(',').map(Number)); return n + Math.hypot(a![0]! - b![0]!, a![1]! - b![1]!); }, 0);
    const drawn = lines!.reduce((n, q) => n + (q.t === 'poly' ? Math.hypot(q.pts[0]!.x - q.pts[1]!.x, q.pts[0]!.y - q.pts[1]!.y) : 0), 0) * ratio;
    expect(drawn).toBeLessThan(total + 20 * ratio);
    expect(drawn).toBeGreaterThan(total * 0.85);
    expect(new Set(ends).size).toBe(ends.length);
    for (const q of lines!) if (q.t === 'poly') expect(Math.min(Math.abs(q.pts[0]!.x - q.pts[1]!.x), Math.abs(q.pts[0]!.y - q.pts[1]!.y))).toBeLessThan(0.01);
    expect(dashes(sampleDesign('two-bedroom')!).flat()).toEqual([]);
  });
});

it('a floor plan has a key to what is on it, and to nothing else', () => {
  const key = (id: string, no: string) => texts([...plans(sampleDesign(id)!, ['plans', 'elevations']).sheets.values()].find((s) => s.number === no)!);
  const one = key('garden-studio', 'A-101');
  expect(one).toContain('Steel wall');
  expect(one).toContain('D doors, W windows: in the schedules');
  expect(one).not.toContain('Steel wall taken out');
  expect(one).not.toContain('Containers below');
  expect(key('l-shaped', 'A-101')).toContain('Steel wall taken out');
  expect(key('courtyard-ten', 'A-102')).toContain('Containers below');
});

it('fixtures on the floor plan have the marks of the plumbing plan, once each, when that plan is in the set', () => {
  for (const id of ['garden-studio', 'courtyard-six']) {
    const d = sampleDesign(id)!;
    const sheet = (parts: Parameters<typeof plans>[1], no: string) => texts([...plans(d, parts).sheets.values()].find((s) => s.number === no)!);
    const on = sheet(['plans', 'plumbing'], 'A-101').flatMap((t) => /\bP\d+$/.exec(t)?.[0] ?? []).sort();
    expect(on.length, id).toBeGreaterThan(3);
    expect(new Set(on).size).toBe(on.length);
    // a tankless heater is a device, drawn on the plumbing plan only
    const there = new Set(sheet(['plans', 'plumbing'], 'P-101').filter((t) => /^P\d+$/.test(t)));
    for (const m of on) expect(there.has(m), m).toBe(true);
    const furniture = new Set(plumbingPlan(d).fixtures.filter((f) => d.entities[f.id]?.kind === 'furniture').map((f) => f.mark));
    expect(new Set(on), id).toEqual(furniture);
    expect(sheet(['plans'], 'A-101').some((t) => /\bP\d+$/.test(t))).toBe(false);
  }
});
