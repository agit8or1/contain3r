/** Every rule says when it applies, what it needs and why; causes come before what follows (directive section 28). */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { CORRECTION_CLASSES, FINDING_CATEGORIES, FINDING_RULES, canCorrect, findings, ruleInfo } from '../src/checks/findings.js';
import { ruleFacts, rootCauses, statementOf } from '../src/checks/rule-facts.js';

const r2 = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const all = (d: Design) => findings(d, { takeoff: computeTakeoffV2(d) });
const DOC = new URL('../../../docs/CHECK-RULES.md', import.meta.url);
const page = () => {
  const cell = (s: string) => s.replace(/\|/g, '\\|');
  const rows = Object.entries(FINDING_RULES).map(([rule, x]) => {
    const f = ruleFacts(rule, x.category);
    return `| \`${rule}\` | ${FINDING_CATEGORIES[x.category]} | ${cell(f.applies)} | ${cell(f.needs)} | ${cell(x.why)} | ${CORRECTION_CLASSES[x.correction]}${canCorrect(rule) ? ' (the program can propose one)' : ''} |`;
  });
  return `# Rules of the design checks\n\nWritten by \`UPDATE_RULES=1 npx vitest run packages/reports/test/rule-facts.test.ts\` from \`checks/findings.ts\` and \`checks/rule-facts.ts\`; do not edit by hand.\nA rule named after the first part of another covers every rule below it that has no row of its own. Clearances and distances are planning values of this program unless a finding names a source.\n\n| Rule | Part | Applies to | Looks at | Why it matters | Correction |\n|---|---|---|---|---|---|\n${rows.join('\n')}\n`;
};

describe('the rules', () => {
  it('each has a reason, says when it applies and what it needs, and is on the page of rules', () => {
    for (const [rule, x] of Object.entries(FINDING_RULES)) {
      expect(x.why.length, rule).toBeGreaterThan(15);
      const f = ruleFacts(rule, x.category);
      expect(f.applies && f.needs, rule).toBeTruthy();
    }
    if (process.env.UPDATE_RULES) writeFileSync(DOC, page());
    expect(readFileSync(DOC, 'utf8')).toBe(page());
  });
  it('whatever is found has a rule with a reason of its own kind', () => {
    for (const d of [r2, ...['courtyard', 'townhouse', 'pinwheel-eight'].map((id) => sampleDesign(id)!)])
      for (const x of all(d)) {
        expect(ruleInfo(x.rule), x.rule).not.toBeNull();
        expect(x.why, x.rule).not.toBe('');
        if (x.severity === 'missing') expect(statementOf(x)).toBe('missing');
        if (x.severity === 'critical') expect(['confirmed', 'preference']).toContain(statementOf(x));
      }
  });
  it('no problem is said twice about the same parts', () => {
    for (const d of [r2, sampleDesign('courtyard')!]) {
      const said = all(d).map((x) => `${x.rule}|${x.text}`);
      expect(new Set(said).size).toBe(said.length);
    }
  });
});

describe('causes', () => {
  it('the owner’s home: no indoor way to a toilet follows from the rooms reached outdoors, and comes after it', () => {
    const xs = all(r2);
    const toilet = xs.find((x) => x.rule === 'rooms.no-toilet-without-going-outdoors')!;
    const root = xs.find((x) => x.rule === 'access.outdoors')!;
    expect(toilet.follows).toBe(root.id);
    expect(xs.indexOf(root)).toBeLessThan(xs.indexOf(toilet));
    for (const x of xs) if (x.follows) expect(xs.some((q) => q.id === x.follows)).toBe(true);
  });
  it('rooms that have nothing to do with each other are not joined', () => {
    const f = (id: string, rule: string, key: string) => ({ id, rule, rooms: [{ key, name: key }] });
    expect(rootCauses([f('a', 'access.no-door', 'r1'), f('b', 'access.item', 'r2')]).size).toBe(0);
    expect(rootCauses([f('a', 'access.no-door', 'r1'), f('b', 'access.item', 'r1')]).get('b')).toBe('a');
  });
});
