# Third-party notices

Contain3r is distributed under the MIT License ([LICENSE](LICENSE)). It includes or derives from
the third-party works below. Their copyright and permission notices are kept with the files
they apply to and are reproduced or referenced here as their licences require.

## Original project

Contain3r originated from the open-source
[Container Home Layout Tool](https://github.com/oasiseng/container_home_layout_tool) by
Oasis Engineering, released under the MIT License:

> Copyright (c) 2025 Oasis Engineering
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software
> and associated documentation files (the "Software"), to deal in the Software without
> restriction, including without limitation the rights to use, copy, modify, merge, publish,
> distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
> Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or
> substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
> BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
> NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
> DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

The inherited files and what changed are listed in [LICENSES.md](LICENSES.md). Contain3r is
independently maintained and is not affiliated with or endorsed by Oasis Engineering.

## Components shipped to the browser

| Component | Licence | Notice location |
|---|---|---|
| React, React DOM, scheduler | MIT, © Meta Platforms, Inc. and affiliates | `@license` comments in `apps/web/dist/app.*.js` |
| three.js (0.187.0 in the editor, r128 in the classic studio) | MIT, © three.js authors | bundle comments; header of `legacy/vendor/three.min.js` |
| Immer | MIT, © Michel Weststrate | bundle comments |
| RBush, quickselect | MIT / ISC, © Vladimir Agafonkin | bundle comments |
| zod (zod/mini) | MIT, © Colin McDonnell | banner of `legacy/vendor/contain3r-model.js` |
| jsPDF 2.5.1 and its embedded components | MIT, © James Hall, yWorks GmbH and contributors | header of `jspdf.umd.min.js` |
| fflate 0.8.4 | MIT, © Arjun Barrett | below |
| qrcode-generator 2.0.4 | MIT, © 2009 Kazuhiko Arase | header of `vendor/qrcode.js` |
| Arimo font (cut down to the characters used, embedded in PDFs) | SIL Open Font License 1.1, © The Arimo Project Authors | `fonts/Arimo-OFL.txt` |
| Inter 4.1 font | SIL Open Font License 1.1, © The Inter Project Authors | `fonts/Inter-LICENSE.txt` next to the font |

fflate:

> MIT License
>
> Copyright (c) 2026 Arjun Barrett
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## 3D textures and environments (CC0)

Texture sets in `apps/web/assets/textures/` and sky environments in `apps/web/assets/hdri/`
come from [ambientCG](https://ambientcg.com/) and [Poly Haven](https://polyhaven.com/), both
published under **CC0 1.0** (public domain dedication; no attribution required, credited here
anyway). They were resized to 512 px; some colour maps were converted to neutral grey so the
chosen paint colour tints them. Every set's asset id, page, download, retrieval date and SHA-256
is in [apps/web/assets/textures/manifest.json](apps/web/assets/textures/manifest.json); licence
evidence in [docs/legal/assets/README.md](docs/legal/assets/README.md). The asphalt-shingle and
standing-seam relief is drawn by code. No paid, trial or "editorial-only" assets are used.

Furniture models in `apps/web/assets/models/` (sofa, loveseat, armchair, coffee table, nightstand,
dresser, bookshelf, dining chair, desk, TV stand) come from [Poly Haven](https://polyhaven.com/)
under **CC0 1.0**; each model's page, authors, retrieval date and SHA-256 are in
[apps/web/assets/models/manifest.json](apps/web/assets/models/manifest.json). They were repacked
as single GLB files with textures at 512 px. Pipeline: [docs/ASSET-PIPELINE.md](docs/ASSET-PIPELINE.md).

## Server components

Fastify, node-postgres and @node-rs/argon2 with their dependencies (MIT, ISC, BSD-2-Clause,
BSD-3-Clause), installed from npm; not committed. PostgreSQL (PostgreSQL License) is installed
from the operating system. Details: [docs/THIRD-PARTY.md](docs/THIRD-PARTY.md).

## Data

- **ENERGY STAR certified-product data**, U.S. Environmental Protection Agency, from
  [data.energystar.gov](https://data.energystar.gov/) (public open data). Small dated snapshots
  in `packages/catalog/test/sourced/` are used as test evidence; each record keeps its dataset
  id, record id and source URL. ENERGY STAR is a registered trademark of the U.S. EPA; its use
  here describes certification status only and implies no endorsement.
- No supplier catalogs, supplier prices, quotations, product photography or manufacturer
  documents are included. Data imported by an installation stays in that installation's
  database, outside the repository.
- Building-code requirements are cited by section and linked to their official publishers. The draft rules in
  `data/rules/` hold short excerpts and paraphrases of single requirements, not the code.

## Development tools

Vitest, Playwright, ESLint, TypeScript, esbuild, Prettier, fast-check, fake-indexeddb
(Apache-2.0), axe-core and @axe-core/playwright (MPL-2.0) and lightningcss (MPL-2.0) are used
only to build and test and are not distributed.
