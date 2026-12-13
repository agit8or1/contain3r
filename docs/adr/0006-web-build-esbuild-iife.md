# ADR 0006 — The Phase 2 editor is built with esbuild into a committed IIFE bundle

- Status: Accepted (Phase 2, 2026-12-12)
- Context: ARCHITECTURE.md proposed React + Vite. Contain3r must stay self-hostable with no
  server and must open from disk (file://), as the classic studio does. Vite's production
  output uses ES modules, which browsers block on file:// (CORS), and its dev server adds a
  dependency the app does not need at runtime.
- Decision:
  - `scripts/build-web.mjs` bundles `apps/web/src/main.tsx` with esbuild into one classic
    script (`apps/web/dist/app.js`, IIFE) plus `app.css`. The script also copies `index.html`, the vendored
    jsPDF and the Inter font. A banner names the bundled third-party code.
  - The output is committed, and `npm run check:web` fails CI when it is stale. The build is
    deterministic: the same input gives byte-identical output.
  - `npm run dev` rebuilds on change with inline source maps.
  - React (not Preact) and three.js are bundled. jsPDF is loaded on demand from `vendor/`.
- Consequences:
  - No dev server is needed. Any static host works, and so does a double-click on
    `apps/web/dist/index.html`.
  - The bundle is 1.0 MB minified, mostly three.js. Without ES modules, code-splitting 3D out of
    first load would need a second classic script. This is a known issue for Phase 3.
  - Vite can still be adopted later. The source has no esbuild-specific code.

- Amendment (2026-12-13, ADR 0020): the script and stylesheet have content-hashed names
  (`app.<hash>.js`, `app.<hash>.css`), written into `index.html` by the build; the build stays
  deterministic. `build-info.json` records the names.
