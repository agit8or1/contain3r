# ADR 0020 — Version, build number, update detection and computed development status

- Status: Accepted (2026-12-13, owner directive "Version and build tracking").
- Context: The owner must be able to see which version runs in the browser, have every deployment
  numbered, get a refresh that reliably loads the latest deployment, be told about a newer one
  without losing work, and see progress computed from documented acceptance criteria, never
  typed-in percentages. The committed `apps/web/dist` must stay deterministic (ADR 0006,
  `npm run check:web`) and the app must keep working from `file://`.
- Decision:
  - **Semantic version** lives in `release.json` (with the current phase) and `package.json`;
    a unit test keeps them equal. The prerelease tag sets the channel: `-dev` development,
    `-beta`/`-rc` beta, none stable. Minor = feature milestone, patch = fixes.
  - **Build number** is not in the repository. `scripts/deploy.mjs` assigns `previous + 1` and
    records it in `$CONTAIN3R_HOME/deploy-state.json` (default `~/contain3r-data`, outside the web
    directory) **only after** it has verified over HTTP that the server returns the new
    `version.json`, an `index.html` that loads the new script, and the script itself.
  - **version.json** (written next to the app at deploy time, git-ignored) carries version,
    channel, phase, build, commit (`+` when deployed with uncommitted changes), time, the hashed
    script name, the configured backend URL and the last 20 deployments.
  - **Cache invalidation:** the build emits content-hashed `app.<hash>.js` / `app.<hash>.css`
    (deterministic: same sources, same names). `index.html` is small and revalidated; the
    update reload navigates to `index.html?build=N`, a URL no cache holds. `version.json` is
    fetched with `cache: 'no-store'` and a query string. Deployments into a separate web
    directory keep the scripts of the last five builds so open pages keep working.
  - **Update detection:** the app polls `version.json` every 60 s and when the tab becomes
    visible. A different script name means a newer deployment: a banner and a dot on the
    version button. **Save and reload** waits for any drag to finish, flushes the autosave, and
    reloads only if the autosaver reports `saved`; otherwise it shows "Update postponed" and
    leaves the page as it is. Without browser storage it asks the user to save to a file.
  - **Development status** is computed by `scripts/project-info.mjs` from
    `docs/status/acceptance.json`: each criterion has text, source, status (`met`, `partial`,
    `open`) and evidence files; met = 1, partial = ½ (needs a note saying what is missing),
    open = 0. The build fails if a met or partial criterion has no evidence or names a file
    that does not exist. The result and the recent changelog (parsed from docs/CHANGELOG.md)
    are bundled at build time, so About works offline and from disk.
- Consequences: editing `release.json`, `acceptance.json` or `CHANGELOG.md` changes the bundle,
  so `npm run build:web` must be re-run before committing (enforced by `check:web`). From disk
  the app shows "local build" and does not check for updates. A status percentage changes only
  together with the test or document that proves it.
