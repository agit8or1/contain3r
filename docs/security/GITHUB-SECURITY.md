# GitHub security features

The repository is public on a personal account, so GitHub's own security features are free for it. The checks below run in
`.github/workflows/security.yml` whether or not those features are switched on. No paid feature is enabled without the
owner's authorisation.

| Feature | On a public repository | What Contain3r uses |
|---|---|---|
| Secret scanning and push protection | free; not switched on yet | Gitleaks on every push and weekly, full history, redacted output; also run locally before each push |
| Code scanning (CodeQL) | free; not switched on yet | ESLint (including `no-unsanitized`), TypeScript strict mode, unit and browser tests |
| Dependency review action | free; not switched on yet | `npm audit --omit=dev --audit-level=high` fails the build; full audit reported |
| Dependabot alerts and version updates | free | enabled through `.github/dependabot.yml` (npm and Actions, weekly) |
| Private vulnerability reporting | free; not switched on yet | described in SECURITY.md |
| SBOM | free (npm) | CycloneDX SBOM artifact from `npm sbom` |
| Workflow security | free | least-privilege `permissions`, actions pinned to commit hashes, `persist-credentials: false`, actionlint |

Checked 2026-12-27: secret scanning, push protection, CodeQL, dependency review and private vulnerability reporting can be
switched on by the owner in the repository settings, and should be.
