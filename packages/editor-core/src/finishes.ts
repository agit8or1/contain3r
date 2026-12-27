/**
 * Finish commands (realistic-renderer directive §4, §9): choose the finish of a surface of a
 * container, interior wall or outdoor item. One undo step each; validated against the catalog.
 */
import type { Draft } from 'immer';
import { FINISHES, finishSurfacesOf, isFinishId, isSiteGround, type Entity, type FinishChoice, type FinishSurface, type SiteGroundFinish } from '@contain3r/model/v4';
import { CommandError, type Mutation } from './store.js';

export { finishSurfacesOf } from '@contain3r/model/v4';

/** Set (or clear, with null) the finish of one surface of an item. */
export function setFinish(id: string, surface: FinishSurface, choice: FinishChoice | null): Mutation {
  return {
    label: choice ? `Finish: ${FINISHES[choice.id]?.label ?? choice.id}` : 'Default finish',
    recipe: (d) => {
      const e = d.entities[id] as Draft<Entity> | undefined;
      if (!e) throw new CommandError('item not found');
      if (!finishSurfacesOf(e as Entity).includes(surface)) throw new CommandError(`this item has no ${surface} finish`);
      const x = e as Draft<Entity> & { finishes?: Partial<Record<FinishSurface, FinishChoice>> };
      if (!choice) {
        if (x.finishes) {
          delete x.finishes[surface];
          if (!Object.keys(x.finishes).length) delete x.finishes;
        }
        return;
      }
      if (!isFinishId(choice.id)) throw new CommandError('unknown finish');
      const def = FINISHES[choice.id];
      if (!(def.surfaces as readonly FinishSurface[]).includes(surface)) throw new CommandError(`${def.label} is not offered for this surface`);
      if (choice.color !== undefined && (!def.paintable || !/^#[0-9a-fA-F]{6}$/.test(choice.color))) throw new CommandError('colour must be #rrggbb on a paintable finish');
      x.finishes ??= {};
      x.finishes[surface] = choice.color ? { id: choice.id, color: choice.color.toLowerCase() } : { id: choice.id };
    },
  };
}

/** The same finish on every container that has the surface. One undo step. */
export function setFinishOnAll(surface: FinishSurface, choice: FinishChoice | null): Mutation {
  return {
    label: choice ? `Finish on all containers: ${FINISHES[choice.id]?.label ?? choice.id}` : 'Default finish on all containers',
    recipe: (d) => {
      const ids = Object.values(d.entities).filter((e) => e.kind === 'container' && finishSurfacesOf(e as Entity).includes(surface)).map((e) => e.id);
      if (!ids.length) throw new CommandError('there are no containers with this surface');
      for (const id of ids) setFinish(id, surface, choice).recipe(d);
    },
  };
}

/** Ground surface of the site around the design (null: grass, the default). One undo step. */
export function setSiteGround(ground: SiteGroundFinish | null): Mutation {
  return {
    label: ground ? `Site ground: ${FINISHES[ground]?.label ?? ground}` : 'Site ground: grass',
    recipe: (d) => {
      if (ground === null) {
        delete d.site;
        return;
      }
      if (!isSiteGround(ground)) throw new CommandError('unknown ground surface');
      d.site = { ground };
    },
  };
}
