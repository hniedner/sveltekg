# 001: Quality tooling

Evaluated 2026-12-20. Each tool is a standard one called from `package.json`'s `static` script, ESLint's config or a
CI step. The one check script, `scripts/suppressions.sh`, is a few `git` searches. The four added dependencies are
MIT, have no install script (`npm view`), and are the versions already in use in the owner's SvelteDT package.

## Complexity

- **Need:** functions small enough to test and review; a failing check, not a guideline.
- **Decision:** ESLint's own `complexity` rule: 5 in library code (`src/lib` outside its test files), its documented
  default of 20 (eslint.org, rules/complexity) in scripts, the test site and tests. No dependency.
- **Limit:** the rule scores functions, not a component's markup blocks, so logic belongs in `.ts` and `.svelte.ts`
  modules.

## Length limits

- **Need:** a file or function too long to review in one reading fails.
- **Decision:** ESLint's own rules `max-lines` at 300 and `max-lines-per-function` at 50 in `src/lib` outside its test
  files. The limits are ours, chosen because new code met them at no cost: they are the rules' default values and no
  recognised standard. Blank lines and comments do not count. No dependency.
- **In a component:** `max-lines` counts the whole `.svelte` file, markup included. HTML comments count too.
  `max-lines-per-function` applies to functions in its script (measured, ESLint 10.17.0).

## Inline suppressions

- **Need:** a comment cannot switch a check off without a visible failure.
- **Decision:** `scripts/suppressions.sh`, `git grep` over the tracked files, taken from SvelteDT. ESLint's
  `noInlineConfig` covers ESLint itself, but not the other tools. It fails also when git cannot run.
- **Limit:** it is a text search, so code cannot name one of the refused comments even in a string.

## Secret scan

- **Need:** a secret in a commit or its message fails the pull request.
- **Decision:** gitleaks (MIT), the release binary pinned by version and checksum in `scripts/gitleaks.version`, with
  its default rules (`scripts/gitleaks.toml`). CI pipes the range's commits, messages and patches, into it; an empty
  or unknown range fails. Its own git mode is not used: it passes without scanning when a `.gitattributes` hides a
  file or git prints a warning (measured, 8.30.1). Git hooks are optional.
- **Limit:** it finds known token formats, not every secret, and a rule that depends on a file's path does not apply
  to a piped patch. GitHub's secret scanning is separate.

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
  (`vitest.config.ts`). The browser specs are not measured. The modules that call the drawing library are left out:
  they need WebGL2 (002-graph-stack.md).

## Stylesheet

- **Need:** an application can theme the parts with `--skg-*` tokens and override any rule with one class of its own, and
  the stylesheet loads nothing.
- **Decision:** stylelint 18.2.0 (MIT) with stock rules only (`stylelint.config.mjs`): one class of the `skg-` family to a
  selector, every colour read from a token with a default, no `!important`, layer, import or `url()`.
- **Colours:** the defaults are the system's (`Canvas`, `CanvasText`), so the parts follow the page's `color-scheme`. The
  drawing has colours of its own on a light and on a dark page, by `light-dark()`; the application's colours in it stay.
- **Own properties:** the stylesheet sets no token of the application's. It has two properties of its own, `--skg-own-*`,
  registered with `@property` (Chrome 85, Firefox 128, Safari 16.4, by MDN's compatibility data), by which `--skg-height` can
  be a share as well as a length.

## Licences

- **Rule:** a dependency's licence is on the list in `.github/workflows/dependency-review.yml`, for development
  dependencies too. A new licence is the owner's decision.
- **PSF-2.0** joined by the owner's decision, 2026-12-22, for argparse 3.0.5 (through js-yaml under stylelint;
  development only). It is the licence the list already had as Python-2.0, under the SPDX id that argparse declares.

## Mutation testing

- **Need:** a release does not rest on tests that let a fault through.
- **Rule:** a run on main's head comes before the release's pull request is opened: over the code that is new or changed
  since the last release, and over all of the library before 1.0 and before each later major version. Every
  mutant that survives or is not covered is killed by a test in a pull request merged before the release, or named
  equivalent with its reason in the release's pull request, which also names the run. The run is repeated, also after
  library code merges, until one of main's head leaves no such mutant but those named equivalent.
- The tool is StrykerJS (003-mutation-testing.md).

## Not taken yet

An API reference (with the first release candidate). Each is added when the
code it protects exists.
