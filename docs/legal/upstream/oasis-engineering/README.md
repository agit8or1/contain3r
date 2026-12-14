# Upstream licensing evidence: Oasis Engineering

This directory preserves the evidence that the work Contain3r originated from was released by
its author under the MIT License, and how and when Contain3r obtained it. It is a permanent
record: **existing snapshots are never modified or deleted**. Later observations are added as
new dated snapshots (`node scripts/capture-upstream-evidence.mjs --archive <dir outside the repo>`),
and the new entry is appended to [`index.json`](index.json).

## Original work

| | |
|---|---|
| Original developer | Oasis Engineering (GitHub `oasiseng`) |
| Original project | Container Home Layout Tool (the application is titled "Oasis Container Home Studio") |
| Repository | https://github.com/oasiseng/container_home_layout_tool |
| Licence | MIT License, `LICENSE` file, "Copyright (c) 2025 Oasis Engineering" |
| GitHub licence detection | MIT (`spdx_id: MIT`) for the repository and for `LICENSE` |

## Verified identifiers

Each identifier was checked independently against GitHub on 2026-12-14 (UTC) through the public
GitHub API, against the raw file bytes and against Contain3r's own Git history.

| Identifier | Value | Verified by |
|---|---|---|
| Licence creation commit | `af740cdc6caa5a363c41baac02d2617db5032bf4`, "Create LICENSE", Oasis Engineering, 2025-07-19T11:32:53Z, GitHub-verified signature | API: the commit adds `LICENSE` with blob `ff488ad…`; it is the only commit that ever touched `LICENSE`; it is present in Contain3r's history |
| Original LICENSE blob | `ff488ade23dc2bd8b3f417cb67339ef259c26508` (1,074 bytes, SHA-256 `1ff344a6db2519d3…`, full value in the snapshot's `manifest.json`) | the git blob id was recomputed from the downloaded bytes at the creation commit, at the snapshot commit and at the current HEAD; all three match |
| Upstream snapshot (source acquisition commit) | `a8945695fab60d5a459306df6d539515a6f01b05`, "Add files via upload", 2026-05-28T12:56:46Z | API; it is the commit tagged `oasis-original-import` in Contain3r, so it is the exact source Contain3r was built from |
| Current upstream HEAD at capture | `a8945695fab60d5a459306df6d539515a6f01b05` (unchanged since acquisition) | API |

**Acquisition.** Contain3r's history starts from the upstream history up to and including
`a894569` (tag `oasis-original-import`). The first Contain3r commit (`fdb21fb`, "Prepare Contain3r
development environment") was made on 2026-12-12T19:21:32Z. The upstream history before that
point, including `af740cd`, is kept unchanged in Contain3r's repository.

## Snapshots

| Snapshot (UTC) | Contents | Checks |
|---|---|---|
| [`2026-12-14T230330Z`](snapshots/2026-12-14T230330Z/) | the four upstream files at `a894569` byte for byte (`files/`), `LICENSE` at the creation commit and at HEAD, GitHub API metadata (`github-api/`), four full-page browser screenshots of the live GitHub pages (`screenshots/`), `manifest.json` (source URL, UTC acquisition time, size, SHA-256 and git blob id of every item), `SHA256SUMS` | 7 of 7 passed |

The screenshots are real captures of github.com by Playwright/Chromium at the times recorded in
`manifest.json`; they are not recreated or edited. A copy of each snapshot is also kept outside
the repository in the owner's evidence archive.

## Observed inconsistency (reported, licence unchanged)

The upstream `LICENSE` file is the MIT License, and GitHub detects it as MIT. However, the
upstream `README.md` ("## License: Unlicensed. For custom licensing, contact Oasis Engineering.")
and `container_home_layout_tool.md` ("This project is unlicensed…") say the project is
unlicensed. Both statements are visible together in screenshot `01-repository-home.png`.

Contain3r relies on the MIT grant in the `LICENSE` file, which was added deliberately by the
author in its own commit (`af740cd`) and has never been changed or withdrawn. That grant is
irrevocable for the copies obtained under it. The owner may wish to confirm the intended licence
with Oasis Engineering; nothing has been changed because of this note. See also
[LICENSES.md](../../../../LICENSES.md).

## How Contain3r meets the MIT conditions

- `LICENSE` keeps the original copyright line and permission notice verbatim and adds
  "Copyright (c) 2026 Dewey Straughn" for Contain3r's own work.
- The licence ships with every build and deployment (`LICENSE.txt`, together with
  `THIRD_PARTY_NOTICES.txt`).
- The original developer is acknowledged near the top of `README.md` and on the application's
  About page.
- `scripts/check-notices.mjs` (run in CI) fails if any of these notices are removed or altered,
  or if a preserved evidence file changes.

## Separate third-party obligations

The original work loaded these libraries from CDNs rather than bundling them. Each has its own
licence, which Contain3r meets separately wherever it ships a copy:

| Library (as referenced by the original) | Licence | In Contain3r |
|---|---|---|
| Three.js r128 | MIT | bundled (npm `three`), notice in THIRD_PARTY_NOTICES.md |
| jsPDF 2.5.1 | MIT | bundled (npm `jspdf`), notice in THIRD_PARTY_NOTICES.md |
| html2canvas 1.4.1 | MIT | not used |
| Interact.js (older version of the original) | MIT | not used |
| Inter typeface (Google Fonts) | SIL Open Font License 1.1 | self-hosted; `fonts/Inter-LICENSE.txt` ships with the build |

The full list of shipped third-party components and their notices is in
[THIRD_PARTY_NOTICES.md](../../../../THIRD_PARTY_NOTICES.md) and is checked by
`scripts/check-licenses.mjs`.
