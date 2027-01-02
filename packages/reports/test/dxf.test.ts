/** The plans as a DXF drawing (cost directive, section 74). */
import { describe, expect, it } from 'vitest';
import { emptyDesign, sampleDesign, type Design } from '@contain3r/model/v4';
import { containerRect } from '@contain3r/geometry';
import { DXF_LAYERS, plansDxf } from '@contain3r/render2d';
import { planLabels } from '@contain3r/engine';

const pairs = (s: string) => { const l = s.split('\r\n'); const out: [number, string][] = []; for (let i = 0; i + 1 < l.length; i += 2) out.push([Number(l[i]), l[i + 1]!]); return out; };
const entities = (s: string) => {
  const p = pairs(s);
  const from = p.findIndex(([c, v]) => c === 2 && v === 'ENTITIES') + 1;
  const out: { type: string; layer: string; id?: string; pts: [number, number][]; text?: string }[] = [];
  for (const [c, v] of p.slice(from)) {
    if (c === 0) { if (v === 'ENDSEC') break; if (v !== 'VERTEX' && v !== 'SEQEND') out.push({ type: v, layer: '', pts: [] }); continue; }
    const e = out[out.length - 1]!;
    if (c === 8) e.layer = v;
    if (c === 1) e.text = v;
    if (c === 1000) e.id = v;
    if (c === 10) e.pts.push([Number(v), 0]);
    if (c === 20) e.pts[e.pts.length - 1]![1] = Number(v);
  }
  return out;
};
describe('plans as DXF', () => {
  const d = sampleDesign('townhouse', new Date(0))!;
  const s = plansDxf(d, planLabels(d), 'test');
  it('the steel of every container at true size, north up, on the layer of its storey', () => {
    for (const c of Object.values(d.entities)) {
      if (c.kind !== 'container') continue;
      const e = entities(s).find((x) => x.id === c.id && x.layer.endsWith('-STEEL'))!;
      expect(e.layer).toBe(`L${d.levels.findIndex((l) => l.id === c.levelId) + 1}-STEEL`);
      const pts = e.pts.slice(1); // the first is the polyline's own
      const r = containerRect(c);
      expect([Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))].map(Math.round)).toEqual([r.minX, r.maxX, -r.maxY, -r.minY].map(Math.round));
    }
  });
  it('every layer used is declared, every part is there, room names are as in the plans', () => {
    const layers = new Set(pairs(s).flatMap(([c, v], i, a) => (c === 0 && v === 'LAYER' ? [a[i + 1]![1]] : [])));
    for (const e of entities(s)) expect(layers.has(e.layer), e.layer).toBe(true);
    expect(layers.size).toBe(1 + d.levels.length * Object.keys(DXF_LAYERS).length);
    const ids = new Set(entities(s).map((e) => e.id));
    for (const e of Object.values(d.entities)) expect(ids.has(e.id), `${e.kind} ${e.id}`).toBe(true);
    const texts = entities(s).filter((e) => e.layer.endsWith('-ROOMS')).map((e) => e.text);
    for (const l of planLabels(d)) expect(texts).toContain(l.lines[0]);
  });
  it('a name cannot break the file, and nothing but ASCII is in it', () => {
    const x: Design = { ...d, name: 'a', entities: Object.fromEntries(Object.entries(d.entities).map(([k, e]) => [k, e.kind === 'container' ? { ...e, label: 'Küche\r\n0\r\nEOF ✓ 3 × 4' } : e])) as Design['entities'] };
    const t = plansDxf(x, null, 'test');
    expect(t).toMatch(/^[\x20-\x7e\r\n]*$/);
    expect(t.match(/\r\nEOF\r\n/g)).toHaveLength(1);
    expect(pairs(t).every(([c]) => Number.isInteger(c))).toBe(true);
  });
  it('an empty design makes an empty drawing', () => {
    expect(entities(plansDxf(emptyDesign('x', new Date(0)), null))).toEqual([]);
  });
});
