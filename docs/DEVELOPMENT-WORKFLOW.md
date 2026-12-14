# Development workflow

Adopted 2026-12-14 (owner's master directive §22/§26). Applies to every milestone.

## Repository

- GitHub: `agit8or1/contain3r`, **private**. Never make it public without the owner's separate
  approval. Default branch `main`.
- Independent project: not a GitHub fork; never add the original Oasis repository as a remote or
  synchronise with it (the original is local tag `oasis-original-import`).
- Never force-push over remote work, never `git push --mirror`, never rewrite published history.
- Feature branches for substantial changes; merge verified milestones into `main` promptly.

## Per-milestone steps

1. Inspect the current state (git status, `npm run status`, open items in the handoff).
2. Tag a checkpoint before risky changes: `git tag checkpoint/pre-<change>-YYYYMMDD`.
3. Implement; add tests (golden fixtures are hand-checked independently).
4. `npm run ci` (lint, typecheck, unit, bundle checks, E2E, perf, audit); fix regressions.
5. Verify database migrations (API tests run them on a fresh database).
6. Update documentation, `CHANGELOG.md`, `release.json` version, and
   `docs/status/acceptance.json` (a status changes only with its evidence).
7. `npm run status:graphics` (README graphics), `node scripts/check-docs.mjs`.
8. Secret scan before pushing: `gitleaks git . --redact && gitleaks dir . --redact`.
9. Commit locally (attribution trailer), push `main` to GitHub, confirm the remote hash matches.
10. `npm run deploy` to the local development instance (assigns the build number, checks API
    health); verify in the browser.
11. Report: version, build, local and remote commit, visibility, milestone %, development %,
    testing %, release readiness %, features, tests, blockers, integrations, real product count,
    verified price count, next milestone.

## Never

- Publish the repository, buy services, start paid subscriptions or incur provider charges.
- Send external communications or place orders.
- Commit secrets, runtime data (`$CONTAIN3R_HOME`), databases, backups, supplier data that may
  not be redistributed, or personal projects.
- Expose development infrastructure (addresses, host names) in repository documents.
- Deploy from GitHub Actions to the private development host.
- Publish installation instructions before the installer passes clean-system tests.
