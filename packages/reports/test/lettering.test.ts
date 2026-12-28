/** Lettering on the drawings: nothing over anything else, nothing off its sheet, on every sheet size. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2, withElectrical } from '@contain3r/engine';
import { PAPER, lineKey, textBox, type Sheet } from '@contain3r/render2d';
import { buildPlans } from '../src/buildplans.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const sheets = (d: Design, paper?: string) =>
  buildPlans({ project: { name: d.name, revision: 12, appVersion: '1.0.0', build: 'Build 82, 0b94999' }, at: new Date('2026-12-28'), doc: d, takeoff: computeTakeoffV2(d), rooms: detectRooms(d, detectSpaces(d)).rooms, parts: ['plans', 'elevations', 'electrical', 'plumbing', 'hvac'], ...(paper ? { paper } : {}) }).sheets;

function faults(ref: string, s: Sheet): string[] {
  const out: string[] = [];
  const t = s.prims.flatMap((p) => (p.t === 'text' && p.text.trim() ? [{ s: p.text, b: textBox(p) }] : []));
  t.forEach((a, i) => {
    if (a.b.minX < 10 || a.b.maxX > s.widthMm - 10 || a.b.minY < 10 || a.b.maxY > s.heightMm - 10) out.push(`${ref}: “${a.s}” leaves the sheet`);
    for (const c of t.slice(0, i)) {
      const w = Math.min(a.b.maxX, c.b.maxX) - Math.max(a.b.minX, c.b.minX);
      const h = Math.min(a.b.maxY, c.b.maxY) - Math.max(a.b.minY, c.b.minY);
      const small = Math.min(...[a.b, c.b].map((q) => (q.maxX - q.minX) * (q.maxY - q.minY)));
      if (w > 0 && h > 0 && w * h > small * 0.15) out.push(`${ref}: “${a.s}” over “${c.s}”`);
    }
  });
  // a mark of the plan is not drawn into the title block
  const ring = s.prims.flatMap((p) => (p.t === 'text' && /^[AB]$/.test(p.text) ? [textBox(p)] : []));
  if (/^plan-/.test(ref)) for (const b of ring) if (b.maxY > s.heightMm - 40) out.push(`${ref}: a section mark is in the title block`);
  return out;
}

describe('lettering on the plans', () => {
  it('on the usual sheets: the courtyard home and samples with their wiring', () => {
    for (const d of [r2, ...['garden-studio', 'courtyard-six'].map((id) => withElectrical(sampleDesign(id)!))]) expect([...sheets(d)].flatMap(([k, s]) => faults(k, s)), d.name).toEqual([]);
  });
  it.each(Object.keys(PAPER))('on %s', (id) => {
    const all = [...sheets(r2, id)];
    const plan = all.find(([k]) => k === 'plan-0')![1];
    expect([plan.widthMm, plan.heightMm].sort((a, b) => a - b)).toEqual([PAPER[id]!.widthMm, PAPER[id]!.heightMm].sort((a, b) => a - b));
    expect(all.flatMap(([k, s]) => faults(k, s))).toEqual([]);
  });
  it('a wrapped key keeps its second row off the scale bar', () => {
    const s = { widthMm: 216, heightMm: 279, prims: [], origin: { x: 0, y: 0 }, title: '', scale: { ratio: 1, label: '' } } as unknown as Sheet;
    const k = lineKey(s, ['Refrigerant line set', 'Condensate drain', 'Supply duct', 'Return duct', 'Exhaust duct'].map((label) => ({ label, w: 0.5 })));
    expect(faults('key', k)).toEqual([]);
  });
});
