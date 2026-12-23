# 004: API reference

Evaluated 2026-12-22. "Measured" means run here on that day.

- **Need:** every export, prop and type with its description, readable on GitHub and never behind the code.
- **Candidates:** TypeDoc 0.28.20 with typedoc-plugin-markdown 4.14.1, which writes Markdown from the built declarations;
  sveld, which reads components but not the types and functions beside them; a page by hand, which falls behind.
- **Decision:** `typedoc` and `typedoc-plugin-markdown`, both pinned, development only. `pnpm run api` writes `docs/api/` from
  what the package ships; it is committed, and `gate:push` fails when it differs.
  - An export or prop without a description fails the run. `typedoc.json` lists the few fields whose name says it all.
  - No install script; every licence that comes with it is on the allow list (measured).
- **Security:** TypeDoc resolves `minimatch` 10.2.6, which has two moderate advisories: GHSA-g3hv-75wg-m249 (denial of service
  by a crafted pattern) and GHSA-c859-jr93-m5j4 (`escape()` output). There is no fixed 10.x, and TypeDoc fails with 11
  (measured: `matchOne is not a function`). It reads the patterns of `typedoc.json` alone, and nothing of it ships.
  The owner accepted both on 2026-12-22; `dependency-review.yml` allows them by their ids.
- **Leaving it:** delete the two packages, `typedoc.json`, `tsconfig.api.json`, the script and `docs/api/`.
- **Reopens when:** TypeDoc takes a fixed `minimatch`: then the exception for the two advisories goes.
