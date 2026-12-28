/**
 * The live check while something is placed or dragged (directive 2026-12-27, phase 22): colour, words and floor
 * needed for the plan, the same words for the status line, and the nearest place that is right. Shared by the
 * plan and the 3D view. The looking itself is engine/live-place.ts.
 */
import type { Entity } from '@contain3r/model/v4';
import { entityRect, type Rect } from '@contain3r/geometry';
import { nearestPlace, placeAdvice, placeWorld, type PlaceAdvice, type PlaceState, type PlaceWorld } from '@contain3r/engine';
import type { Editor } from './editor';

export interface PlaceView {
  state: PlaceState;
  text: string;
  /** outlines of what is being placed */
  rects: Rect[];
  /** floor it needs */
  needs: Rect[];
  /** where it would be right */
  recommended: Rect | null;
}
export const PLACE_WORDS: Readonly<Record<PlaceState, string>> = { valid: 'Fits here', concern: 'Check this', conflict: 'Does not fit' };
/** the nearest right place is looked for when the pointer rests this long */
const REST_MS = 120;
const RANK = { valid: 0, concern: 1, conflict: 2 } as const;

export class LivePlace {
  view: PlaceView | null = null;
  /** the item at the place that is recommended for it */
  better: Entity | null = null;
  private world: { w: PlaceWorld; key: string; doc: object } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private before: PlaceState = 'valid';

  constructor(
    private readonly ed: Editor,
    private readonly redraw: () => void,
  ) {}

  /** What is on the level, once: again only for another level or design. */
  private worldFor(levelId: string, without: ReadonlySet<string>, dragging: boolean): PlaceWorld {
    const key = `${levelId}|${[...without].join()}`;
    const doc = this.ed.store.doc;
    // while dragging the design changes with every move, but not what the item is compared with
    if (this.world?.key === key && (dragging || this.world.doc === doc)) return this.world.w;
    const floors = [...this.ed.derived.snapRooms.values()].map((r) => ({ levelId: r.levelId, name: r.name, rects: r.finished?.rects ?? [] }));
    this.world = { w: placeWorld(doc, levelId, floors, without), key, doc };
    return this.world.w;
  }
  private advice(es: readonly Entity[], w: PlaceWorld): PlaceAdvice | null {
    const all = es.flatMap((e) => placeAdvice(w, e) ?? []);
    return all.length ? all.reduce((a, b) => ({ state: RANK[b.state] > RANK[a.state] ? b.state : a.state, issues: [...a.issues, ...b.issues].sort((p, q) => RANK[q.state] - RANK[p.state]), needs: [...a.needs, ...b.needs] })) : null;
  }

  /** A drag starts: `es` as they stand, `without` all that moves along. */
  start(es: readonly Entity[], without: ReadonlySet<string>) {
    this.end();
    const s = this.ed.ui.settings;
    if (!(s.liveCheck || s.keepValid) || !es.length || es.length > 40) return;
    this.before = this.advice(es, this.worldFor(es[0]!.levelId, without, true))?.state ?? 'valid';
  }
  /** What is being placed or dragged is here now. */
  look(es: readonly Entity[], without: ReadonlySet<string> = new Set()) {
    const s = this.ed.ui.settings;
    this.better = null;
    if (this.timer) clearTimeout(this.timer);
    const first = es[0];
    if (!s.liveCheck || !first || es.length > 40) return this.show(null);
    const w = this.worldFor(first.levelId, without, without.size > 0);
    const a = this.advice(es, w);
    if (!a) return this.show(null);
    const d = { ...w.d, entities: { ...w.d.entities, ...Object.fromEntries(es.map((e) => [e.id, e])) } };
    const more = a.issues.length > 1 ? ` (and ${a.issues.length - 1} more)` : '';
    const text = a.issues[0] ? `${PLACE_WORDS[a.state]}: ${a.issues[0].text}${more}` : PLACE_WORDS.valid;
    this.show({ state: a.state, text, rects: es.flatMap((e) => entityRect(d, e) ?? []), needs: s.showClearances ? a.needs : [], recommended: null });
    if (s.showRecommended && a.state !== 'valid' && es.length === 1 && first.kind === 'furniture')
      this.timer = setTimeout(() => {
        const p = nearestPlace(w, first);
        if (!this.view) return;
        if (!p) return this.show({ ...this.view, text: `${text}. No place nearby where it fits` });
        this.better = p;
        this.show({ ...this.view, recommended: entityRect(d, p), text: `${text}. Blue: the nearest place where it fits` });
      }, REST_MS);
  }
  /**
   * Whether it may be put down here: as asked, at the nearest right place, or not at all (null, and it is said why).
   * `anyway`: the owner means it (Alt held); its finding stays in the checks.
   */
  settle<T extends Entity>(e: T, anyway: boolean, without: ReadonlySet<string> = new Set()): T | null {
    const s = this.ed.ui.settings;
    if (anyway || !(s.keepValid || s.snapValid)) return e;
    const w = this.worldFor(e.levelId, without, without.size > 0);
    const a = placeAdvice(w, e);
    if (!a || a.state !== 'conflict') return e;
    const p = s.snapValid ? nearestPlace(w, e) : null;
    if (p) {
      this.ed.toast('Put at the nearest place where it fits');
      return p as Entity as T;
    }
    // what was in conflict before it was touched may be moved step by step
    if (!s.keepValid || (without.size > 0 && this.before === 'conflict')) return e;
    this.ed.toast(`Not put here: ${a.issues[0]!.text.toLowerCase()}. Hold Alt to put it here anyway.`);
    return null;
  }
  /** A drag ends: kept, put right, or taken back. */
  finish(ids: readonly string[], without: ReadonlySet<string>, anyway: boolean) {
    const st = this.ed.store;
    const es = ids.flatMap((id) => st.doc.entities[id] ?? []);
    const moved = es.length <= 40 && es.some((e) => e !== this.world?.w.d.entities[e.id]);
    let ok = true;
    for (const e of moved ? es : []) {
      const to = this.settle(e, anyway, without);
      if (!to) ok = false;
      else if (to !== e && es.length === 1) st.preview((d) => void (d.entities[e.id] = to));
      if (!ok) break;
    }
    if (ok) st.commit([...ids]);
    else st.cancel();
    this.end();
  }
  end() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.world = null;
    this.better = null;
    this.before = 'valid';
    this.show(null);
  }
  private show(v: PlaceView | null) {
    this.view = v;
    const now = this.ed.ui.placing;
    if (now?.text !== v?.text || now?.state !== v?.state) this.ed.setUi({ placing: v && { state: v.state, text: v.text } });
    this.redraw();
  }
}
