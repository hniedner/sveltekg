# Contributing

- Node as in `.node-version`, pnpm as in package.json's `packageManager`.
- `pnpm install`, then `pnpm gate` before a pull request. It runs, in order: Prettier, ESLint, svelte-check, the
  test site's build, the unit tests with coverage (95 % of `src/`'s lines), the package check (`scripts/pack.sh`:
  publint and the tarball's file list against `package-files.txt`) and the browser specs (`pnpm exec playwright
install` once, for the browsers).
- A change to what adopters get adds a changeset: `pnpm changeset`.
- A result is reported as pass, fail or could not check; a check that could not run is not a pass.
- Test data is synthetic.
