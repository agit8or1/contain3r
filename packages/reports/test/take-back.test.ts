/** Taking back one correction of the history (directive section 11): only its own parts, only while they are as it left them. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { MAX_UNDO, fingerprint, parseCorrection, validateDesign, type CorrectionRecord, type Design } from '@contain3r/model/v4';
import { correctAll } from '../src/checks/correct-all.js';
import type { Finding } from '../src/checks/findings.js';
import { correctionOutcome, correctionRecord, withoutCorrection } from '../src/checks/history.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
let done: Design;
beforeAll(() => {
  const plan = correctAll(r2);
  done = { ...plan.next, corrections: plan.steps.map((q) => correctionRecord(q.finding, q.proposal, q.proposal.label, plan.after, 0)) };
}, 90_000);
const reopened = (d: Design) => {
  const v = validateDesign(JSON.parse(JSON.stringify(d)));
  if (!v.ok) throw new Error('not valid');
  return v.design;
};
const print = (d: Design) => fingerprint(d.entities);

describe('taking back one correction', () => {
  it('all of them, last first, give the design as it was, also from a file', () => {
    let d = reopened(done);
    expect(d.corrections!.length).toBeGreaterThan(1);
    while (d.corrections?.length) {
      const x = withoutCorrection(d, d.corrections.length - 1);
      if ('error' in x) throw new Error(x.error);
      d = x.next;
    }
    expect(print(d)).toBe(print(reopened(r2)));
  });
  it('one alone changes nothing but its own parts, or says why it cannot', () => {
    let taken = 0;
    done.corrections!.forEach((r, i) => {
      const x = withoutCorrection(done, i);
      if ('error' in x) return expect(x.error).toMatch(/changed again|no longer|not be valid/);
      taken++;
      const own = new Set(r.undo!.map((u) => u.id));
      for (const id of new Set([...Object.keys(done.entities), ...Object.keys(x.next.entities)])) if (!own.has(id)) expect(x.next.entities[id], id).toBe(done.entities[id]);
      expect(x.next.corrections).toHaveLength(done.corrections!.length - 1);
    });
    expect(taken).toBeGreaterThan(0);
  });
  it('leaves alone what was changed since, and what is locked', () => {
    const i = done.corrections!.length - 1;
    const u = done.corrections![i]!.undo!.find((q) => done.entities[q.id])!;
    const with_ = (more: object) => ({ ...done, entities: { ...done.entities, [u.id]: { ...done.entities[u.id]!, ...more } } }) as Design;
    expect(withoutCorrection(with_({ notes: 'mine' }), i)).toMatchObject({ error: expect.stringMatching(/changed again/) });
    expect(withoutCorrection(done, 999)).toHaveProperty('error');
  });
  it('a file cannot bring in a broken part this way, nor half of an undo', () => {
    const i = done.corrections!.length - 1;
    const r = done.corrections![i]!;
    const bad = (undo: unknown) => ({ ...done, corrections: [{ ...r, undo } as CorrectionRecord] });
    expect(withoutCorrection(bad(r.undo!.map((u) => ({ ...u, was: '{"kind":"container"}' }))), 0)).toHaveProperty('error');
    expect(withoutCorrection(bad(r.undo!.map((u) => ({ ...u, was: '{nonsense' }))), 0)).toHaveProperty('error');
    expect(parseCorrection({ ...r, undo: [...r.undo!, { was: 'x' }] })!.undo).toBeUndefined();
    expect(parseCorrection({ ...r, undo: [{ id: 'a', was: 'x'.repeat(MAX_UNDO * 2) }] })!.undo).toBeUndefined();
    expect(parseCorrection(r)!.undo).toEqual(r.undo);
  });
});

describe('what a correction still waits for', () => {
  const f = (id: string, rule: string, severity: Finding['severity']) => ({ id, rule, severity, ids: ['a'], text: id }) as unknown as Finding;
  it('tells a choice of the owner from equipment, a professional, and what does not work', () => {
    const of = (...after: Finding[]) => correctionOutcome({ id: 'x' }, ['a'], after).status;
    expect(of()).toBe('resolved');
    expect(of(f('1', 'foundation.none', 'missing'))).toBe('owner');
    expect(of(f('1', 'electrical.no-circuit', 'missing'))).toBe('equipment');
    expect(of(f('1', 'electrical.no-circuit', 'missing'), f('2', 'foundation.none', 'missing'))).toBe('owner');
    expect(of(f('1', 'foundation.none', 'missing'), f('2', 'items.no-room', 'warning'))).toBe('partial');
    expect(of(f('x', 'foundation.none', 'missing'))).toBe('partial');
    expect(of(f('1', 'plumbing.design', 'professional'))).toBe('professional');
  });
});
