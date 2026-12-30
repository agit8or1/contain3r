/** Owner's brief 2026-12-30, section 1: what touches the container besides the layers of its lining. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, starterRoofing, starterWeatherproofing, validateDesign, type Design, type RoofingDesign } from '@contain3r/model/v4';
import { shellOthers, shellOverall } from '../src/index.js';

const box = (): Design => {
  const d = emptyDesign();
  d.entities.a = { id: 'a', levelId: d.levels[0]!.id, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  return d;
};
const roofed = (more: Partial<RoofingDesign>): Design => ({ ...box(), roofing: { ...starterRoofing(), ...more } });
const one = (d: Design, id: string) => shellOthers(d).find((x) => x.id === id);

describe('what else touches the container', () => {
  it('nothing without a container, and nothing for an empty one', () => {
    expect(shellOthers(emptyDesign())).toEqual([]);
    expect(shellOthers(box())).toEqual([]);
  });
  it('a covering fastened with only the container roof under it fails; with a deck it is open; never verified by itself', () => {
    expect(one(roofed({}), 'roof.covering')!.state).toBe('failed');
    expect(shellOverall(roofed({}))).toBe('failed');
    expect(one(roofed({ deck: { enabled: true } }), 'roof.covering')!.state).toBe('unverified');
    expect(one(roofed({ system: 'standing-seam' }), 'roof.covering')!.state).toBe('failed');
    expect(one(roofed({ membrane: { attachment: 'ballasted' } }), 'roof.covering')!.state).toBe('unverified');
    expect(one(roofed({ system: 'container-upgrade' }), 'roof.covering')).toBeUndefined();
  });
  it('glue holds a roof only by a document that is named', () => {
    const glued = (uplift?: RoofingDesign['uplift']) => one(roofed({ membrane: { attachment: 'adhered' }, ...(uplift ? { uplift } : {}) }), 'roof.covering')!.state;
    expect(glued()).toBe('unverified');
    expect(glued({ documented: true })).toBe('unverified');
    expect(glued({ documented: true, reference: 'S-601' })).toBe('verified');
  });
  it('a hole for a pipe fails until its record is complete, survives saving, and none is added by itself', () => {
    const d = box();
    d.entities.t = { id: 't', kind: 'furniture', type: 'toilet', levelId: d.levels[0]!.id, cx: 0, cy: 0, rot: 0 };
    expect(one(d, 'penetration.plumbing')).toMatchObject({ state: 'unverified', ids: ['t'] });
    expect(d.weatherproofing).toBeUndefined();
    const hole = { id: 'p', kind: 'plumbing' as const, count: 1, boot: false };
    d.weatherproofing = { ...starterWeatherproofing(), penetrations: { p: hole } };
    expect(one(d, 'penetration.plumbing')).toBeUndefined();
    expect(one(d, 'penetration.p')!.text).toMatch(/lacks which container it is in, why it is needed, how it is sealed, protection against corrosion, a review/);
    d.weatherproofing.penetrations.p = { ...hole, boot: true, containerId: 'a', reason: 'drain', corrosion: 'primed edge', reviewedBy: 'J. Doe' };
    expect(one(d, 'penetration.p')!.state).toBe('verified');
    const back = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(JSON.stringify(back)).toContain('primed edge');
  });
  it('what hangs at a container is open until its backing is documented', () => {
    const d = box();
    d.entities.h = { id: 'h', kind: 'device', type: 'miniSplit', levelId: d.levels[0]!.id, cx: 0, cy: -1130, rot: 180, heightMm: 2134 };
    const row = () => shellOthers(d).find((x) => x.area === 'hung')!;
    expect(row()).toMatchObject({ state: 'unverified', ids: ['h'] });
    d.backing = { h: 'S-502' };
    expect(row().state).toBe('verified');
  });
});
