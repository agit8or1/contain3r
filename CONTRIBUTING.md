# Contributing to Contain3r

Thank you for helping. Contain3r is a planning tool people may rely on to build a home, so the
bar is accuracy and honesty first.

## Ground rules

- **Never invent data.** No made-up prices, product specifications, inventory, code
  references or engineering quantities. A number without a source is shown as missing.
  Engineering-dependent items are `preliminary-engineering` and carry a checklist item.
- **Products and prices need provenance.** Test fixtures are marked `synthetic: true`. Real
  records keep their source, date and verification level.
- **Supplier data only through authorised routes**: official APIs with the owner's account,
  files the owner is allowed to import, or manual entry. No scraping, no bypassing terms.
- **No raw HTML.** Use React or the escaping `html` tag; ESLint enforces it.
- **Every change is tested**: unit tests for logic, golden fixtures for quantities (checked by
  hand, independently), Playwright for user-visible behaviour.
- **Never commit secrets**, runtime data, databases, backups or personal projects. Runtime
  data lives in `$CONTAIN3R_HOME`, outside the repository.

## Development setup

```sh
npm ci
npx playwright install chromium
npm run ci        # lint, typecheck, unit tests, bundle checks, browser tests, performance, audit
```

Run `npm run typecheck` from the root. Both compiler passes must succeed for the web and API projects.
The root compiler remains on 6.0 for typescript-eslint. The private `tools/typecheck` workspace
uses TypeScript 7 from the same lockfile. Run `npm ci` with workspaces enabled and normal peer
dependency checks. The native platform packages are development dependencies only.

Useful scripts: `npm test`, `npm run e2e`, `npm run build:web`, `npm run status`
(development status), `npm run status:graphics` (regenerate the README graphics after
changing `docs/status/acceptance.json`). See [DEVELOPMENT.md](DEVELOPMENT.md) and
[TESTING.md](TESTING.md).

## Pull requests

1. Branch from `main`. Keep each pull request to one change.
2. Update tests, `CHANGELOG.md` and any document the change affects.
3. If a feature changes status, update `docs/status/acceptance.json` with its evidence and run
   `npm run status:graphics`.
4. `npm run ci` must pass. CI also runs the secret scan, licence check and status-graphic check.

## Reporting problems

Bugs and ideas: GitHub issues. Security problems: privately, see [SECURITY.md](SECURITY.md).

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).
