# @coding_doc/sveltekg

## 0.1.0

### Minor Changes

- The first release: a graph view for Svelte 5 and SvelteKit that draws knowledge graphs, ontologies and terminologies.
  - `GraphView` draws labelled nodes and directed edges with WebGL2, styled for all, by type or one by one, and has the same graph as text below the drawing. Where a browser has no WebGL2 the text stands alone.
  - Five layouts, `force`, `hierarchy`, `radial`, `concentric` and `grid`, a default, `auto`, that chooses among the first three by the data, and functions of the application's own. A graph that grows or shrinks keeps its picture.
  - Labels in every script. Those of nodes at rest do not lie over each other or over nodes. They are plain, on a ground of their own (`pills`) or off.
  - Selection, a spotlight, hidden types, dragged nodes, menus, `flyTo()` and a PNG picture by `toPng()`.
  - The drawing works by keyboard. Every word can be replaced.
  - `GraphSearch`, `GraphLegend`, `GraphLayoutChooser` and `GraphMenu`, to place where the application likes, and `GraphMinimap`, an overview map that lies over the drawing.
  - No exception in a strict content-security policy, and a server render that works.

  [The guide](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md) and [the API reference](https://github.com/hniedner/sveltekg/blob/main/docs/api/README.md) have the rest.
