# Third-party software

Third-party components that ship with Contain3r, or that it serves to the browser.
Every file is vendored, so the app makes no CDN or font-service requests.

| Component | Version | Licence | Where | Notes |
|---|---|---|---|---|
| Oasis Container Home Studio | as of `a894569` | MIT, © 2025 Oasis Engineering | `legacy/` (derived from), `LICENSE` | The upstream project. Its copyright notice must be kept. |
| Three.js | r128 | MIT | `legacy/vendor/three.min.js` | Global build. Upgrade planned for Phase 3 (ARCHITECTURE.md). |
| jsPDF | 2.5.1 | MIT, © 2010-2021 James Hall, yWorks GmbH and contributors. The file's `@license` header lists its embedded components. | `legacy/vendor/jspdf.umd.min.js` | PDF export. |
| Inter (variable) | 4.1 | SIL Open Font License 1.1 | `legacy/vendor/fonts/InterVariable.woff2`, `Inter-LICENSE.txt` | Replaces the Google Fonts request. |
| Arimo | Google Fonts `main`, retrieved 2026-12-27 | SIL Open Font License 1.1, © The Arimo Project Authors (no reserved name) | `apps/web/assets/fonts/`, `Arimo-OFL.txt`; served as `apps/web/dist/vendor/pdf-fonts.js` | Embedded in the PDFs. **Modified**: static regular, bold and italic cut to the characters used, by `scripts/fonts/make-pdf-fonts.py` from `Arimo[wght].ttf` (SHA-256 `e43898b143ec826ac8cb4034816458a7047fbe0836558de2a1f8c6223ae3e0ca`) and `Arimo-Italic[wght].ttf` (`a80fc54fd0233c1dfe298577c4d00f5ae81d5bb83510975e473c47e699b7f4ed`). |
| zod (zod/mini) | 4.x | MIT | bundled inside `legacy/vendor/contain3r-model.js` | Import validation. A banner at the top of the bundle carries the zod copyright and licence notice (set in the `build:model` script). |
| React, React DOM | 19.3.1 | MIT, © Meta Platforms, Inc. and affiliates | bundled in `apps/web/dist/app.<hash>.js` | UI of the Phase 2 editor. Includes `scheduler` 0.28.0 (MIT). |
| Immer | 11.2.14 | MIT, © Michel Weststrate | bundled in `apps/web/dist/app.<hash>.js` | Patches for undo/redo and change tracking (ADR 0007). |
| RBush | 4.0.1 | MIT, © Vladimir Agafonkin | bundled in `apps/web/dist/app.<hash>.js` | R-tree spatial index. Includes `quickselect` 3.0.0 (ISC, © Vladimir Agafonkin). |
| three.js | 0.187.0 | MIT, © three.js authors | bundled in `apps/web/dist/app.<hash>.js` | 3D preview of the Phase 2 editor (the classic studio keeps r128). Includes `OrbitControls`, `HDRLoader` and `BufferGeometryUtils` from its examples. |
| fflate | 0.8.4 | MIT, © Arjun Barrett | bundled in `apps/web/dist/app.<hash>.js` | ZIP packaging of the Word (DOCX) and Excel (XLSX) reports. |
| qrcode-generator | 2.0.4 | MIT, © 2009 Kazuhiko Arase | served as `apps/web/dist/vendor/qrcode.js` (unmodified `dist/qrcode.js`, licence header kept), loaded with the first PDF | QR codes in shopping-list PDFs. "QR Code" is a registered trademark of DENSO WAVE INCORPORATED. |
| jsPDF, Inter | as above | as above | copied into `apps/web/dist/vendor/` and `apps/web/dist/fonts/` by `npm run build:web` | Same files as the classic studio. |

| ambientCG and Poly Haven texture sets, 2 Poly Haven HDR skies | retrieved 2026-12-17 | CC0 1.0 | `apps/web/assets/textures/`, `apps/web/assets/hdri/` (served beside `dist/`) | Material library of the realistic renderer. Per-file source, id, date and SHA-256 in `apps/web/assets/textures/manifest.json`; fetched by `scripts/assets/fetch-textures.mjs`; licence evidence in `docs/legal/assets/README.md`. 7.3 MB. |
| Poly Haven furniture models (10) | retrieved 2026-12-17 | CC0 1.0 | `apps/web/assets/models/*.glb` | Drawn in place of furniture boxes in Realistic and Presentation. Authors, pages and SHA-256 in `apps/web/assets/models/manifest.json`; fetched and repacked by `scripts/assets/fetch-models.mjs` (no extra tools). 4.0 MB. `GLTFLoader` from three.js examples (MIT) loads them. |

Removed in Phase 1: **html2canvas 1.4.1** (MIT). The original app loaded it but never used it.

The editor bundle starts with a banner naming these components (set in `scripts/build-web.mjs`),
and esbuild keeps their `@license` comments at the end of `app.js`.

Development-only tools (Vitest, Playwright, ESLint, TypeScript, esbuild, fast-check,
Prettier, fake-indexeddb 6.2.9 (Apache-2.0), @axe-core/playwright 4.14.1 and axe-core (MPL-2.0))
are not distributed. All are free and open source. Their licences are recorded in `package-lock.json`.

## Server (apps/api)

The API server installs its dependencies from npm at build time; they are not committed.
Direct dependencies: **Fastify** 5 (MIT), **node-postgres** `pg` 8 (MIT), **@node-rs/argon2** 2
(MIT). Their full dependency tree (62 packages, checked 2026-12-14) is MIT (54), ISC (4),
BSD-3-Clause (3) and BSD-2-Clause (1). PostgreSQL itself is installed from the operating system
(PostgreSQL License).
