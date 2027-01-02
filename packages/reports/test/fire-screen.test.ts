/** Fire and life safety by subject (cost directive, section 55). */
import { describe, expect, it } from 'vitest';
import { ENERGY_USES, SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';
import { finishHome, fireScreen } from '../src/index.js';

const home = (id = 'two-bedroom'): Design => structuredClone(sampleDesign(id, new Date(0))!);
const item = (d: Design, id: string) => fireScreen(d).find((x) => x.id === id)!;
const without = (d: Design, gone: (e: Design['entities'][string]) => boolean): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !gone(e))) });
describe('fire and life safety', () => {
  it('has the same subjects for every sample, each with a reason where one is given', () => {
    const ids = fireScreen(home()).map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(17);
    for (const s of SAMPLE_DESIGNS) {
      const d = home(s.id);
      const xs = fireScreen(d);
      expect(xs.map((x) => x.id), s.id).toEqual(ids);
      for (const x of xs) {
        if (x.state === 'look') expect(x.found.length, `${s.id} ${x.id}`).toBeGreaterThan(0);
        if (x.state === 'open') expect(x.missing.length, `${s.id} ${x.id}`).toBeGreaterThan(0);
        if (x.state === 'seen') expect(x.missing, `${s.id} ${x.id}`).toEqual([]);
        for (const id of x.ids) expect(d.entities[id], `${s.id} ${x.id}`).toBeTruthy();
      }
      expect(JSON.stringify(xs)).not.toMatch(/undefined|NaN|complies|approved/);
    }
  });
  it('a bedroom without a window is looked at first', () => {
    const d = home();
    const bed = designFacts(d).rooms.find((r) => r.sleeps)!;
    const ids = new Set(bed.openings.filter((o) => o.outside).map((o) => o.o.id));
    expect(item(without(d, (e) => ids.has(e.id)), 'escape')).toMatchObject({ state: 'look' });
    expect(item(without(d, (e) => ids.has(e.id)), 'escape').found.join()).toContain(bed.name);
  });
  it('a drawn size is never taken for the clear opening', () => {
    expect(item(home(), 'escape').missing.join()).toMatch(/data sheet/);
  });
  it('alarms: missing information without any, looked at when one is taken from a bedroom', () => {
    const d = finishHome(home(), { electrical: true, hvac: false, space: false }).design;
    expect(item(without(d, (e) => e.kind === 'device'), 'smoke').state).toBe('open');
    const bed = designFacts(d).rooms.find((r) => r.sleeps && r.devices.some((e) => e.type === 'smokeAlarm'))!;
    const gone = new Set(bed.devices.filter((e) => e.type === 'smokeAlarm').map((e) => e.id));
    expect(item(without(d, (e) => gone.has(e.id)), 'smoke').state).toBe('look');
  });
  it('gas asks for air, fumes and distances; all electric asks for nothing', () => {
    const d = home();
    const set = (k: 'gas' | 'electric'): Design => ({ ...d, energy: Object.fromEntries(Object.keys(ENERGY_USES).map((u) => [u, k])) as never });
    expect(item(set('gas'), 'fuel').missing.join()).toMatch(/fumes/);
    expect(item(set('electric'), 'fuel').state).toBe('none');
  });
});
