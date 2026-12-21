# Contributing

- Node as in `.node-version`, pnpm as in package.json's `packageManager`.
- `pnpm install`, then `pnpm gate` before a pull request. It runs, in order: Prettier, ESLint, the search for inline
  suppressions, svelte-check, jscpd, the test site's build, the unit tests with coverage (95 % of `src/`'s lines), the package check
  (`scripts/pack.sh`: publint and the tarball's file list against `package-files.txt`) and the browser specs. The
  browsers are installed once with `pnpm exec playwright install`.
- CI also scans a pull request's commits and their messages for secrets with gitleaks, pinned in
  `scripts/gitleaks.version`. It does the same for the commits pushed to `main`.
- ESLint holds a function in `src/lib` to a cyclomatic complexity of 5 (20 elsewhere), refuses tests that cannot
  fail and module mocks, and flags browser APIs above the support floor; jscpd refuses a copied block. The reasons
  are in `docs/decisions/001-quality-tooling.md`.
- A change to what adopters get adds a changeset: `pnpm changeset`.
- A result is reported as pass, fail or could not check; a check that could not run is not a pass.
- Test data is synthetic.

## Length limits

In `src/lib`, outside test files, a file has at most 300 lines and a function at most 50. Blank lines and comments
do not count. In a component the file limit counts the markup too, and an HTML comment counts.

## Inline suppressions

A comment does not switch a check off. `pnpm run suppressions` (`scripts/suppressions.sh`) searches the tracked files
and refuses:

- in code files: `svelte-ignore`, `@ts-expect-error`, `@ts-nocheck`, `jscpd:ignore`, `prettier-ignore` and the
  coverage ignore hints;
- in Markdown, HTML and YAML: Prettier's ignore comment;
- merge conflict markers;
- a tracked file that `.gitignore` hides.

ESLint ignores its own inline configuration, and typescript-eslint refuses `@ts-ignore`. The secret scan ignores
gitleaks allow comments and refuses a `.gitleaksignore`.

## Git hooks

Optional: `git config core.hooksPath .githooks` runs gitleaks and Prettier on each commit's staged files, and gitleaks
on its message. It needs gitleaks on `PATH`. CI scans the commits and checks the formatting without them.

With this setting, git runs any hook that a checked-out branch puts in `.githooks/`. Do not check out an unreviewed
branch in such a clone.

## How a change is made

- A change starts from an issue that names the behaviour a user or caller observes, sized under a day of work.
- Tests first, from the outside in: the test is seen to fail on an assertion before the code that makes it pass.
- A flaky test is a defect. A new or changed browser spec is run ten times with retries off before its pull request:

  ```sh
  pnpm exec playwright test <spec> --repeat-each 10 --retries=0
  ```

- One pull request, one review, merged with a merge commit when CI's `gate` and `dependency-review` checks
  are green. A finding that is wrong
  behaviour is fixed in the pull request, test first.
- No check, script or workflow is added unless it is the smallest fix for a product defect or a security gap. A
  check is a standard tool called from a `package.json` script or a CI step.
- A new dependency gets a one-page evaluation in `docs/decisions/` first: need, candidates, licence, maintenance,
  size, security history, fit, the cost of building it ourselves and the cost of leaving it.
- A new file in `src/lib` changes the tarball: run `pnpm run package` and commit `package-files.txt`.
