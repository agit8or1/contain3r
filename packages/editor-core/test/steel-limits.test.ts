/** Limits for the steel from an engineer or maker (directive of 2026-12-31, section 2). */
import { describe, expect, it } from 'vitest';
import { emptyDesign, parseDesignFile, sampleDesign, serializeDesignV4, type Design, type SteelLimits } from '@contain3r/model/v4';
import { steelLimitBreaks } from '@contain3r/engine';
import { findings } from '@contain3r/reports';
import { wallCuts } from '../../reports/src/checks/structure.js';
import { EditorStore, setSteelLimits } from '../src/index.js';

const home = (limits?: Partial<SteelLimits>, id = 'two-bedroom'): Design => ({ ...sampleDesign(id)!, ...(limits ? { steelLimits: { source: 'S-101', ...limits } } : {}) });
const kinds = (d: Design) => new Set(steelLimitBreaks(d).map((b) => b.limit));
const mine = (d: Design) => findings(d).filter((x) => x.rule === 'structure.limits');

describe('limits for the steel', () => {
  it('the program has none of its own, and takes none without a source', () => {
    expect(steelLimitBreaks(home())).toEqual([]);
    expect(steelLimitBreaks(home({}))).toEqual([]);
    expect(mine(home())).toEqual([]);
    const s = new EditorStore(home());
    expect(s.execute(setSteelLimits({ source: ' ', postMm: 300 })).ok).toBe(false);
    expect(s.execute(setSteelLimits({ source: 'S-101', postMm: -1 })).ok).toBe(false);
    expect(s.doc.steelLimits).toBeUndefined();
  });
  it('measures the same as the steel check, wall by wall, on either side of each limit', () => {
    for (const id of ['two-bedroom', 'courtyard', 'pinwheel-eight']) {
      const walls = wallCuts(home(undefined, id));
      const least = Math.min(...walls.map((w) => w.postMm));
      const top = Math.min(...walls.map((w) => w.headMm));
      const wide = Math.max(...walls.map((w) => w.widestMm));
      const whole = Math.min(...walls.filter((w) => w.long).map((w) => w.wholeMm));
      if (least > 5) expect(kinds(home({ postMm: least - 2 }, id)).size, id).toBe(0);
      expect(kinds(home({ postMm: least + 5 }, id)), id).toEqual(new Set(['postMm']));
      if (top > 5) expect(kinds(home({ topMm: top - 2 }, id)).size, id).toBe(0);
      expect(kinds(home({ topMm: top + 5 }, id)), id).toEqual(new Set(['topMm']));
      expect(kinds(home({ widestMm: wide + 2 }, id)).size, id).toBe(0);
      expect(kinds(home({ widestMm: wide - 5 }, id)), id).toEqual(new Set(['widestMm']));
      if (whole > 5) expect(kinds(home({ wholeMm: whole - 2 }, id)).size, id).toBe(0);
      expect(kinds(home({ wholeMm: whole + 5 }, id)), id).toEqual(new Set(['wholeMm']));
    }
  });
  it('a container that is to stay uncut is named once with its openings; one without cuts, or gone, is not', () => {
    const cut = wallCuts(home())[0]!.containerId;
    const b = steelLimitBreaks(home({ uncut: [cut, 'gone'] }));
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ limit: 'uncut', containerId: cut });
    expect(b[0]!.ids.length).toBeGreaterThan(0);
    const empty = emptyDesign();
    empty.entities.a = { id: 'a', levelId: empty.levels[0]!.id, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    expect(steelLimitBreaks({ ...empty, steelLimits: { source: 'S-101', uncut: ['a'], postMm: 500, wholeMm: 9000 } })).toEqual([]);
  });
  it('the checks say it as a warning, with whose limit it is', () => {
    const xs = mine(home({ widestMm: 100 }));
    expect(xs.length).toBe(steelLimitBreaks(home({ widestMm: 100 })).length);
    for (const x of xs) expect(x).toMatchObject({ severity: 'warning', text: expect.stringContaining('S-101') });
  });
  it('is kept in the file and undone; without a source it is left out and named', () => {
    const s = new EditorStore(home());
    const limits = { source: 'Engineer, S-101', postMm: 610, uncut: ['x'] };
    expect(s.execute(setSteelLimits(limits)).ok).toBe(true);
    const back = parseDesignFile(serializeDesignV4(s.doc));
    expect(back.ok && back.design.steelLimits).toEqual(limits);
    const file = JSON.parse(serializeDesignV4(s.doc));
    (file.design ?? file).steelLimits = { postMm: 610 };
    const r = parseDesignFile(JSON.stringify(file));
    expect(r.ok && r.design.steelLimits).toBeUndefined();
    expect(JSON.stringify(r)).toContain('steelLimits.source');
    s.undo();
    expect(s.doc.steelLimits).toBeUndefined();
  });
});
