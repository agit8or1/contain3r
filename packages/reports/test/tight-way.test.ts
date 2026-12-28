/** A narrow doorway is a way, wherever the steps of the walk happen to fall (directive 2026-12-27, section 28). The fine walk needs 50 mm to spare. */
import { expect, it } from 'vitest';
import { SampleBuilder } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';
import { outdoorsOnly } from '../src/checks/plan.js';

const home = (shift: number, width: number) => {
  const b = new SampleBuilder('Two rooms', ['Ground'], new Date(0));
  b.box('a', 0, '40hc', 0, 0, 'A');
  const { minY, maxY } = b.ext('a');
  b.wallDoor(b.wall(b.d.levels[0]!.id, 0, minY, 0, maxY), 1100 + shift, 'N', width);
  b.opening('a', 'S', -4000, 'door');
  b.opening('a', 'S', 1500, 'door');
  b.furn('a', 'stove', 0, 100, 100, true);
  b.furn('a', 'bedTwin', 0, 9000, 100, true);
  return b.d;
};
it('two rooms with a door between them are never said to be reached only by going outdoors', () => {
  const wrong: string[] = [];
  for (const width of [686, 711, 762]) for (let s = 0; s < 125; s += 10) if (outdoorsOnly(designFacts(home(s, width))).apart.length) wrong.push(`${width} mm wide, ${s} mm along`);
  expect(wrong).toEqual([]);
}, 60_000);
it('and are, when there is no door between them', () => {
  const d = home(0, 762);
  const shut = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'opening' && d.entities[e.hostId ?? '']?.kind === 'wall'))) };
  expect(outdoorsOnly(designFacts(shut)).apart).toHaveLength(1);
});
