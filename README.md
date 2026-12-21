# SvelteKG

A graph view for Svelte 5 that draws any graph-shaped ontology or terminology: labelled nodes and typed edges. It
knows no application concept; what a node or an edge means is the application's.

**Status: early.** Version 0.0.0 is not published. The component draws a graph with one style and places its nodes on
a circle. Nothing below the heading "Planned" exists yet.

## What exists

- `GraphView` draws labelled nodes and directed edges, also parallel edges and loops, with sigma and WebGL2. A click on
  a node calls `onNodeClick`.
- "Graph as text" under the drawing lists every node with the edges that leave it. It also serves where the browser has
  no WebGL2 or takes the drawing away.
- A server render works: the drawing library is loaded in the browser only.
- The package layout, with the exports `@coding_doc/sveltekg` and `@coding_doc/sveltekg/styles.css`.
- One stylesheet whose classes start with `skg` and whose tokens start with `--skg-`.
- A test site served under the policy `default-src 'self'; script-src 'self'; style-src 'self'`, and browser tests
  in Chromium, Firefox and WebKit that fail when the page breaks that policy or when axe finds a violation.

## Planned

- Styles by node and edge type, layouts (force, hierarchy, radial, grid, concentric), selection, search, legend with
  filters, minimap, context menus and export.
- Keyboard access to the nodes. Until that is built and tested, the package makes no accessibility claim for the
  drawing.

## Development

```sh
pnpm install
pnpm gate        # format, lint, types, the site's build, unit tests, the package check, then the browser tests
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Browsers

The support floor is Chrome and Edge 114, Firefox 128 and Safari 17. It is held by a
lint rule and the type check's library level only; the tests run the current Chromium, Firefox and WebKit.

## Licence

MIT, see [LICENSE](LICENSE).
