/** The home and the size of the people in it (directive 2026-12-27 part 2, sections 29.1 to 29.5). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, type Body, type Design, type FurnitureEntity, type OpeningEntity, type OutdoorEntity } from '@contain3r/model/v4';
import { EditorStore, setBody } from '@contain3r/editor-core';
import { corrections, finishHome } from '../src/index.js';
import { findings } from '../src/checks/findings.js';

const home = finishHome(sampleDesign('two-bedroom', new Date(0))!).design;
const as = (body: Body | undefined, f: (d: Design) => void = () => {}): Design => { const d = structuredClone(home); if (body) d.body = body; f(d); return d; };
const mine = (d: Design) => findings(d).filter((x) => x.rule.startsWith('body.'));
const inside = (d: Design) => Object.values(d.entities).find((e): e is OpeningEntity => e.kind === 'opening' && e.type === 'door' && d.entities[e.hostId ?? '']?.kind === 'wall')!;

describe('the size of the people', () => {
  it('not entered: nothing is said; a person of usual size fits', () => {
    expect(mine(as(undefined))).toEqual([]);
    expect(mine(as({ tallMm: 1750, shoulderMm: 480 })).filter((x) => x.severity === 'warning')).toEqual([]);
  });
  it('a tall person: doors, ceiling and bed, with the measure', () => {
    const x = mine(as({ tallMm: 2100 }));
    expect(x.find((q) => q.rule === 'body.door-head')!.measured).toMatchObject({ requiredMm: 2150 });
    expect(x.some((q) => q.rule === 'body.bed-length' && q.severity === 'info')).toBe(true);
    expect(mine(as({ tallMm: 2400 }, (d) => { for (const e of Object.values(d.entities)) if (e.kind === 'container') e.spec = '40std'; })).some((q) => q.rule === 'body.ceiling')).toBe(true);
  });
  it('stairs without headroom, in a home with two floors', () => {
    // a deck over an outside stair
    const d = sampleDesign('stacked-duplex', new Date(0))!;
    const s = Object.values(d.entities).find((e) => e.kind === 'outdoor' && /^stairs/.test(e.type)) as OutdoorEntity;
    d.entities.over = { ...s, id: 'over', type: 'deck', levelId: d.levels[1]!.id, rot: 0, widthMm: 8000, depthMm: 8000 };
    d.body = { tallMm: 1950 };
    expect(mine(d).map((q) => q.rule)).toContain('body.stair-head');
  });
  it('a wide person at a narrow door: a wider one is proposed and ends it', () => {
    const d = as({ shoulderMm: 560 }, (q) => { inside(q).widthMm = 660; });
    const list = findings(d);
    const x = list.find((q) => q.rule === 'body.door')!;
    expect(x.measured!.requiredMm).toBe(660);
    const p = corrections(d, x, {}, list).proposals[0]!;
    expect(p.asks).toBe(true);
    expect(findings(p.next).some((q) => q.id === x.id)).toBe(false);
  });
  it('a bed for two pushed to the wall is found only when both sides are asked for', () => {
    const push = (q: Design) => { const b = Object.values(q.entities).find((e): e is FurnitureEntity => e.kind === 'furniture' && /^bed(Queen|King|Double|Full)/.test(e.type))!; if (b.rot % 180) b.cy -= 1500; else b.cx -= 1500; };
    expect(mine(as({ bothSides: true }, push)).map((q) => q.rule)).toContain('body.bed-sides');
    expect(mine(as(undefined, push))).toEqual([]);
  });
  it('is kept in the file; nonsense is left out and named; undo brings it back', () => {
    const r = validateDesign(JSON.parse(JSON.stringify(as({ tallMm: 1900, bothSides: true }))));
    expect(r.ok && r.design.body).toEqual({ tallMm: 1900, bothSides: true });
    const bad = validateDesign({ ...JSON.parse(JSON.stringify(home)), body: { tallMm: 99999, x: 1 } });
    expect(bad.ok && bad.design.body).toBeFalsy();
    const s = new EditorStore(structuredClone(home));
    s.execute(setBody({ tallMm: 1900 }));
    expect(s.getSnapshot().doc.body).toEqual({ tallMm: 1900 });
    s.undo();
    expect(s.getSnapshot().doc.body).toBeUndefined();
    expect(() => { if (!s.execute(setBody({ tallMm: 10 })).ok) throw new Error('refused'); }).toThrow();
  });
});
