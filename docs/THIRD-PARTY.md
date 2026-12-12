# Third-party software

Third-party components that ship with Contain3r, or that it serves to the browser.
Every file is vendored, so the app makes no CDN or font-service requests.

| Component | Version | Licence | Where | Notes |
|---|---|---|---|---|
| Oasis Container Home Studio | as of `a894569` | MIT, © 2025 Oasis Engineering | `legacy/` (derived from), `LICENSE` | The upstream project. Its copyright notice must be kept. |
| Three.js | r128 | MIT | `legacy/vendor/three.min.js` | Global build. Upgrade planned for Phase 3 (ARCHITECTURE.md). |
| jsPDF | 2.5.1 | MIT, © 2010-2021 James Hall, yWorks GmbH and contributors. The file's `@license` header lists its embedded components. | `legacy/vendor/jspdf.umd.min.js` | PDF export. |
| Inter (variable) | 4.1 | SIL Open Font License 1.1 | `legacy/vendor/fonts/InterVariable.woff2`, `Inter-LICENSE.txt` | Replaces the Google Fonts request. |
| zod (zod/mini) | 4.x | MIT | bundled inside `legacy/vendor/contain3r-model.js` | Import validation. A banner at the top of the bundle carries the zod copyright and licence notice (set in the `build:model` script). |

Removed in Phase 1: **html2canvas 1.4.1** (MIT). The original app loaded it but never used it.

Development-only tools (Vitest, Playwright, ESLint, TypeScript, esbuild, fast-check,
Prettier) are not distributed. Their licences are recorded in `package-lock.json`.
