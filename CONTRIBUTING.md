# Contributing

- Node as in `.node-version`, pnpm as in package.json's `packageManager`.
- `pnpm install`, then `pnpm gate` before a pull request. It runs, in order: Prettier, ESLint, the search for inline
  suppressions, svelte-check, jscpd, the test site's build, the unit tests with coverage (95 % of `src/`'s lines),
  the package check (`scripts/pack.sh`: publint and the tarball's file list against `package-files.txt`) and the
  browser specs. The browsers are installed once with `pnpm exec playwright install`.
- `pnpm run consumer` installs the packed package into a copy of `consumer/`, a SvelteKit application on the oldest
  Svelte of the peer range, outside of the repository, builds it, checks its types and opens it in the browsers. CI runs
  it for each engine.
- `pnpm run mutation` runs StrykerJS on the library's code. It gates nothing. Before a release it is run on the
  code that is new or changed since the last one (`pnpm run mutation --mutate <file>,<file>`, without tests and the
  drawing modules that `stryker.config.mjs` leaves out), and once on all of the library before 1.0 and before each
  later major version. Each mutant that survives is killed by a test or named equivalent, with its reason, in the
  release's pull request.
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

- A pull request is a draft while its author still works on it, and ready once the author's own tests and review are done.
  It is merged only when all checks are green, no review is running and no point is open.
- One pull request, one review, merged with a merge commit when CI's `gate` and `dependency-review` checks
  are green. A finding that is wrong
  behaviour is fixed in the pull request, test first.
- No check, script or workflow is added unless it is the smallest fix for a product defect or a security gap. A
  check is a standard tool called from a `package.json` script or a CI step.
- A new dependency gets a one-page evaluation in `docs/decisions/` first: need, candidates, licence, maintenance,
  size, security history, fit, the cost of building it ourselves and the cost of leaving it.
- A new version of a dependency is at least five days old before it is installed, by pnpm and by Dependabot alike.
  Where one pull request of Dependabot's updates several packages, its review reads each version change in
  `pnpm-lock.yaml`, not the title alone.
- A change to the public types or their descriptions changes the API reference: run `pnpm run api` and commit `docs/api/`.
- A new file in `src/lib` changes the tarball: run `pnpm run package` and commit `package-files.txt`.

## Release

A pull request runs `pnpm changeset version`, which sets the version and writes `CHANGELOG.md`. Once it is on `main`, CI
tags the commit, drafts the GitHub release and starts `.github/workflows/release.yml`, which waits for the maintainer's
approval in the `npm` environment, publishes by npm's trusted publishing and makes the release public.

Once, before the first release, in this order:

1. The repository's environment `npm`: the maintainer as required reviewer, deployment from tags `v*` only, and no
   bypass for administrators. The workflow stops where it asks nobody.
2. A first version of the package by hand, `0.0.0`, since npm sets a trusted publisher in the settings of a package that
   exists: the maintainer packs `main` (`pnpm run package`) and publishes the tarball.
3. npm's trusted publisher in the package's settings: this repository, the workflow `release.yml`, the environment `npm`,
   and `npm publish` allowed. With the environment left empty any branch with a workflow of that name could publish. It
   expires unless it publishes within two days, so it is set up when the release is ready to be approved.
