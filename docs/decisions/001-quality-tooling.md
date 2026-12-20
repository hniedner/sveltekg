# 001: Quality tooling

Evaluated 2026-12-20. Each tool is a standard one called from `package.json`'s `static` script or ESLint's config;
the repository keeps no check script of its own. All four are MIT, have no install script (`npm view`), and are the
versions already in use in the owner's SvelteDT package.

## Complexity

- **Need:** functions small enough to test and review; a failing check, not a guideline.
- **Decision:** ESLint's own `complexity` rule: 5 in library code (`src/lib` outside its test files), its documented
  default of 20 (eslint.org, rules/complexity) in scripts, the test site and tests. No dependency.
- **Limit:** the rule scores functions, not a component's markup blocks, so logic belongs in `.ts` and `.svelte.ts`
  modules.

## Test lint

- **Need:** a test that cannot fail (no assertion, skipped, focused, an `expect` without a matcher, a fixed wait)
  is caught before review.
- **Candidates:** review alone; `@vitest/eslint-plugin` and `eslint-plugin-playwright`, each maintained beside its
  runner's ecosystem.
- **Decision:** both plugins, a named list of rules each (`eslint.config.mjs`). Module mocks (`vi.mock`,
  `vi.doMock`) are refused: such a test proves the mock.

## Browser floor

- **Need:** an API above the support floor is flagged. The floor is Chrome and Edge 114, Firefox 128, Safari 17.
- **Decision:** two checks, one per kind of API.
  - Browser APIs: `eslint-plugin-compat`, recommended, with the floor in its settings, on the library and the test
    site's page. It knows only part of the platform's APIs.
  - The language's built-ins: the type check's `lib` stops at ES2023 (`tsconfig.json`), so a later one
    (`Object.groupBy`, `Promise.withResolvers`) is a type error. The plugin's data does not hold those two (measured,
    7.0.2). One ES2023 feature is not held: a symbol as a key of a `WeakMap`, `WeakSet` or `WeakRef`, which no
    Firefox accepts; review reads it.
  - No browser of the floor runs in CI; the tests run the current Chromium, Firefox and WebKit.

## Duplication

- **Need:** a new block that repeats an existing one fails.
- **Candidates:** jscpd 5 (native, no install script); fallow 3 (duplication plus complexity and dead code, which
  would repeat ESLint's rule).
- **Decision:** `jscpd .` over every non-test `.ts`, `.mjs` and `.js` file, any clone fails (`.jscpd.json`). Svelte
  components are left out: jscpd does not name a component as one source, so review reads duplicated markup.

## Coverage

- **Decision:** Vitest's V8 coverage, 95 % of `src/`'s lines, a file no test imports counted at 0 %
  (`vitest.config.ts`). The browser specs are not measured.

## Not taken yet

Stylelint (with the stylesheet's first real rules), a size budget, a consumer install test, an API reference and
mutation testing (with the first release candidate). Each is added when the code it protects exists.
