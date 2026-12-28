/** Long checks and corrections in a worker, so that the page can be used and the work ended meanwhile (packages/reports/src/background.ts). */
import reports from 'contain3r:reports';
import type { Design } from '@contain3r/model/v4';
import type { JobArgs, JobEnough, JobName, JobReply, JobRequest, JobResult } from '@contain3r/reports';
import { loadReports } from './reportsLoader';
import { scriptUrl } from './version';

/** no step takes this long on any home: something hangs */
const SILENT_MS = 120_000;
/** a worker that is not wanted for this long gives its memory back */
const IDLE_MS = 60_000;

let worker: Worker | null = null;
/** a page opened as a file, or an old browser, has no worker: the work is then done on the page, in steps */
let without = false;
let count = 0;
let idle: ReturnType<typeof setTimeout> | undefined;
const waiting = new Map<number, { got(m: JobReply): void; lost(why: string): void }>();

function end(why: string) {
  worker?.terminate();
  worker = null;
  const all = [...waiting.values()];
  waiting.clear();
  for (const w of all) w.lost(why);
}
function start(): Worker | null {
  clearTimeout(idle);
  if (worker || without) return worker;
  try {
    const w = new Worker(scriptUrl(reports.file));
    w.onmessage = (e: MessageEvent<JobReply>) => waiting.get(e.data.id)?.got(e.data);
    w.onerror = (e) => {
      e.preventDefault();
      without = true;
      end('');
    };
    worker = w;
  } catch {
    without = true;
  }
  return worker;
}
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

/** The result, or null when `stopped` said so; 'keep' ends the search with the best found so far. The design itself is never changed here. */
export async function inBackground<J extends JobName>(job: J, doc: Design, args: JobArgs<J>, step: (text: string) => void = () => {}, stopped: () => boolean | 'keep' = () => false): Promise<JobResult<J> | null> {
  const r = await loadReports();
  const w = start();
  if (w) {
    const id = ++count;
    const done = await new Promise<JobResult<J> | null | 'without'>((resolve, reject) => {
      let last = Date.now();
      let told = false;
      const watch = setInterval(() => {
        const s = stopped();
        if (s === 'keep') {
          if (!told) w.postMessage({ id, enough: true } satisfies JobEnough);
          told = true;
        }
        if (s === true) {
          waiting.delete(id);
          close();
          resolve(null);
          end('Stopped, with other work.');
        } else if (Date.now() - last > SILENT_MS) end('This took too long and was ended. Nothing was changed.');
      }, 100);
      const close = () => {
        clearInterval(watch);
        waiting.delete(id);
        if (!waiting.size) idle = setTimeout(() => end(''), IDLE_MS);
      };
      waiting.set(id, {
        got(m) {
          last = Date.now();
          if ('step' in m) return step(m.step);
          close();
          if ('error' in m) reject(new Error(m.error));
          else resolve(r.bringHome(m.result as JobResult<J>, m.doc, doc));
        },
        lost(why) {
          close();
          if (without) resolve('without');
          else reject(new Error(why));
        },
      });
      w.postMessage({ id, job, doc: r.toSend(doc), args } satisfies JobRequest);
    });
    if (done !== 'without') return done;
  }
  const run = (r.JOBS[job] as unknown as (d: Design, ...a: JobArgs<J>) => Generator<string, JobResult<J>>)(doc, ...args);
  for (;;) {
    await breathe();
    const now = stopped();
    if (now === true) return null;
    const s = run.next(...((now ? [true] : []) as []));
    if (s.done) return s.value;
    step(s.value);
  }
}
