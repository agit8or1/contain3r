/**
 * Spatial index over the plan: one R-tree (rbush) per level, kept in step with the design
 * incrementally from the ids a change touched. Used for viewport culling, hit testing,
 * snapping candidates and collision checks, so those stay fast at 1,000+ entities.
 */
import RBush from 'rbush';
import type { Design, Entity, EntityKind } from '@contain3r/model/v4';
import { entityRect, type Rect } from './footprint.js';

export interface IndexItem extends Rect {
  id: string;
  kind: EntityKind;
  levelId: string;
}

const NONE: ReadonlySet<string> = new Set();

export class SpatialIndex {
  private trees = new Map<string, RBush<IndexItem>>();
  private items = new Map<string, IndexItem>();
  /** host container id → ids of openings hosted on it */
  private hosted = new Map<string, Set<string>>();
  /** opening id → host id (reverse of `hosted`) */
  private hostOf = new Map<string, string>();
  private doc: Design | null = null;

  /** Rebuild from scratch (bulk load). */
  rebuild(doc: Design): void {
    this.doc = doc;
    this.trees.clear();
    this.items.clear();
    this.hosted.clear();
    this.hostOf.clear();
    const byLevel = new Map<string, IndexItem[]>();
    for (const id in doc.entities) {
      const e = doc.entities[id]!;
      this.trackHost(e);
      const it = this.makeItem(doc, e);
      if (!it) continue;
      this.items.set(id, it);
      let arr = byLevel.get(e.levelId);
      if (!arr) byLevel.set(e.levelId, (arr = []));
      arr.push(it);
    }
    for (const [lid, arr] of byLevel) this.tree(lid).load(arr);
  }

  /**
   * Update for a set of changed entity ids (added, changed or removed). Openings hosted on a
   * changed container are updated too. Falls back to a rebuild when there is no previous doc.
   */
  update(doc: Design, dirty: Iterable<string>): void {
    if (!this.doc) return this.rebuild(doc);
    this.doc = doc;
    const todo = new Set<string>();
    for (const id of dirty) {
      todo.add(id);
      const hs = this.hosted.get(id);
      if (hs) for (const o of hs) todo.add(o);
      const e = doc.entities[id];
      if (e?.kind === 'container') for (const o of this.hostedFromDoc(doc, id)) todo.add(o);
    }
    for (const id of todo) {
      const old = this.items.get(id);
      if (old) {
        this.trees.get(old.levelId)?.remove(old);
        this.items.delete(id);
      }
      const e = doc.entities[id];
      this.untrackHost(id);
      if (!e) continue;
      this.trackHost(e);
      const it = this.makeItem(doc, e);
      if (!it) continue;
      this.items.set(id, it);
      this.tree(e.levelId).insert(it);
    }
  }

  /** Ids of the openings hosted on a container or wall. */
  hostedOn(id: string): ReadonlySet<string> {
    return this.hosted.get(id) ?? NONE;
  }

  get(id: string): IndexItem | undefined {
    return this.items.get(id);
  }

  search(levelId: string, r: Rect): IndexItem[] {
    return this.trees.get(levelId)?.search(r) ?? [];
  }

  /** All items on a level. */
  all(levelId: string): IndexItem[] {
    return this.trees.get(levelId)?.all() ?? [];
  }

  size(): number {
    return this.items.size;
  }

  private tree(levelId: string): RBush<IndexItem> {
    let t = this.trees.get(levelId);
    if (!t) this.trees.set(levelId, (t = new RBush<IndexItem>(16)));
    return t;
  }

  private makeItem(doc: Design, e: Entity): IndexItem | null {
    const r = entityRect(doc, e);
    return r ? { ...r, id: e.id, kind: e.kind, levelId: e.levelId } : null;
  }

  private trackHost(e: Entity) {
    if (e.kind === 'opening' && e.hostId) {
      let s = this.hosted.get(e.hostId);
      if (!s) this.hosted.set(e.hostId, (s = new Set()));
      s.add(e.id);
      this.hostOf.set(e.id, e.hostId);
    }
  }
  private untrackHost(id: string) {
    const h = this.hostOf.get(id);
    if (h === undefined) return;
    this.hosted.get(h)?.delete(id);
    this.hostOf.delete(id);
  }
  private hostedFromDoc(doc: Design, hostId: string): string[] {
    return [...(this.hosted.get(hostId) ?? [])].filter((o) => {
      const e = doc.entities[o];
      return e?.kind === 'opening' && e.hostId === hostId;
    });
  }
}
