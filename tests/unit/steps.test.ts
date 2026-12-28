/** The steps from idea to build plans, read from the design (directive R2, phase 35). */
import { expect, it } from 'vitest';
import { emptyDesign, sampleDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { READERS, STEPS, STEP_IDS, nextStep, stepsOf, type StepInput } from '../../apps/web/src/steps';

const at = (design: Design, more: Partial<StepInput> = {}) => {
  const all = stepsOf({ design, check: null, optimized: false, plans: null, ...more });
  return { all, next: nextStep(all)?.id, of: Object.fromEntries(all.map((s) => [s.id, s.state])) };
};
const home = wizardDesign({ bedrooms: 2, bathrooms: 1 });
const check = { current: true, critical: 0, warning: 2, fixable: 0 };

it('begins at the beginning, and later steps wait', () => {
  const s = at(emptyDesign('t'));
  expect(s.next).toBe('create');
  expect(s.of).toMatchObject({ layout: 'wait', check: 'wait', plans: 'wait' });
});
it('a home from the wizard is at the check; one drawn by hand is asked for its wishes first', () => {
  expect(at(home).next).toBe('check');
  expect(at(sampleDesign('two-bedroom')!).next).toBe('wishes');
});
it('goes on from what was found, and asks for the check again when the design has changed', () => {
  expect(at(home, { check: { ...check, critical: 1, fixable: 1 } }).next).toBe('review');
  expect(at(home, { check: { ...check, current: false } }).next).toBe('check');
  const s = at(home, { check });
  expect(s.next).toBe('selections');
  // what can be left out never holds anyone up
  expect(s.of).toMatchObject({ optimize: 'skip', compare: 'skip', review: 'done', correct: 'done' });
});
it('plans that are out of date or did not agree are not done', () => {
  const made = { file: 'a.pdf', current: true, wrong: 0 };
  expect(at(home, { plans: made }).of).toMatchObject({ plans: 'done', quality: 'done' });
  expect(at(home, { plans: { ...made, wrong: 2 } }).of).toMatchObject({ plans: 'done', quality: 'next' });
  expect(at(home, { plans: { ...made, wrong: null } }).of).toMatchObject({ quality: 'next' });
  expect(at(home, { plans: { ...made, current: false } }).of).toMatchObject({ plans: 'again', quality: 'again' });
});
it('has the twelve steps, each in words for every reader, and claims no approval', () => {
  expect(STEP_IDS).toHaveLength(12);
  for (const id of STEP_IDS) {
    const said = Object.keys(READERS).map((r) => STEPS[id].why[r as keyof typeof READERS]);
    expect(new Set(said).size, id).toBe(3);
    for (const t of said) expect(t).not.toMatch(/ready to build|code compliant|approved/i);
  }
});
