/** Machines to service and replace (directive of 2027-01-01, section 41). */
import { expect, it } from 'vitest';
import { computeTakeoffV2, withElectrical, withHvac } from '@contain3r/engine';
import { SAMPLE_DESIGNS, sampleDesign, type FurnitureEntity } from '@contain3r/model/v4';
import { buildPlans, servicePlaces } from '../src/index.js';

const home = (id: string) => withHvac(withElectrical(sampleDesign(id, new Date(0))!));
it('each machine once, in every sample, with its place and what is left to settle', () => {
  for (const s of SAMPLE_DESIGNS) {
    const d = s.build();
    const list = servicePlaces(d);
    const machines = Object.values(d.entities).filter((e) => (e.kind === 'furniture' && ['waterHeater', 'hvac', 'washer', 'dryer'].includes(e.type)) || (e.kind === 'device' && ['tanklessHeater', 'heatPump'].includes(e.type)));
    expect(list.map((x) => x.id).sort(), s.id).toEqual(machines.map((e) => e.id).sort());
    for (const x of list) expect(x.place, `${s.id} ${x.label}`).not.toBe('');
  }
});
it('something in front of a washer is named, and it is gone when that is', () => {
  const d = home('pinwheel-eight');
  const washer = servicePlaces(d).find((x) => x.label === 'Washer')!;
  expect(washer.blockedBy).toEqual([]);
  const e = d.entities[washer.id] as FurnitureEntity;
  const zone = 700;
  const front = { 0: [0, -zone], 90: [zone, 0], 180: [0, zone], 270: [-zone, 0] }[e.rot]!;
  const shelf = { ...e, id: 'shelf', type: 'bookshelf', cx: e.cx + front[0]!, cy: e.cy + front[1]! } as FurnitureEntity;
  expect(servicePlaces({ ...d, entities: { ...d.entities, shelf } }).find((x) => x.id === e.id)!.blockedBy).toEqual(['Bookshelf']);
});
it('the plans print the table', () => {
  const d = home('pinwheel-eight');
  const doc = buildPlans({ project: { name: 'x', revision: 1, appVersion: 'test' }, at: new Date('2027-01-01'), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['electrical'] }).doc;
  const t = doc.sections.find((x) => x.heading === 'Machines to service and replace')!;
  expect(t.table!.rows).toHaveLength(servicePlaces(d).length);
  if (process.env.SHOW) console.log(t.paragraphs!.join('\n'), `\n${t.table!.rows.map((r) => r.join(' | ')).join('\n')}`);
});
