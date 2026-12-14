# GitHub security features

The repository is private on a personal account. Some GitHub security features need GitHub
Advanced Security (paid) on private repositories. No paid feature is enabled without the
owner's authorisation; the free alternatives below run in `.github/workflows/security.yml`.

| Feature | Private repository | What Contain3r uses |
|---|---|---|
| Secret scanning and push protection | needs Advanced Security | Gitleaks on every push and weekly, full history, redacted output; also run locally before each push |
| Code scanning (CodeQL) | needs Advanced Security | ESLint (including `no-unsanitized`), TypeScript strict mode, unit and browser tests |
| Dependency review action | needs Advanced Security | `npm audit --omit=dev --audit-level=high` fails the build; full audit reported |
| Dependabot alerts and version updates | free | enabled through `.github/dependabot.yml` (npm and Actions, weekly) |
| Private vulnerability reporting | free | described in SECURITY.md |
| SBOM | free (npm) | CycloneDX SBOM artifact from `npm sbom` |
| Workflow security | free | least-privilege `permissions`, actions pinned to commit hashes, `persist-credentials: false`, actionlint |

If the repository becomes public later (only with the owner's approval), CodeQL, secret
scanning and dependency review become free and should be switched on.
