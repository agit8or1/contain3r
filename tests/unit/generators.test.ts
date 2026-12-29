/**
 * Nothing the program makes reaches the owner unchecked (directive 2026-12-27, phase 21): a new template or
 * wizard that goes round the shared step (packages/reports/src/checks/generate.ts) fails here.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as model from '@contain3r/model/v4';

const ROOT = resolve(__dirname, '../..');
const files = (dir: string): string[] => readdirSync(join(ROOT, dir)).flatMap((f) => (statSync(join(ROOT, dir, f)).isDirectory() ? files(`${dir}/${f}`) : /\.(ts|tsx|mjs)$/.test(f) ? [`${dir}/${f}`] : []));
const uses = (re: RegExp) => [...files('apps/web/src'), ...files('scripts')].filter((f) => re.test(readFileSync(join(ROOT, f), 'utf8')));

describe('every generator goes through the shared step', () => {
  it('the model has no maker of designs that this test does not know', () => {
    // a new one: open it with editor.openGenerated (or finishHome in the build), add it to the
    // generated-*.test.ts of packages/reports, then name it here
    const makers = Object.entries(model).filter(([k, v]) => typeof v === 'function' && /^(?!parse|validate|normalise|migrate).*(Design|Home|Template|Courtyard\w*)$/.test(k)).map(([k]) => k);
    expect(makers.sort()).toEqual(KNOWN);
  });
  it('the page opens a finished design only for samples, which the build has finished', () => {
    expect(uses(/\.openNewDesign\(/)).toEqual(['apps/web/src/editor.ts']);
    const editor = readFileSync(join(ROOT, 'apps/web/src/editor.ts'), 'utf8');
    expect(editor.match(/this\.openNewDesign\(([^,]+),/g)).toEqual(['this.openNewDesign(d,', 'this.openNewDesign(home.design,']);
    expect(uses(/\bwizardDesign\(/)).toEqual(['apps/web/src/ui/Wizard.tsx']);
    // the wizard adds the site to its home in made(), and only what made() gives is opened
    const wizard = readFileSync(join(ROOT, 'apps/web/src/ui/Wizard.tsx'), 'utf8');
    expect(wizard).toMatch(/const made = \(\) => \{\s*const plain = wizardDesign\(o\);/);
    expect(wizard.match(/open(Generated|NewDesign)\([^,]*/g)).toEqual(['openGenerated(made()']);
    expect(uses(/\bsampleDesign\(/)).toEqual(['scripts/build-web.mjs']);
    expect(readFileSync(join(ROOT, 'scripts/build-web.mjs'), 'utf8')).toMatch(/finishHome\(mod\.sampleDesign\(/);
  });
  // Optimize Design compares many layouts without it, and puts it to work on the few it shows
  it('nothing that is shown leaves the space engine out', () => {
    const all = ['apps/web/src', 'scripts', ...readdirSync(join(ROOT, 'packages')).map((p) => `packages/${p}/src`)].flatMap(files);
    expect(all.filter((f) => /\bspace: false\b/.test(readFileSync(join(ROOT, f), 'utf8')))).toEqual(['packages/reports/src/checks/optimize.ts']);
    expect(readFileSync(join(ROOT, 'packages/reports/src/checks/optimize.ts'), 'utf8')).toMatch(/yield\* withRoom\(/);
  });
});
/** a kept alternative of the owner's design, an empty one, the insulation of a whole home (no building), and one drawn for tests */
const KNOWN: string[] = ['alternativeDesign', 'emptyDesign', 'presetDesign', 'sampleDesign', 'validationCourtyardSix', 'wizardDesign'];
