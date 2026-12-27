# 003: Mutation testing

Evaluated 2026-12-22. "Measured" means run here on that day.

- **Need:** before a release, know which changes to the library's code no test would notice. Line coverage (95 %) says
  only that a line ran.
- **Candidates:** StrykerJS 10.1.1, which reads TypeScript and Svelte components and runs Vitest; mutants made by hand, as
  the reviews of single changes do, which nobody does for a whole library.
- **Decision:** `@stryker-mutator/core` and `@stryker-mutator/vitest-runner`, both pinned to one version (`10.2.0`), development only.
  - No install script; every licence that comes with it is on the allow list.
  - It runs by hand (`pnpm run mutation`) and gates nothing: a surviving mutant is a question for a reader, not a failure.
  - The two modules that need WebGL2 are left out, as they are from the coverage: the browser specs prove them.
  - It cannot read `{@const { a, b } = ...}` in a component (measured), so a component names the object instead.
- **Security:** two packages it brings have moderate advisories (`qs` 6.15.1 and `minimatch` 10.2.6, denial of service).
  `pnpm-workspace.yaml` overrides both with patched versions. They run only in a mutation run and do not ship.
- **Leaving it:** delete the two packages, `stryker.config.mjs`, `vitest.mutation.config.ts`, the script and the overrides.
- **Reopens when:** Stryker takes the patched versions itself: then the overrides go.
