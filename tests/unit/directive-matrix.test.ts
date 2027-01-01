/** The matrix of the directive of 2026-12-31: complete, with its own words for the states, and naming files that exist. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const STATES = ['Complete and tested', 'Implemented awaiting verification', 'Partially implemented', 'Blocked by external information', 'Requires professional input', 'Not implemented'];
interface Row { section: number; title: string; line: number; status: string; existing: string; missing: string; changes: string; files: string[]; dependencies: string; testsAdded: string[] }
const { sections } = JSON.parse(readFileSync('docs/requirements/directive-matrix.json', 'utf8')) as { sections: Row[] };
const directive = readFileSync('docs/requirements/MASTER-DIRECTIVE-2026-12-31.md', 'utf8').split('\n');

it('has all hundred sections, in order, where the directive has them', () => {
  expect(sections.map((x) => x.section)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
  for (const x of sections) expect(directive[x.line - 1], String(x.section)).toMatch(new RegExp(`^SECTION ${x.section} — `));
});
it('says what is missing unless a section is complete, and a complete one names its tests', () => {
  for (const x of sections) {
    expect(STATES, String(x.section)).toContain(x.status);
    expect(x.existing.length, String(x.section)).toBeGreaterThan(3);
    if (x.status === 'Complete and tested') expect(x.testsAdded.length, String(x.section)).toBeGreaterThan(0);
    else expect(x.missing.length, String(x.section)).toBeGreaterThan(3);
    for (const f of [...x.files, ...x.testsAdded]) expect(existsSync(f), `${x.section}: ${f}`).toBe(true);
    if (x.changes) expect(x.files.length, String(x.section)).toBeGreaterThan(0);
  }
});
it('the page to read is made from it', () => {
  execFileSync(process.execPath, ['scripts/directive-matrix.mjs', '--check']);
});
