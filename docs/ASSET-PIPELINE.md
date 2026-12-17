# 3D asset pipeline

How textures, skies and furniture models get into Contain3r (realistic-renderer directive §5, §6).
Decision record: [ADR 0022](adr/0022-realistic-renderer.md).

## Rules

- **Free, CC0 only.** ambientCG and Poly Haven publish everything under CC0 1.0. No paid, trial,
  "editorial" or attribution-required assets. Licence evidence: [legal/assets](legal/assets/README.md).
- **Vendored, never fetched at runtime.** Files live in `apps/web/assets/` and are served by the
  app's own server beside `dist/` (`scripts/deploy.mjs` copies the folder). The page's
  Content-Security-Policy (`connect-src 'self'`) would block anything else.
- **Recorded.** Every file is listed in a manifest with its source page, asset id, author (models),
  licence, retrieval date and SHA-256; `render3d/test/materials.test.ts` and `models.test.ts` fail
  if a file is missing, changed or unlisted.
- **Small.** Textures 512 px JPEG (PNG only where there is transparency). Today: 7.3 MB of
  textures and skies, 4.0 MB of models.
- The design's dimensions always win: a model is fitted to the item's footprint.

## Textures and skies

```
LD_LIBRARY_PATH=~/chromium-libs/usr/lib/x86_64-linux-gnu node scripts/assets/fetch-textures.mjs [--only key,key] [--force]
```

`TEXTURE_SOURCES` in the script maps a texture key (used by `MATERIAL_SPECS` in
`packages/render3d/src/materials.ts`) to an ambientCG or Poly Haven set. The script downloads the
1k set, resizes each map in headless Chromium, turns colour maps of paintable finishes into neutral
grey (so the chosen colour tints them) and writes `apps/web/assets/textures/<key>/<map>.jpg` plus
`manifest.json`. `HDRI_SOURCES` gives the day and dusk skies (`apps/web/assets/hdri/`).

To add a finish: add it to `FINISHES` (`packages/model/src/v4/finishes.ts`), give it a spec in
`MATERIAL_SPECS`, add a texture source if it needs one, run the script, then add its mean colour
to `TEXTURE_MEAN` (used when textures are off).

## Furniture models

```
LD_LIBRARY_PATH=~/chromium-libs/usr/lib/x86_64-linux-gnu node scripts/assets/fetch-models.mjs [--only sofa,desk] [--force]
```

`MODEL_SOURCES` maps a furniture type (`FURNITURE_DEFS`) to a Poly Haven model. The script
downloads the glTF with 1k textures into a fresh temporary folder (checking each file's MD5),
re-encodes the textures at 512 px and packs JSON, buffers and images into one GLB
(`apps/web/assets/models/<type>.glb`), then records it in `manifest.json` with its triangle count.
It needs no tools beyond Node and the Playwright Chromium already used by the tests.

In the app, `apps/web/src/view3d/models.ts` loads a type's GLB the first time the design contains
that type in Realistic or Presentation; `render3d/src/models.ts` bakes it into unit-box parts
(`normaliseModel`) and places it from the item (`furnitureModelParts`): the long side along the
footprint's long side, width and depth filling the footprint, height in the model's proportions,
the front facing away from the wall the samples put the item against. Types without a model, and
Design mode, keep the plain box. A model's `yawDeg` in the script turns one whose front is not +z.

### Blender and glTF Transform (optional)

The directive keeps Blender and glTF Transform as tools of the pipeline. Neither is required for
the assets above, and neither is installed on the development machine, so no step depends on them
and none has been run here. When a model needs editing (a new item, a lighter version, a model
from a scan):

1. Model or clean up in Blender (free). Real-world scale (1 unit = 1 m), front towards −Y in
   Blender (+Z in glTF), origin at floor level, one material per surface, textures ≤ 1k.
2. Export *glTF Binary (.glb)* with "+Y up".
3. Optionally optimise with glTF Transform (free, MIT): `npx @gltf-transform/cli optimize in.glb
   out.glb --texture-size 512` (adds a dependency on npm; review its licence and output first).
4. Put the file in `apps/web/assets/models/<type>.glb`, add a manifest entry by hand (source,
   author, licence CC0-1.0 or own work, date, triangles, SHA-256) and run the unit tests.

Only CC0 or own work goes into the repository.
