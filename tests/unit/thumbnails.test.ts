import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { THUMB_IDS, thumbKey } from '../../apps/web/src/view3d/thumbs';

const DIR = resolve(__dirname, '../../apps/web/assets/thumbs');
const manifest = JSON.parse(readFileSync(resolve(DIR, 'manifest.json'), 'utf8')) as Record<string, string>;

describe('library pictures', () => {
  it('every catalog item has a picture', () => {
    expect(Object.keys(manifest)).toEqual([...THUMB_IDS]);
    for (const id of THUMB_IDS) {
      expect(existsSync(resolve(DIR, `${id}.webp`)), id).toBe(true);
      expect(statSync(resolve(DIR, `${id}.webp`)).size, id).toBeGreaterThan(200);
    }
  });
  it('each was drawn from the geometry the item has now (else: node scripts/thumbnails.mjs)', () => {
    for (const id of THUMB_IDS) expect(thumbKey(id), id).toBe(manifest[id]);
  });
});
