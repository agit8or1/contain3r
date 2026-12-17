# Licences of vendored 3D assets

Checked 2026-12-17 for the realistic-renderer directive (§5, §17). Every texture and environment
map the app ships is listed with its source URL, asset id, licence, retrieval date and SHA-256 in
[apps/web/assets/textures/manifest.json](../../../apps/web/assets/textures/manifest.json)
(written by `scripts/assets/fetch-textures.mjs`). Nothing is loaded from these sites at run time.

## ambientCG (textures)

Source page: https://docs.ambientcg.com/license/ (https://ambientcg.com/license redirects there),
retrieved 2026-12-17. Excerpt:

> All ambientCG assets are provided under the Creative Commons CC0 1.0 Universal License. This
> applies to the downloadable asset files and the material preview renders shown for each asset on
> the site. […] You can copy, modify, distribute and perform the assets, even for commercial
> purposes, all without asking permission. You can include the raw files in your project […]

The licence covers every asset on the site, so each ambientCG entry in the manifest is CC0-1.0.
The ambientCG API (`/api/v2/full_json`) returns no per-asset licence field; the site-wide licence
above is the evidence.

## Poly Haven (textures and HDR environments)

Source page: https://polyhaven.com/license, retrieved 2026-12-17. Excerpt:

> [The assets (HDRIs, textures and 3D models)] on this site are the original work of Poly Haven
> staff, or artists who willingly and directly donate/sell their work to Poly Haven. Our assets
> are all licensed as CC0, which is effectively Public Domain even in jurisdictions that do not
> support the Public Domain.

## Procedural textures

Asphalt shingles and standing-seam metal have no suitable CC0 scan in either library; they are
drawn at run time by `apps/web/src/view3d/textures.ts` (original work of this project, MIT).

## Not used

Assets from other 3D sites were not used: their licences differ per asset and many forbid
redistribution. Credit is not required by CC0; the sources are named here and in
THIRD_PARTY_NOTICES.md as a courtesy.
