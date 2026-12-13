# Licences and origin of components

Contain3r is released under the **MIT License** ([LICENSE](LICENSE)). The licence text and the
copyright notice "Copyright (c) 2025 Oasis Engineering" are kept unchanged, as the MIT License
requires. Contain3r is an independent project; it is not affiliated with or endorsed by Oasis
Engineering.

## 1. Inherited from Oasis Container Home Studio

The original project was imported at commit `a894569` (local tag `oasis-original-import`) from
`github.com/oasiseng/container_home_layout_tool`. Inherited material:

| Original file | Where it lives now | Changes |
|---|---|---|
| `index.html` (single-file studio) | `legacy/index.html`, `legacy/app.js`, `legacy/app.css` | Split into files, XSS and robustness fixes, rebrand with attribution (Phase 1, ADR 0003); calculations moved to `packages/model` |
| Container size and cost tables | `packages/model/src/legacy/` | Prices relabelled "unsourced placeholder allowances" (ADR 0002) |
| `container_home_layout_tool.md`, `README.md` | history only (see the tag) | Replaced by Contain3r documentation |
| `LICENSE` | `LICENSE` | Unchanged |

## 2. Developed independently for Contain3r

Everything else, including: `packages/model/src/v4` (design model), `packages/geometry`,
`packages/editor-core`, `packages/engine`, `packages/render2d`, `packages/render3d`,
`packages/catalog`, `apps/web`, the test suites in `tests/` and `packages/*/test`, the audit
and performance harnesses, and all documentation under `docs/` and the top-level `*.md` files
(except `LICENSE`). These are also MIT-licensed under the same `LICENSE` file.

## 3. Third-party components

Runtime and development dependencies and their licences are listed in
[docs/THIRD-PARTY.md](docs/THIRD-PARTY.md) (three.js MIT, React MIT, Zod MIT, Immer MIT,
jsPDF MIT, and others). New dependencies must be FOSS-licensed and compatible with
self-hosting; record them there.

## 4. Data

No third-party product, price or code data is bundled. Test fixtures that look like products
or prices are synthetic and marked `synthetic: true`. Building-code text is not reproduced;
rules cite sections and link to official sources (BUILDING-CODES.md).
