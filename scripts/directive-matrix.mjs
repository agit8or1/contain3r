/** Writes docs/MASTER-DIRECTIVE-MATRIX.md from docs/requirements/directive-matrix.json. `--check`: only says whether it is current. */
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const { read, sections } = JSON.parse(readFileSync(new URL('docs/requirements/directive-matrix.json', root), 'utf8'));
const count = (s) => sections.filter((x) => x.status === s).length;
const states = [...new Set(sections.map((x) => x.status))];
const files = (xs) => (xs.length ? xs.map((f) => `\`${f}\``).join(', ') : 'none');
const text = `# Master directive of 2026-12-31: where each section stands

Made by \`node scripts/directive-matrix.mjs\` from \`docs/requirements/directive-matrix.json\`: change that file, not this one.
The text of the directive is in \`docs/requirements/MASTER-DIRECTIVE-2026-12-31.md\`; the older numbering of 85 sections is in \`docs/BUILD-PLAN-GENERATOR-CHECKLIST.md\`.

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
const out = new URL('docs/MASTER-DIRECTIVE-MATRIX.md', root);
if (process.argv.includes('--check')) {
  if (readFileSync(out, 'utf8') !== text) {
    console.error('docs/MASTER-DIRECTIVE-MATRIX.md is out of date: run node scripts/directive-matrix.mjs');
    process.exit(1);
  }
} else writeFileSync(out, text);
