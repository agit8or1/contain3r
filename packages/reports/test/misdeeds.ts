/** What Auto-Correct must never do to a design, whatever the design is (section 29). */
import { validateDesign, type Design } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';
import { countChanges, homeCounts } from '../src/checks/counts.js';
import { correctAll } from '../src/index.js';

const read = (d: Design) => {
  const v = validateDesign(JSON.parse(JSON.stringify(d)));
  return v.ok ? v.design : null;
};
/** everything wrong with what came out of it, in words; empty: nothing */
export function misdeeds(d: Design, thorough: boolean): string[] {
  const bad: string[] = [];
  const before = JSON.stringify(d);
  const r = correctAll(d);
  if (JSON.stringify(d) !== before) bad.push('the design given was changed in place');
  if (r.ended === 'limit') bad.push('it did not come to an end by itself');
  const critical = (fs: typeof r.before) => fs.filter((x) => x.severity === 'critical').length;
  if (critical(r.after) > critical(r.before)) bad.push(`critical findings: ${critical(r.before)} before, ${critical(r.after)} after`);
  for (const [id, e] of Object.entries(d.entities)) {
    const n = r.next.entities[id];
    if (e.kind !== 'device' && !n) {
      if (!r.steps.some((s) => s.proposal.changes.some((c) => c.text.length) && s.finding.ids.includes(id))) bad.push(`${id} is gone, and no step is about it`);
      else if (e.kind !== 'opening') bad.push(`${id} (${e.kind}) was removed`);
    }
    if (n && 'locked' in e && e.locked && JSON.stringify(n) !== JSON.stringify(e)) bad.push(`${id} is locked and was changed`);
  }
  const places = new Map<string, string>();
  for (const e of Object.values(r.next.entities)) {
    if (e.kind !== 'furniture') continue;
    const k = `${e.levelId}|${e.type}|${e.cx}|${e.cy}`;
    if (places.has(k) && !(d.entities[e.id] && d.entities[places.get(k)!])) bad.push(`${e.id} stands where ${places.get(k)} does`);
    places.set(k, e.id);
  }
  const lost = countChanges(homeCounts(designFacts(d)), homeCounts(designFacts(r.next)));
  if (lost.length) bad.push(`counts: ${lost.join(' ')}`);
  if (JSON.stringify(r.next.intent) !== JSON.stringify(d.intent)) bad.push('what was asked for was changed');
  if (r.stays.some((s) => !s.reason)) bad.push('something stays without a reason');
  const again = read(r.next);
  if (!again) bad.push('the result cannot be read again');
  else if (JSON.stringify(again.entities) !== JSON.stringify(read(again)?.entities) || Object.keys(again.entities).length !== Object.keys(r.next.entities).length) bad.push('saving and reading changes the result');
  if (thorough) {
    if (JSON.stringify(correctAll(d).next) !== JSON.stringify(r.next)) bad.push('the same design gave another result');
    const second = correctAll(r.next);
    if (second.steps.length) bad.push(`a second run still changes: ${second.steps.map((s) => `${s.finding.rule} ${s.proposal.label}`).join('; ')}`);
  }
  return bad;
}
