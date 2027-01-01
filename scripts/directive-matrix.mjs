/** Writes docs/MASTER-DIRECTIVE-MATRIX.md and docs/R3-DIRECTIVE-MATRIX.md from the two JSON files in docs/requirements. `--check`: only says whether it is current. */
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
let stale = false;
for (const [json, md, day, directive, more] of [
  ['directive-matrix', 'MASTER-DIRECTIVE-MATRIX', '2026-12-31', 'MASTER-DIRECTIVE-2026-12-31', 'the older numbering of 85 sections is in `docs/BUILD-PLAN-GENERATOR-CHECKLIST.md`'],
  ['directive-r3-matrix', 'R3-DIRECTIVE-MATRIX', '2027-01-01 (R3)', 'MASTER-DIRECTIVE-R3-2027-01-01', 'the directive before it is in `docs/MASTER-DIRECTIVE-MATRIX.md`'],
]) {
const { read, sections } = JSON.parse(readFileSync(new URL(`docs/requirements/${json}.json`, root), 'utf8'));
const count = (s) => sections.filter((x) => x.status === s).length;
const states = [...new Set(sections.map((x) => x.status))];
const files = (xs) => (xs.length ? xs.map((f) => `\`${f}\``).join(', ') : 'none');
const text = `# Master directive of ${day}: where each section stands

Made by \`node scripts/directive-matrix.mjs\` from \`docs/requirements/${json}.json\`: change that file, not this one.
The text of the directive is in \`docs/requirements/${directive}.md\`; ${more}.

${read} A section is "Complete and tested" only when every point of it works and is tested.

${states.map((s) => `- ${s}: ${count(s)}`).join('\n')}

| Section | Title | Status | Changed under this directive |
|---|---|---|---|
${sections.map((x) => `| [${x.section}](#section-${x.section}) | ${x.title} | ${x.status} | ${x.changes ? 'yes' : ''} |`).join('\n')}

${sections.map((x) => `## Section ${x.section}

**${x.title}** (requirement: line ${x.line} of the directive). Status: **${x.status}**.

- Existing: ${x.existing}
- Missing, and remaining limits: ${x.missing}
- Changes: ${x.changes || 'none yet'}
- Files changed: ${files(x.files)}
- Depends on: ${x.dependencies}
- Tests added: ${files(x.testsAdded)}
- Tests there before: ${x.testsExisting}`).join('\n\n')}
`;
const out = new URL(`docs/${md}.md`, root);
if (!process.argv.includes('--check')) writeFileSync(out, text);
else if (readFileSync(out, 'utf8') !== text) {
  console.error(`docs/${md}.md is out of date: run node scripts/directive-matrix.mjs`);
  stale = true;
}
}
{
  // the cost directive keeps three states for each section
  const { read, sections } = JSON.parse(readFileSync(new URL('docs/requirements/cost-directive-matrix.json', root), 'utf8'));
  const n = (k, v) => sections.filter((x) => x[k] === v).length;
  const files = (xs) => (xs.length ? xs.map((f) => `\`${f}\``).join(', ') : 'none yet');
  const text = `# Cost directive of 2027-01-01: where each section stands

Made by \`node scripts/directive-matrix.mjs\` from \`docs/requirements/cost-directive-matrix.json\`: change that file, not this one.
The text of the directive is in \`docs/requirements/COST-DIRECTIVE-2027-01-01.md\`.

${read}

| | Open | Partial | Done |
|---|---|---|---|
${['implementation', 'testing', 'verification'].map((k) => `| ${k} | ${n(k, 'open')} | ${n(k, 'partial')} | ${n(k, 'done')} |`).join('\n')}

| Section | Title | Implementation | Testing | Verification |
|---|---|---|---|---|
${sections.map((x) => `| ${x.section} | ${x.title} | ${x.implementation} | ${x.testing} | ${x.verification} |`).join('\n')}

${sections.map((x) => `## ${x.section} ${x.title}

- There: ${x.existing || 'not looked at yet'}
- Missing, and remaining limits: ${x.missing || (x.implementation === 'done' ? 'none known' : 'not looked at yet')}
- Files: ${files(x.files)}
- Tests: ${files(x.tests)}`).join('\n\n')}
`;
  const out = new URL('docs/COST-DIRECTIVE-MATRIX.md', root);
  if (!process.argv.includes('--check')) writeFileSync(out, text);
  else if (readFileSync(out, 'utf8') !== text) {
    console.error('docs/COST-DIRECTIVE-MATRIX.md is out of date: run node scripts/directive-matrix.mjs');
    stale = true;
  }
}
if (stale) process.exit(1);
