/**
 * The homes of the wizard, one by one (owner's directive 2026-12-29, section 37): what was asked for is there, the
 * same answers make the same home, nothing is left hanging, and nothing that cannot work, as drawn and as finished.
 * The list is `wizardCombinations()`: every layout and kind of building with lengths, floors, numbers of containers,
 * rooms and decks, chosen, not every combination there could be. Every 16th on each run; MATRIX=all takes each one,
 * MATRIX=960,1056 only these.
 */
import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import { DESIGN_TYPES, WIZARD_DEFAULTS, WIZARD_LAYOUTS, WIZARD_LENGTHS, normaliseWizardOptions, validateDesign, wizardCombinations, wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { finishHome, findings, type Finding } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';

const ALL = wizardCombinations();
const asked = process.env.MATRIX;
const NOS = asked === 'all' ? ALL.map((_, i) => i) : asked ? asked.split(',').map(Number) : ALL.flatMap((_, i) => (i % 16 === 0 ? [i] : []));
/** the answers that are not the usual ones, so that a failure can be made again */
const answers = (o: WizardOptions) => JSON.stringify(Object.fromEntries(Object.entries(o).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(WIZARD_DEFAULTS[k as keyof WizardOptions]))));
const NOW = new Date(0);
/** laid out when the home is finished */
const LATER = /^(hvac|electrical)\.|^plumbing\.no-heater$/;
const cannot = (list: readonly Finding[]) => list.filter((x) => x.severity === 'critical').map((x) => `${x.rule}: ${x.text}`);

/** what hangs in the air: hosts, containers and levels that are not there */
function loose(d: Design): string[] {
  const levels = new Set(d.levels.map((l) => l.id));
  return Object.values(d.entities).flatMap((e) => [
    ...(levels.has(e.levelId) ? [] : [`${e.id} is on no floor`]),
    ...('hostId' in e && e.hostId && !d.entities[e.hostId] ? [`${e.id} is in ${e.hostId}, which is not there`] : []),
    ...(e.kind === 'join' ? [e.a, e.b].filter((x) => !d.entities[x]).map((x) => `${e.id} joins ${x}, which is not there`) : []),
  ]);
}

describe('the homes of the wizard', () => {
  it('the list has every layout, kind of building, length and number of floors', () => {
    expect(new Set(ALL.map((o) => o.layout))).toEqual(new Set(Object.keys(WIZARD_LAYOUTS)));
    expect(new Set(ALL.map((o) => o.type))).toEqual(new Set(Object.keys(DESIGN_TYPES)));
    expect(new Set(ALL.map((o) => o.length))).toEqual(new Set(WIZARD_LENGTHS));
    expect(new Set(ALL.map((o) => o.storeys))).toEqual(new Set([1, 2, 3]));
  });
  it.each(NOS.map((i) => [i, answers(ALL[i]!)] as const))('no. %i %s', (i, words) => {
    const o = ALL[i]!;
    const at = `MATRIX=${i} ${words}`;
    const d = wizardDesign(o, NOW);
    // each project has a number of its own
    expect(isDeepStrictEqual({ ...wizardDesign(o, NOW), id: d.id }, d), `${at}: the same answers, another home`).toBe(true);
    expect(loose(d), at).toEqual([]);

    const f = designFacts(d);
    const n = normaliseWizardOptions(o);
    const c = homeCounts(f);
    if (o.containers) expect(c.containers, `${at}: containers`).toBe(o.containers);
    // a duplex is the home twice; a guest house and an office have a bathroom of their own, a guest house of 40 ft a bedroom
    const homes = o.type === 'duplex' ? 2 : 1;
    const more = [o.type === 'guest' && n.length > 20 ? 1 : 0, o.type === 'guest' || o.type === 'office' ? 1 : 0] as const;
    // a tiny home sleeps in its one room
    if (o.type !== 'tiny') expect([c.bedrooms, c.bathrooms], `${at}: bedrooms, bathrooms`).toEqual([n.bedrooms * homes + more[0], n.bathrooms * homes + more[1]]);
    const placed = new Set(f.rooms.flatMap((r) => r.furniture.map((e) => e.id)));
    expect(Object.values(d.entities).flatMap((e) => (e.kind === 'furniture' && !placed.has(e.id) ? [e.id] : [])), `${at}: furniture in no room`).toEqual([]);

    expect(cannot(findings(d)).filter((x) => !LATER.test(x.split(':')[0]!)), `${at}: as drawn`).toEqual([]);
    const home = finishHome(d, { electrical: true, hvac: true });
    expect(cannot(home.left), `${at}: finished`).toEqual([]);
    expect(loose(home.design), `${at}: finished`).toEqual([]);
    const back = validateDesign(JSON.parse(JSON.stringify(home.design)));
    expect(back.ok && isDeepStrictEqual(JSON.parse(JSON.stringify(back.design.entities)), JSON.parse(JSON.stringify(home.design.entities))), `${at}: saved and opened again`).toBe(true);
  }, 600_000);
});
