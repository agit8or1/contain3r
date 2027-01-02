/**
 * The nineteen projects of section 82 through every function: the template gate, and each report, estimate, search and
 * comparison the program has. None may stop, leave a value out, or be right only for the sample it was made with.
 */
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, designSnapshot, energyOf, energyYear } from '@contain3r/engine';
import type { Design } from '@contain3r/model/v4';
import * as R from '../src/index.js';
import { PROJECTS } from './nineteen-projects.js';
import { gate } from './template-gate.js';

/** what stays open and is right: by project, the rules; a rule that is not met any more has to leave this list */
const TRUE_THERE: Readonly<Record<string, readonly RegExp[]>> = {
  // the heights of the lot are entered and no steps are drawn: the program says so and draws none by itself
  sloped: [/4'-0" above the ground, and nothing is drawn outside it/],
  flood: [/2'-0" above the ground, and nothing is drawn outside it/],
  // the plan of the wizard is the same with this wish; what it does not meet is said, never passed over
  accessible: [/^No bedroom has room to turn/, /^No bed has 2'-6" of free floor/, /^Whether there is a way in without steps is not known/],
};
const CONTAINERS: Readonly<Record<string, number>> = { 'studio-20': 1, 'studio-40': 1, 'one-bedroom-two': 2, 'two-bedroom-two': 2, 'family-four': 4, 'family-six': 6, 'courtyard-eight': 8 };
const through = <T>(g: Generator<unknown, T>): T => { for (;;) { const s = g.next(); if (s.done) return s.value; } };
/** the first number that is none, or word that should not be there, with what stands before it */
function missing(v: unknown): string | null {
  const t = JSON.stringify(v, (_k, x: unknown) => (typeof x === 'number' && !Number.isFinite(x) ? 'NaN' : x instanceof Map || x instanceof Set ? [...x] : x)) ?? '';
  const at = /NaN|undefined|\[object/.exec(t)?.index;
  return at === undefined ? null : t.slice(Math.max(0, at - 80), at + 30);
}
const count = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'container').length;

export function projectTests(from: number, to: number) {
  describe.each(PROJECTS.slice(from, to).map((p) => [p.label, p] as const))('%s', (_label, p) => {
    const id = p.id.replace('project:', '');
    it('goes through the gate', async () => {
      const g = await gate(p);
      const open = Object.values(g.failed).flat().filter((x) => x !== 'no writer was given');
      const fine = TRUE_THERE[id] ?? [];
      expect(open.filter((x) => !fine.some((r) => r.test(x)))).toEqual([]);
      expect(fine.filter((r) => !open.some((x) => r.test(x))).map(String)).toEqual([]);
    }, 300_000);
    it('every other function gives a whole answer', () => {
      const d = R.finishHome(p.make(), p.systems).design;
      if (CONTAINERS[id]) expect(count(d)).toBe(CONTAINERS[id]);
      const takeoff = computeTakeoffV2(d);
      const list = R.findings(d, { takeoff });
      const c = R.planCost(d);
      const all: Record<string, () => unknown> = {
        dashboard: () => R.dashboard(d, list, c), readiness: () => R.readiness({ doc: d, takeoff, now: new Date(0) }), desks: () => R.reviewDesks(d, list), place: () => R.placeProfile(d, '2027-06-01'),
        questions: () => R.engineerQuestions(d, list, { version: '1', date: '2027-01-01' }), feasibility: () => R.feasibility(d), fire: () => R.fireScreen(d), health: () => R.designHealth(d), heights: () => R.heights(d),
        schedule: () => R.buildSchedule(d, c), lifecycle: () => R.lifecycle(d, c), upgrades: () => R.upgradePlan(d), climate: () => R.climateWays(d), layers: () => R.layerCosts(d, c), quiet: () => R.quietWays(d),
        energy: () => energyOf(d), year: () => energyYear(d), foundations: () => R.foundationOptions(d), roofs: () => R.roofOptions(d), steel: () => R.steelImpact(d), delivery: () => R.deliveryCheck(d),
        values: () => R.containerValues(d, c), supply: () => R.containerSupplySection(d), systems: () => R.compareSystems(d, c), rooms: () => R.roomCosts(d, c), whatIf: () => R.whatIf(d, {}, c),
        ideas: () => through(R.valueIdeas(d)), budget: () => R.budgetState(d, c), choices: () => R.budgetChoices(d), space: () => R.spaceMap(d, list), figures: () => R.comparisonFigures({ name: 'Home', design: d, findings: list }),
      };
      const wrong: string[] = [];
      for (const [name, run] of Object.entries(all)) {
        try { const m = missing(run()); if (m) wrong.push(`${name}: …${m}`); } catch (e) { wrong.push(`${name} stopped: ${(e as Error).message}`); }
      }
      expect(wrong).toEqual([]);
      // what makes this project what it is has been seen
      const said = (rule: string) => list.filter((x) => x.rule === rule).map((x) => x.text).join(' ');
      if (id === 'narrow') expect(said('site.lot')).toMatch(/outside the lot|setback/i);
      if (id === 'flood') expect(said('site.heights')).toMatch(/below the design flood elevation/);
      if (id === 'sloped') expect(JSON.stringify(R.foundationOptions(d))).toContain('18');
      if (id === 'low-budget') expect(R.budgetState(d, c)!.state).toBe('short');
      if (id === 'florida') expect(R.placeProfile(d, '2027-06-01').place).toBe('florida');
      else expect(R.inFlorida(d)).toBe(false);
      if (id === 'garage') expect(designSnapshot(d).rooms.map((r) => r.name)).toContain('Garage');
    }, 300_000);
  });
}
