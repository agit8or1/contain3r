/** The wizard's outdoor options (owner request 2026-12-22: "deck, deck size, porch, etc. all options"). */
import { describe, expect, it } from 'vitest';
import { openingFrame } from '../src/v4/clearances.js';
import { DECK_KINDS, OUTDOOR_DEFS, builtDecks, normaliseWizardOptions, wizardCombinations, wizardDesign, type OutdoorEntity, type WizardOptions } from '../src/v4/index.js';

const FT = 304.8;
const outdoor = (o: Partial<WizardOptions>) => Object.values(wizardDesign(o).entities).filter((e): e is OutdoorEntity => e.kind === 'outdoor');
const types = (o: Partial<WizardOptions>) => outdoor(o).map((e) => e.type);
const rect = (e: { cx: number; cy: number; widthMm: number; depthMm: number }) => ({ minX: e.cx - e.widthMm / 2, maxX: e.cx + e.widthMm / 2, minY: e.cy - e.depthMm / 2, maxY: e.cy + e.depthMm / 2 });
type R = ReturnType<typeof rect>;
const over = (a: R, b: R) => Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 10 && Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > 10;

describe('wizard: outside', () => {
  it('the porch has the kind and size chosen; a covered one has a roof', () => {
    expect(builtDecks(wizardDesign({ porchKind: 'porch', porchWidth: 16, porchDepth: 8 }))).toEqual([{ kind: 'porch', widthMm: Math.round(16 * FT), depthMm: Math.round(8 * FT) }]);
    expect(types({ porchKind: 'porch' }).filter((t) => t === 'roofFlat')).toHaveLength(1);
    expect(types({ porchKind: 'deck' })).not.toContain('roofFlat');
    expect(types({ porch: false })).toEqual([]);
  });

  it('a whole-wall deck is as wide as the home', () => {
    const [d] = builtDecks(wizardDesign({ porch: false, rearDeck: true, rearWidth: 0, rearDepth: 12 }));
    expect(d!.widthMm).toBeCloseTo(12192, -1);
    expect(d!.depthMm).toBe(Math.round(12 * FT));
  });

  it.each(['side', 'line', 'l', 't', 'z', 'u', 'h', 'e', 'square', 'pinwheel'] as const)('%s: the smallest back deck is at a back door', (layout) => {
    const d = wizardDesign({ layout, porch: false, rearDeck: true, rearWidth: 8, rearDepth: 4 });
    const deck = rect(Object.values(d.entities).find((e): e is OutdoorEntity => e.kind === 'outdoor' && e.type === 'deck')!);
    const doors = Object.values(d.entities).flatMap((e) => (e.kind === 'opening' && e.type === 'slidingDoor' ? [openingFrame(d, e as never)!] : []));
    expect(doors.some((f) => f.cx + f.nx * 300 > deck.minX && f.cx + f.nx * 300 < deck.maxX && f.cy + f.ny * 300 > deck.minY && f.cy + f.ny * 300 < deck.maxY)).toBe(true);
  });

  it('roofs: one over a side by side home; pitched only where the home is one rectangle', () => {
    expect(types({ porch: false, roof: 'pitched' })).toEqual(['roofPitched']);
    expect(types({ porch: false, roof: 'flat' })).toEqual(['roofFlat']);
    expect(normaliseWizardOptions({ layout: 'l', roof: 'pitched' }).roof).toBe('container');
  });

  it('each part of the yard alone, and all of it at once', () => {
    expect(new Set(types({ porch: false, yard: ['trees'] }))).toEqual(new Set(['shrub', 'treeShade', 'treeConifer']));
    expect(types({ porch: false, fence: 'picket' })).toEqual(['fencePicket']);
    expect(new Set(types({ porch: false, landscaping: true }))).toEqual(new Set(['walkway', 'postLight', 'gardenBed', 'shrub', 'treeShade', 'treeConifer', 'driveway', 'fencePrivacy']));
    const once = normaliseWizardOptions({ landscaping: true });
    expect(normaliseWizardOptions(once)).toEqual(once);
  });

  it('in every combination nothing outside overlaps the home, a deck or the yard', () => {
    const bad: string[] = [];
    for (const o of wizardCombinations()) {
      const d = wizardDesign(o);
      const g = d.levels[0]!.id;
      const es = Object.values(d.entities).filter((e) => (e.kind === 'container' || e.kind === 'outdoor') && e.levelId === g);
      const items = es.filter((e): e is OutdoorEntity => e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind !== 'stairs' && OUTDOOR_DEFS[e.type].kind !== 'roof');
      const homes = Object.values(d.entities).flatMap((e) => {
        if (e.kind !== 'container' || e.levelId !== g) return [];
        const [l, w] = [Number(e.spec.slice(0, 2)) === 20 ? 6058 : e.spec.startsWith('45') ? 13716 : 12192, 2438];
        return [rect({ cx: e.cx, cy: e.cy, widthMm: e.rot % 180 ? w : l, depthMm: e.rot % 180 ? l : w })];
      });
      const what = `${o.type} ${o.layout} ${o.length} porch ${o.porchWidth}x${o.porchDepth} rear ${o.rearWidth}x${o.rearDepth} side ${o.sideDeck}`;
      items.forEach((a, i) => {
        if (homes.some((h) => over(rect(a), h))) bad.push(`${what}: ${a.type} in the home`);
        for (const b of items.slice(i + 1)) if (over(rect(a), rect(b))) bad.push(`${what}: ${a.type} × ${b.type}`);
        if (a.type in DECK_KINDS && Math.min(a.widthMm, a.depthMm) < 1000) bad.push(`${what}: ${a.type} only ${a.widthMm}×${a.depthMm}`);
      });
    }
    expect([...new Set(bad)].slice(0, 30).join('\n')).toBe('');
  }, 120_000);
});
