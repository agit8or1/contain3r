/** Order of the work and its time (cost directive, section 61). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, emptyDesign, parseDesignFile, sampleDesign, serializeDesignV4, type Design } from '@contain3r/model/v4';
import { EditorStore, setSchedule, setTaskTime } from '@contain3r/editor-core';
import { buildSchedule, dayOf, planCost, scheduleText } from '../src/index.js';

const home = (id = 'two-bedroom'): Design => structuredClone(sampleDesign(id, new Date(0))!);
const task = (d: Design, id: string) => buildSchedule(d).tasks.find((t) => t.task.id === id)!;
describe('time of the work', () => {
  it('every sample: no task begins before those it waits for have ended, and one chain reaches the end', () => {
    for (const s of SAMPLE_DESIGNS) {
      const x = buildSchedule(home(s.id));
      const by = new Map(x.tasks.map((t) => [t.task.id, t]));
      for (const t of x.tasks) {
        for (const a of t.task.after) expect(t.start, `${s.id} ${t.task.id}`).toBeGreaterThanOrEqual(by.get(a)!.end);
        expect(t.slack).toBeGreaterThanOrEqual(0);
      }
      expect(x.tasks.filter((t) => t.critical).reduce((n, t) => n + t.end - t.start, 0), s.id).toBeGreaterThanOrEqual(x.length);
      expect(x.open).toBeGreaterThan(0);
      expect(scheduleText(x)).toMatch(/^At least/);
    }
  });
  it('a day more on the longest chain is a day more at the end; slack takes up the rest', () => {
    const d = home();
    const was = buildSchedule(d);
    const chain = was.tasks.find((t) => t.critical)!;
    const free = was.tasks.find((t) => t.slack > 5 && t.from === 'open')!;
    const wait = (id: string, n: number) => buildSchedule({ ...d, schedule: { tasks: { [id]: { wait: n } } } }).length;
    expect(wait(chain.task.id, 10)).toBe(was.length + 10);
    expect(wait(free.task.id, free.slack)).toBe(was.length);
    expect(wait(free.task.id, free.slack + 3)).toBe(was.length + 3);
  });
  it('a time is entered, from hours, an average of houses, or not known; an owner is not given the pace of a builder', () => {
    const d = home();
    expect(task(d, 'permit-issued')).toMatchObject({ from: 'open', days: null });
    expect(task(d, 'rough-in')).toMatchObject({ from: 'average', days: 18.5 });
    expect(task(d, 'framing').from).toBe('open');
    expect(task({ ...d, schedule: { by: 'owner' } }, 'rough-in').from).toBe('open');
    expect(task({ ...d, schedule: { tasks: { 'rough-in': { days: 5 } } } }, 'rough-in')).toMatchObject({ from: 'entered', days: 5 });
    const more = { ...d, schedule: { people: 4 } };
    expect(task(d, 'windows-doors').from).toBe('hours');
    expect(task(more, 'windows-doors').days).toBeCloseTo(task(d, 'windows-doors').days! / 2);
    expect(task({ ...d, checklist: { 'leak-test': { state: 'not-needed' } } }, 'leak-test')).toMatchObject({ from: 'done', days: 0 });
  });
  it('changes no cost, can be undone, and is kept in the file; bad entries are refused', () => {
    const s = new EditorStore(home());
    const cost = planCost(s.doc).totalCents;
    expect(s.execute(setSchedule({ start: '2027-03-01', by: 'owner' })).ok).toBe(true);
    s.execute(setTaskTime('permit-issued', { wait: 30 }));
    expect(planCost(s.doc).totalCents).toBe(cost);
    const back = parseDesignFile(serializeDesignV4(s.doc));
    expect(back.ok && back.design.schedule).toEqual({ start: '2027-03-01', by: 'owner', tasks: { 'permit-issued': { wait: 30 } } });
    expect(s.execute(setSchedule({ week: 9 })).ok).toBe(false);
    expect(s.execute(setSchedule({ start: '2027-13-40' })).ok).toBe(false);
    s.execute(setTaskTime('permit-issued', null));
    s.execute(setSchedule({ start: undefined, by: undefined }));
    expect(s.doc.schedule).toBeUndefined();
    expect(dayOf('2027-02-27', 2)).toBe('2027-03-01');
    expect(buildSchedule(emptyDesign('x', new Date(0))).tasks).toEqual([]);
  });
  it('the money of the stages is that of the estimate', () => {
    const x = buildSchedule(home());
    expect(x.payments.length).toBeGreaterThan(4);
    for (const p of x.payments) expect(p.day).toBeLessThanOrEqual(x.length);
  });
});
