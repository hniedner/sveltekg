# SvelteKG

A graph view for Svelte 5 that draws any graph-shaped ontology or terminology: labelled nodes and typed edges. It
knows no application concept; what a node or an edge means is the application's.

**Status: scaffold.** Version 0.0.0 is not published. The component is a placeholder that states the size of the
graph in text; the drawing (sigma, graphology) arrives next. Nothing below the heading "Planned" exists yet.

## What exists

- The package layout, with the exports `@coding_doc/sveltekg` and `@coding_doc/sveltekg/styles.css`.
- One stylesheet whose classes start with `skg` and whose tokens start with `--skg-`.
- A test site served under the policy `default-src 'self'; script-src 'self'; style-src 'self'`, and browser tests
  in Chromium, Firefox and WebKit that fail when the page breaks that policy or when axe finds a violation.

## Planned

- Drawing with layouts (force, hierarchy, radial, grid, concentric), search, legend with filters, minimap, context
  menus and export.
- Use under a strict content-security policy, proven by the browser tests.
- Keyboard access to the nodes and a text alternative for the graph. Until that is built and tested, the package
  makes no accessibility claim for the drawing.

## Development

```sh
pnpm install
pnpm gate        # format, lint, types, the site's build, unit tests, the package check, then the browser tests
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Browsers

The support floor is Chrome and Edge 114, Firefox 128 and Safari 17. It is held by a lint rule and the type check's library level only; the
tests run the current Chromium, Firefox and WebKit.

## Licence

MIT, see [LICENSE](LICENSE).
