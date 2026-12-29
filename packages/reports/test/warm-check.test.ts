/** The check after an edit uses what is cached of the design before it: it must say the same as a program just started (directive R1, 20.2). */
import { expect, it, vi } from 'vitest';
import { sampleDesign, type Design, type Entity } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { findings } from '../src/checks/findings.js';

const said = (list: readonly { id: string; severity: string; text: string }[]) => list.map((x) => `${x.id} ${x.severity} ${x.text}`).sort();
const change = (d: Design, id: string, by: object): Design => ({ ...d, entities: { ...d.entities, [id]: { ...d.entities[id]!, ...by } as Entity } });

it.each(['one-bedroom', 'courtyard-six'])('%s: edits one after another, each checked warm and from a cold start', async (id) => {
  let d = withHvac(withElectrical(sampleDesign(id)!));
  findings(d);
  const of = (kind: string, type: RegExp) => Object.values(d.entities).find((e) => e.kind === kind && type.test((e as { type?: string }).type ?? ''))!;
  const sofa = of('furniture', /^sofa/) as Entity & { cx: number };
  const door = of('opening', /door/i) as Entity & { widthMm: number };
  const wall = Object.values(d.entities).find((e) => e.kind === 'wall')!;
  const toilet = of('furniture', /^toilet/) as Entity & { cy: number };
  const edits: ((x: Design) => Design)[] = [
    (x) => change(x, sofa.id, { cx: sofa.cx + 700 }),
    (x) => change(x, toilet.id, { cy: toilet.cy + 250 }),
    (x) => change(x, door.id, { widthMm: door.widthMm - 200 }),
    (x) => { const entities = { ...x.entities }; delete entities[wall.id]; return { ...x, entities }; },
    (x) => change(x, sofa.id, { cx: sofa.cx }),
  ];
  const seen = new Set<string>();
  for (const [i, e] of edits.entries()) {
    d = e(d);
    const warm = said(findings(d));
    vi.resetModules();
    const cold = (await import('../src/checks/findings.js')).findings;
    expect(cold).not.toBe(findings);
    expect(warm, `edit ${i + 1}`).toEqual(said(cold(JSON.parse(JSON.stringify(d)) as Design)));
    seen.add(warm.join());
  }
  // the edits were ones the check has something to say about
  expect(seen.size).toBeGreaterThan(2);
}, 120_000);
