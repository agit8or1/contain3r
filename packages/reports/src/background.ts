/**
 * Long checks and corrections away from the page (directive 2026-12-27, section 31). The reports script is also
 * the script of a worker: it gets a design, works on its own copy, reports each step, and sends the result. The
 * page can end it at any moment; nothing it does reaches the design until the page applies a result.
 */
import { buildPlans, type BuildPlansInput } from './buildplans.js';
import { seatsOf, type Design, type Entity } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { changingHome, type HomeWishes } from './checks/change-home.js';
import { designCheck } from './checks/check.js';
import { sizingCourtyard } from './checks/courtyard-sizes.js';
import { correcting, type CorrectAllOptions } from './checks/correct-all.js';
import { corrections, type CorrectionOptions } from './checks/correct.js';
import type { Finding } from './checks/findings.js';
import { finishing, type HomeSystems } from './checks/generate.js';
import { comparingFloors } from './checks/floor-ways.js';
import { designFacts } from './checks/facts.js';
import { designHealth } from './checks/health.js';
import { planCost } from './costs.js';
import { spaceMap } from './checks/space-map.js';
import { choosingSpace, improvingSpace, type SpacePlan, type ChangeKind } from './checks/space-steps.js';
import { sizingShowers } from './checks/shower-size.js';
import { placingStorage, type StorageWish } from './checks/storage-unit.js';
import { storing } from './checks/storage.js';
import { optimizing, type OptimizeOptions, type PriorityWeights } from './checks/optimize.js';
import { redesigning } from './checks/redesign.js';
import { valueIdeas, valueTogether } from './checks/value.js';
import { versionDifference } from './version-difference.js';
import { keepingSteel } from './checks/steel.js';

type Without<T> = Omit<T, 'takeoff' | 'facts'>;
/** what can be asked for; each may say what it is doing, and may be left at every step */
export const JOBS = {
  *check(d: Design, o: Without<CorrectionOptions>) {
    yield 'the whole design';
    return designCheck(d, { ...o, takeoff: computeTakeoffV2(d) });
  },
  /** the pages and the drawings of the build plans; the pictures and the file are made on the page */
  *plans(d: Design, i: Omit<BuildPlansInput, 'doc'>) {
    yield 'the drawings';
    return buildPlans({ ...i, doc: d });
  },
  *correct(d: Design, o: Without<CorrectionOptions>, x: Finding, before: readonly Finding[]) {
    yield x.area;
    return corrections(d, x, { ...o, walls: true, takeoff: computeTakeoffV2(d) }, before);
  },
  /** other layouts of some rooms, everything else as it is */
  *redesign(d: Design, o: Without<CorrectionOptions>, rooms: readonly string[], before: readonly Finding[]) {
    return yield* redesigning(d, rooms, { ...o, takeoff: computeTakeoffV2(d) }, before);
  },
  *correctAll(d: Design, o: Without<CorrectAllOptions>) {
    return yield* correcting(d, { ...o, takeoff: computeTakeoffV2(d) });
  },
  /** a home the program made: furnished, laid out, checked and corrected */
  *finish(d: Design, systems: HomeSystems) {
    return yield* finishing(d, systems);
  },
  /** the design health and the estimated cost of such a home; nothing is opened */
  *health(d: Design, systems: HomeSystems) {
    const home = (yield* finishing(d, systems)).design;
    yield 'its design health';
    const areas = designHealth(home, { takeoff: computeTakeoffV2(home) });
    yield 'its cost';
    return { areas, cents: planCost(home).totalCents, seats: seatsOf(home), bedrooms: designFacts(home).rooms.filter((r) => r.kind === 'bedroom').map((r) => ({ name: r.name, areaMm2: r.areaMm2, primary: /^primary/i.test(r.name) })) };
  },
  *floorWays(d: Design) {
    return yield* comparingFloors(d);
  },
  *courtyard(d: Design, wishFt: number | null) {
    return yield* sizingCourtyard(d, wishFt);
  },
  /** a storage container or a secure room beside the home */
  *storageUnit(d: Design, wish: StorageWish) {
    yield 'the outside walls';
    return yield* placingStorage(d, wish);
  },
  /** larger showers, each where there is room for it now */
  *showers(d: Design) {
    yield 'the bathrooms';
    return yield* sizingShowers(d);
  },
  /** one or a few things of the home changed, each on top of the one before */
  *changeHome(d: Design, wishes: HomeWishes) {
    return yield* changingHome(d, wishes);
  },
  /** what another version of it has more or less of, in figures */
  *versions(d: Design, other: Design) {
    return yield* versionDifference(d, other);
  },
  *keepSteel(d: Design) {
    return yield* keepingSteel(d);
  },
  /** where money can be saved, and several such changes together */
  *value(d: Design) {
    return yield* valueIdeas(d);
  },
  *valueTogether(d: Design, ids: readonly string[]) {
    return yield* valueTogether(d, ids);
  },
  *space(d: Design) {
    yield 'the floor';
    return spaceMap(d);
  },
  *storage(d: Design) {
    return yield* storing(d);
  },
  *improveSpace(d: Design, kinds: readonly ChangeKind[]) {
    return yield* improvingSpace(d, kinds);
  },
  *chooseSpace(_d: Design, plan: Pick<SpacePlan, 'base' | 'steps'>, wanted: ReadonlySet<number>) {
    return yield* choosingSpace(plan, wanted);
  },
  *optimize(d: Design, weights: PriorityWeights, options?: OptimizeOptions) {
    return yield* optimizing(d, weights, options);
  },
};
export type JobName = keyof typeof JOBS;
type Rest<J extends JobName> = Parameters<(typeof JOBS)[J]> extends [Design, ...infer R] ? R : never;
export type JobArgs<J extends JobName> = Rest<J>;
export type JobResult<J extends JobName> = ReturnType<(typeof JOBS)[J]> extends Generator<string, infer R> ? R : never;

export interface JobRequest {
  id: number;
  job: JobName;
  doc: Design;
  args: unknown[];
}
/** end the search and send the best found so far; a job that has no such thing goes on to its end */
export interface JobEnough {
  id: number;
  enough: true;
}
export type JobReply = { id: number; step: string } | { id: number; doc: Design; result: unknown } | { id: number; error: string };
interface Scope {
  onmessage: ((e: { data: JobRequest | JobEnough }) => void) | null;
  postMessage(m: JobReply): void;
}

/** work done at a stretch before the worker looks whether it has been told something */
const LISTEN_MS = 80;

/** The worker's side. The design goes back with the result, so that both keep the parts they share. One job after the other. */
export function serve(scope: Scope): void {
  const enough = new Set<number>();
  const work = async ({ id, job, doc, args }: JobRequest) => {
    try {
      const run = (JOBS[job] as (d: Design, ...a: unknown[]) => Generator<string, unknown>)(doc, ...args);
      let since = Date.now();
      for (;;) {
        const s = run.next(...((enough.has(id) ? [true] : []) as []));
        if (s.done) return scope.postMessage({ id, doc, result: s.value });
        scope.postMessage({ id, step: s.value });
        if (Date.now() - since > LISTEN_MS) {
          await new Promise((r) => setTimeout(r, 0));
          since = Date.now();
        }
      }
    } catch (e) {
      scope.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
    } finally {
      enough.delete(id);
    }
  };
  let last = Promise.resolve();
  scope.onmessage = ({ data }) => {
    if ('enough' in data) enough.add(data.id);
    else last = last.then(() => work(data));
  };
}

/** What is sent: kept copies of other designs are no part of the work, and can be large. */
export function toSend(d: Design): Design {
  const out = { ...d };
  delete out.alternatives;
  return out;
}

const isDesign = (v: object): v is Design => 'entities' in v && 'levels' in v && 'allowances' in v;
/**
 * A result as if it had been worked out on the page: the page's own design where the worker had its copy, and
 * the page's own parts wherever a part was not changed. What was changed is told by identity everywhere.
 */
export function bringHome<T>(result: T, copy: Design, own: Design): T {
  const parts = new Map<Entity, Entity>(Object.entries(copy.entities).flatMap(([id, e]) => (own.entities[id] ? [[e, own.entities[id]] as const] : [])));
  const designs = new Map<Design, Design>([[copy, own]]);
  const design = (d: Design): Design => {
    let x = designs.get(d);
    if (!x) {
      // settings too: the page's own where they were left alone, the worker's where it chose some. Copies of other
      // designs were not sent, so they are the page's
      const kept = Object.entries(d).map(([k, v]) => [k, v === copy[k as keyof Design] ? own[k as keyof Design] : v]);
      x = { ...(own.alternatives ? { alternatives: own.alternatives } : {}), ...Object.fromEntries(kept), entities: Object.fromEntries(Object.entries(d.entities).map(([id, e]) => [id, parts.get(e) ?? e])) } as Design;
      designs.set(d, x);
    }
    return x;
  };
  const seen = new Map<object, unknown>();
  const walk = (v: unknown): unknown => {
    if (!v || typeof v !== 'object') return v;
    if (isDesign(v)) return design(v);
    if (seen.has(v)) return seen.get(v);
    if (Array.isArray(v)) {
      const out: unknown[] = [];
      seen.set(v, out);
      for (const x of v) out.push(walk(x));
      return out;
    }
    if (Object.getPrototypeOf(v) !== Object.prototype) return v;
    const out: Record<string, unknown> = {};
    seen.set(v, out);
    for (const [k, x] of Object.entries(v)) out[k] = walk(x);
    return out;
  };
  return walk(result) as T;
}
