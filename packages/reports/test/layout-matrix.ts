/**
 * A quick look at every shape of the wizard on one, two and three floors with three sets of rooms, as drawn and before
 * finishing: containers, halls, floor of no use, and faults in the drawing. For work on the layouts; it judges nothing.
 *   node_modules/.bin/esbuild packages/reports/test/layout-matrix.ts --bundle --platform=node --format=cjs --outfile=<file>
 *   node <file> <part> <parts>
 */
import { WIZARD_LAYOUTS, wizardContainerCounts, wizardDesign, type WizardOptions } from '@contain3r/model/v4';
import { findings, floorShares } from '../src/index.js';

const [part = 0, parts = 1] = process.argv.slice(2).map(Number);
const ROOMS: Partial<WizardOptions>[] = [{ bedrooms: 2, bathrooms: 1 }, { bedrooms: 3, bathrooms: 2, suite: true }, { bedrooms: 4, bathrooms: 2, study: true }];
let i = 0;
for (const layout of (Object.keys(WIZARD_LAYOUTS) as WizardOptions['layout'][]).filter((x) => x !== 'side'))
  for (const storeys of [1, 2, 3])
    for (const rooms of ROOMS) {
      if (i++ % parts !== part) continue;
      const o: Partial<WizardOptions> = { layout, storeys, laundry: true, ...rooms };
      const name = `${layout.padEnd(8)} ${storeys} ${rooms.bedrooms}${rooms.suite ? ' suite' : ''}`;
      if (!wizardContainerCounts(o).length) {
        console.log(name, 'does not fit');
        continue;
      }
      const d = wizardDesign(o);
      const whole = floorShares(d).at(-1)!;
      const boxes = Object.values(d.entities).filter((e) => e.kind === 'container').length;
      const bad = findings(d).filter((x) => /^(access\.|openings\.|items\.|fixture\.|intent\.|rooms\.)/.test(x.rule) && (x.severity === 'critical' || x.severity === 'warning')).map((x) => `${x.rule} ${x.text.slice(0, 90)}`);
      console.log(name, `${boxes} boxes, halls ${Math.round(100 * whole.hallShare)} %, no use ${Math.round(100 * whole.unusedShare)} %`, bad.length ? `!! ${[...new Set(bad)].slice(0, 3).join(' ; ')}` : '');
    }
