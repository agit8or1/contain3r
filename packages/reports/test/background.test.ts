/** The worker's side and the way back (directive section 31): the same results, the page's own parts, nothing changed by the way. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { bringHome, serve, toSend, type JobReply, type JobRequest, type JobResult } from '../src/background.js';
import { designCheck } from '../src/checks/check.js';
import { applyCorrection, correctAll } from '../src/checks/correct-all.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
/** as between a page and its worker: everything is copied on the way */
function ask(job: JobRequest['job'], doc: Design, ...args: unknown[]) {
  const got: JobReply[] = [];
  const scope: Parameters<typeof serve>[0] = { onmessage: null, postMessage: (m) => got.push(structuredClone(m)) };
  serve(scope);
  scope.onmessage!({ data: structuredClone({ id: 7, job, doc: toSend(doc), args }) });
  return got;
}
const last = (xs: JobReply[]) => xs.at(-1) as { id: number; doc: Design; result: unknown };

describe('work in the background', () => {
  it('a check is the same as on the page, and is about the page’s own design', () => {
    const m = last(ask('check', r2, {}));
    const c = bringHome(m.result as JobResult<'check'>, m.doc, r2);
    expect(c.doc).toBe(r2);
    expect(c.findings).toEqual(designCheck(r2, { takeoff: computeTakeoffV2(r2) }).findings);
  });
  it('corrections: every step is said; unchanged parts are the page’s own; it can be applied', () => {
    const before = JSON.stringify(r2);
    const all = ask('correctAll', { ...r2, alternatives: { a: { id: 'a', name: 'x', createdAt: '2026-01-01', design: r2 } } } as Design, { exclude: new Set() });
    expect(all.filter((x) => 'step' in x).length).toBeGreaterThan(1);
    const m = last(all);
    const plan = bringHome(m.result as JobResult<'correctAll'>, m.doc, r2);
    const here = correctAll(r2, { takeoff: computeTakeoffV2(r2) });
    expect(plan.next.entities).toEqual(here.next.entities);
    expect(plan.base).toBe(r2);
    const changed = Object.keys(plan.next.entities).filter((id) => plan.next.entities[id] !== r2.entities[id]);
    expect(changed.sort()).toEqual(Object.keys(here.next.entities).filter((id) => here.next.entities[id] !== r2.entities[id]).sort());
    // the steps are a chain of the same designs
    for (let i = 1; i < plan.steps.length; i++) expect(plan.steps[i]!.proposal.base).toBe(plan.steps[i - 1]!.proposal.next);
    const draft = structuredClone(r2);
    applyCorrection(plan.base, plan.next, 'x').recipe(draft as never);
    expect(draft.entities).toEqual(here.next.entities);
    expect(JSON.stringify(r2)).toBe(before);
  }, 60_000);
  it('a job that fails says why, and other copies are not sent', () => {
    expect(ask('check', { levels: [] } as unknown as Design, {}).at(-1)).toMatchObject({ id: 7, error: expect.any(String) });
    expect(toSend({ ...r2, alternatives: {} } as Design)).not.toHaveProperty('alternatives');
  });
});
