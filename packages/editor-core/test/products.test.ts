/** C2 product-to-design: selections keyed by stable entity id, fit re-checked on every change, schedules. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, parseDesignFile, serializeDesignV4, validateDesign, type HostedOpening, type ProductRef } from '@contain3r/model/v4';
import { SpatialIndex } from '@contain3r/geometry';
import { designWarnings, openingSchedule, selectionStatuses } from '@contain3r/engine';
import { EditorStore, addEntities, clearProductSelection, deleteEntities, makeContainer, makeHostedOpening, moveEntities, replaceProduct, selectProduct, setProps } from '../src/index.js';

const AT = new Date('2026-12-13T12:00:00Z');
// SYNTHETIC products (no open dataset publishes door rough openings; see SUPPLIER-SOURCES.md)
const slider = (ro: number, id = 'syn-slider'): ProductRef => ({
  productId: id,
  category: 'doors/sliding-patio',
  manufacturer: 'Synthetic Doors Co',
  model: `SD-${ro}`,
  name: 'Test slider',
  level: 'user',
  source: 'Synthetic data sheet',
  roughOpening: { widthMm: ro, heightMm: 2045, source: 'Synthetic data sheet p.2' },
  synthetic: true,
});

function setup() {
  const s = new EditorStore(emptyDesign());
  const L = s.doc.levels[0]!.id;
  const c = makeContainer('40hc', { levelId: L, cx: 0, cy: 0 });
  const door = makeHostedOpening('slidingDoor', L, c.id, 'S', 6096) as HostedOpening;
  const win = makeHostedOpening('window', L, c.id, 'N', 3000) as HostedOpening;
  expect(s.execute(addEntities([c, door, win])).ok).toBe(true);
  const warn = () => designWarnings(s.doc, (() => { const i = new SpatialIndex(); i.rebuild(s.doc); return i; })()).filter((w) => w.code.startsWith('product'));
  return { s, L, c, door: s.doc.entities[door.id] as HostedOpening, win, warn };
}

describe('selecting products', () => {
  it('selects without touching geometry, and is one undo step', () => {
    const { s, door } = setup();
    const before = JSON.stringify(s.doc.entities);
    expect(s.execute(selectProduct(door.id, slider(door.widthMm), { at: AT, id: 'sel1' })).ok).toBe(true);
    expect(JSON.stringify(s.doc.entities)).toBe(before);
    expect(s.doc.selections!.sel1).toMatchObject({ entityId: door.id, slot: 'main', selectedAt: AT.toISOString() });
    s.undo();
    expect(s.doc.selections).toBeUndefined();
    s.redo();
    expect(s.doc.selections!.sel1).toBeDefined();
  });

  it('refuses a second selection, non-openings and bad records; replacement is explicit', () => {
    const { s, c, door } = setup();
    expect(s.execute(selectProduct(door.id, slider(door.widthMm), { id: 'sel1' })).ok).toBe(true);
    const again = s.execute(selectProduct(door.id, slider(1800, 'other')));
    expect(again.ok).toBe(false);
    expect(s.execute(selectProduct(c.id, slider(1800))).ok).toBe(false);
    expect(s.execute(selectProduct('nope', slider(1800))).ok).toBe(false);
    expect(s.execute(selectProduct(door.id, { ...slider(1800), source: '' })).ok).toBe(false);
    expect(s.execute(selectProduct(door.id, { ...slider(1800), roughOpening: { widthMm: -1, heightMm: 1, source: 'x' } })).ok).toBe(false);
    expect(s.execute(replaceProduct('sel1', slider(door.widthMm))).ok).toBe(false); // same product
    expect(s.execute(replaceProduct('missing', slider(1))).ok).toBe(false);
    expect(s.execute(replaceProduct('sel1', slider(1830, 'syn-other'), { at: AT, offerId: 'o1' })).ok).toBe(true);
    expect(s.doc.selections!.sel1).toMatchObject({ substitutionOf: 'syn-slider', offerId: 'o1', product: { productId: 'syn-other' } });
    expect(s.execute(replaceProduct('sel1', slider(1830, 'syn-third'))).ok).toBe(true);
    expect(s.doc.selections!.sel1!.offerId).toBeUndefined();
    expect(s.execute(clearProductSelection('sel1')).ok).toBe(true);
    expect(s.doc.selections).toBeUndefined();
    expect(s.execute(clearProductSelection('sel1')).ok).toBe(false);
  });
});

describe('fit follows the design', () => {
  it('re-checks after resize and move; mismatch warns with choices and never resizes', () => {
    const { s, door, warn } = setup();
    expect(s.execute(selectProduct(door.id, slider(door.widthMm), { id: 'sel1' })).ok).toBe(true);
    // height differs by 13 mm from the 2032 mm opening → opening is smaller → too large
    expect(warn()[0]).toMatchObject({ code: 'product-fit', severity: 'error', ids: [door.id] });
    expect(warn()[0]!.message).toMatch(/Nothing has been resized/);
    expect(s.execute(setProps(door.id, { heightMm: 2045 })).ok).toBe(true);
    expect(warn()).toEqual([]);
    expect((selectionStatuses(s.doc)[0] as { fit: { status: string } }).fit.status).toBe('fits');
    expect(s.execute(setProps(door.id, { widthMm: door.widthMm + 100 })).ok).toBe(true);
    expect(warn()[0]).toMatchObject({ severity: 'warning' });
    expect(warn()[0]!.message).toMatch(/accept with filler framing/);
    expect(s.doc.selections!.sel1!.product.roughOpening!.widthMm).toBe(door.widthMm); // product untouched
    // moving the host container keeps the link (stable id)
    const { c } = { c: Object.values(s.doc.entities).find((e) => e.kind === 'container')! };
    expect(s.execute(moveEntities([c.id], 5000, 0)).ok).toBe(true);
    expect(selectionStatuses(s.doc)[0]!.state).toBe('checked');
  });

  it('a product without sourced size is "unknown" (info), never a pass', () => {
    const { s, door, warn } = setup();
    const noSize = { ...slider(1) };
    delete noSize.roughOpening;
    expect(s.execute(selectProduct(door.id, noSize)).ok).toBe(true);
    expect(warn()[0]).toMatchObject({ severity: 'info' });
  });

  it('deleting the item orphans the selection visibly; undo restores the link', () => {
    const { s, door, warn } = setup();
    expect(s.execute(selectProduct(door.id, slider(door.widthMm), { id: 'sel1' })).ok).toBe(true);
    expect(s.execute(deleteEntities([door.id])).ok).toBe(true);
    expect(s.doc.selections!.sel1).toBeDefined();
    expect(warn()[0]).toMatchObject({ code: 'product-orphaned' });
    s.undo();
    expect(warn().map((w) => w.code)).toEqual(['product-fit']);
  });
});

describe('schedule', () => {
  it('lists every opening with its product, source, level, fit and "No price"', () => {
    const { s, door } = setup();
    expect(s.execute(selectProduct(door.id, { ...slider(door.widthMm), roughOpening: { widthMm: door.widthMm, heightMm: door.heightMm, source: 'Synthetic data sheet p.2' } })).ok).toBe(true);
    const rows = openingSchedule(s.doc);
    expect(rows.map((r) => r.mark).sort()).toEqual(['D-01', 'W-01']);
    const d = rows.find((r) => r.kind === 'door')!;
    expect(d).toMatchObject({ entityId: door.id, fit: 'fits', price: null, product: { manufacturer: 'Synthetic Doors Co', level: 'user', source: 'Synthetic data sheet', synthetic: true } });
    expect(rows.find((r) => r.kind === 'window')).toMatchObject({ product: null, fit: null, fitMessage: null });
  });
});

describe('design files', () => {
  it('selections round-trip; invalid and duplicate ones are dropped; orphans are kept with a warning', () => {
    const { s, door } = setup();
    expect(s.execute(selectProduct(door.id, slider(door.widthMm), { id: 'sel1', at: AT })).ok).toBe(true);
    const parsed = parseDesignFile(serializeDesignV4(s.doc));
    expect(parsed.ok && parsed.design.selections).toEqual(s.doc.selections);
    const raw = JSON.parse(serializeDesignV4(s.doc));
    raw.selections.bad = { id: 'bad', entityId: door.id };
    raw.selections.dup = { ...raw.selections.sel1, id: 'dup' };
    raw.selections.key = { ...raw.selections.sel1, id: 'other' };
    raw.selections.orph = { ...raw.selections.sel1, id: 'orph', entityId: 'gone' };
    const v = validateDesign(raw);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(Object.keys(v.design.selections!).sort()).toEqual(['orph', 'sel1']);
    const msgs = v.issues.filter((i) => i.path.startsWith('selections')).map((i) => `${i.path}: ${i.message}`);
    expect(msgs.some((m) => m.startsWith('selections.bad: removed'))).toBe(true);
    expect(msgs).toContain('selections.dup: removed: a product is already selected for this item');
    expect(msgs).toContain('selections.key: removed: id does not match its key');
    expect(msgs).toContain('selections.orph: kept: the item it was selected for no longer exists (orphaned)');
    // files without selections are unchanged
    const empty = validateDesign(JSON.parse(serializeDesignV4(emptyDesign())));
    expect(empty.ok && empty.design.selections).toBeUndefined();
  });
});
