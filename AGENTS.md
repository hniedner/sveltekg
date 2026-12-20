# Notes for coding agents

SvelteKG is a graph view for Svelte 5: the component in `src/lib/`, a test site that uses it in `site/`. Its styling
is one stylesheet (`src/lib/styles.css`): every class in `src/lib` is `skg` or an `skg-*` class, every token `--skg-*`.

- **The gate:** `pnpm gate` (package.json's scripts, in order, stopping at the first failure); `pnpm gate:push` is the
  same without the browser specs. Report what it printed as it is; a command that could not run is a failure.
- **The package name** is `@coding_doc/sveltekg`.
- **The component knows no application concept**: no domain name in a type, a prop or a default.
- **Strict content-security policy:** no style attribute, `style:` directive, `<style>` block, raw HTML or `blob:`
  source. ESLint bans them (eslint.config.mjs) and `site/browser/policy.spec.ts` proves the page in three engines.
- **Order of work:** tests, then code. A bug fix starts with its failing test.
- **Commits:** one change per commit with its tests; never a failing test in a commit; never skip a hook.
- **Public repository:** synthetic data only; no secret, private name, host or path in any file or commit.
- Only `import type` and `export type` may name a `.ts` file in `src/lib`: the packed files are `.js`.
