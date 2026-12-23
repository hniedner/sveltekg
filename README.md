# SvelteKG

A graph view for Svelte 5 that draws any graph-shaped ontology or terminology: labelled nodes and typed edges. It
knows no application concept; what a node or an edge means is the application's.

**Status: early.** Version 0.0.0 is not published. The component draws a graph in the application's styles and
layout. Nothing below the heading "Planned" exists yet.

## What exists

- `GraphView` draws labelled nodes and directed edges, also parallel edges and loops, with sigma and WebGL2. A click on
  a node calls `onnodeclick`.
- An application may pass nodes and edges of its own types: they need the fields `id` and `label`, or `source` and `target`,
  and every callback hands them back as they are.
- `graphStyle` sets the look of nodes (shape, colour, size, border) and edges (colour, width, curve) for all and by
  type; `nodeStyle` and `edgeStyle` answer for a single one. Sizes are pixels wherever there is room: in a crowd all things
  are drawn smaller together, down to dots, and grow to their size as the view comes closer. Selected and hovered nodes, and
  the one in the spotlight, stay large. Colours are hex or comma-separated `rgb()`.
- Labels are written by the browser, so every script is right, in the font of the element around the graph and the colour of
  the token `--skg-label`. No two labels of nodes at rest lie over each other, nor, where the nodes have room for their full size, does one lie over a node: each shows from a certain zoom on, the
  nodes with the most edges first, and more appear as the view comes closer. Hovered, selected, spotlit and current nodes
  always have theirs, on a plate over the others. A label wider than 200 pixels is cut, and whole on a node that is
  hovered, selected or current. Of edges the hovered one shows its label or type. When only the colours change, by the tokens,
  they reach the labels with the next change of the drawing: pass another `graphStyle` with them.
- A graph that is shown whole, and whose nodes have room for their size, is a little smaller and further to the left where its
  labels would else be cut at the right edge. They take at most a third of the width.
- `ondataissue` hears of data that is not drawn as given: a repeated node id, an edge without both its nodes, a style
  value that cannot be used.
- `layout` arranges the nodes: `auto`, `force`, `hierarchy`, `radial`, `concentric` or `grid`, with `layoutOptions`
  (`hierarchyTypes`, `direction`, `center`). `hierarchy` ranks the nodes and draws them as a tidy tree, with more than six
  leaves of one parent in a block; it routes no edge around a node. A hierarchy of 2,000 nodes is a long strip when it is
  whole, and is read by coming closer; `radial` shows the
  outline of one in a square, children beside their parent; its lines are not for following. The same data give the same picture.
- A graph that grows or shrinks keeps its picture. `hierarchy` and `radial` are laid out again around the node that got
  the most new neighbours, or else lost the most: it stays where it is, and the others glide to their places. `force`
  settles from where the nodes are, and most of them hardly move. Under `concentric` and `grid` the nodes stay, and new ones
  go near their neighbours. `relayout()` lays all out from the start.
- `layout` also takes a function of the application's own that answers, or promises, where each node stands: see below.
- The application owns the state and passes it in: `selected` (ids), `spotlight` (a node with its neighbours, the rest
  muted), `showNode` and `showEdge` (what is hidden keeps its place). `graphStyle.states` sets how hovered, selected and
  muted look. It hears of `onnodeclick`, `onnodedblclick` and `onbackgroundclick`.
- A node can be dragged and stays there until the next layout; `draggable={false}` turns that off.
- `GraphLayoutChooser` is a labelled select of the layouts the application offers, placed anywhere on the page. `GraphView`
  tells by `onlayout` which layout `auto` stands for, and the chooser names it.
- `GraphMinimap`, between the tags of `GraphView`, is an overview of the graph in the corner of the drawing: each node is a
  dot, and a frame shows what is in view. A press or a drag in it moves the view there. It is there while there is a
  drawing to be seen. A rule for `.skg-minimap` puts it elsewhere or gives it another size. What else you put between the
  tags lies over the drawing too, positioned by your own rules.
- `GraphLegend` lists the types of nodes and edges with samples from the same `graphStyle`, with the application's labels.
  With `ontoggle` its entries are buttons; the application holds what is hidden and passes it on by `showNode` and
  `showEdge`.
- `GraphSearch` finds nodes by label or id as the user types and hands the chosen one to `onchoose`, where an application
  selects it and calls `flyTo(id)`. `findNodes(nodes, query, limit)` is the search alone.
- `onnodecontextmenu`, `onedgecontextmenu` and `onbackgroundcontextmenu` ask for a menu: by a secondary click or a long press,
  and on a node also by the menu key, Shift+F10 or its button in the graph as text. They hand over the application's object
  and the point in the window, and the browser's own menu then stays away. `GraphMenu` is a menu for them, with the keys that
  assistive technology expects: the application gives it `at`, `items`, `label` and `onclose`. Offer there too what a double
  click does.
- Buttons over the drawing zoom and show the whole graph; `controls={false}` removes them.
- The drawing works by keyboard and is one Tab stop. Arrow keys go to the nearest node that way (right followed by left need
  not lead back), Space is a click, Enter a double click; `+`, `-` and `0` zoom, and Shift with an arrow key moves the view.
  The focus is on a button over the current node, named by `messages.node`; `oncurrent` hears which node it is, and
  `messages.keys` describes the keys to assistive technology.
- "Graph as text" under the drawing lists every node with the edges that leave it and those that arrive, grouped by relation
  (`messages.leaving`, `messages.arriving`). The node at the other end is a button that goes to its entry. With
  `onnodeclick` a node's name is a button too, which is a click on the node. A double click has no counterpart there, so
  offer what it does in another way as well.
- Without a graphics card some browsers draw WebGL2 in software. The graph is then drawn without animation, as with
  `prefers-reduced-motion`, and a sentence says so (`messages.slow`). Moving the view of a large graph is slow there: a
  picture of 300 nodes takes about 50 ms, one of 2,000 about 150.
- Where the browser has no WebGL2, as Chrome on some machines without a graphics card, there is no drawing. The text
  is then open from the start, up to 10,000 nodes and edges together, and `flyTo(id)` goes to the node's entry, so the search and the legend work with it.
- A server render works: the drawing library is loaded in the browser only.
- The package layout, with the exports `@coding_doc/sveltekg` and `@coding_doc/sveltekg/styles.css`.
- One stylesheet whose classes start with `skg` and whose tokens start with `--skg-`. The parts follow the page's
  `color-scheme`; a page that sets none is light. The drawing stays light, because its colours come from `graphStyle`: for
  a dark one set `--skg-drawing`, `--skg-label` and the styles together.
- A test site served under the policy `default-src 'self'; script-src 'self'; style-src 'self'`, and browser tests
  in Chromium, Firefox and WebKit that fail when the page breaks that policy or when axe finds a violation.

### Methods

The component has methods, reached through `bind:this`: `relayout()`, `fit()`, which shows the graph whole, `zoomIn()` and
`zoomOut()`, and `flyTo(id)`, which moves the view to a node. While the drawing is loading or taken away they
wait for it; where there is none, `flyTo(id)` goes to the node's entry in the text and the others do nothing. With `prefers-reduced-motion`, and
without a graphics card, the view jumps.

The `force` layout settles before the user's eyes, in slices that leave the page responsive: about two seconds for
2,000 nodes on a fast computer. The view goes
with the graph, or with the node of `flyTo(id)`, until the user presses the drawing or the overview map, or zooms, and again after `fit()`. After a graph has grown or shrunk the view stays where it is.
A node that is dragged meanwhile stays where it is dropped. Nodes and edges that come during the first settling start the layout again,
so pass a graph that arrives in parts in few steps. With `prefers-reduced-motion`, and without a graphics card, a notice
(`messages.arranging`) stands until the graph is at its end, also when a graph of more than 1,000 nodes grows. A zoom that is asked for behind it is
done at the end.

```svelte
<script>
  import { GraphView } from "@coding_doc/sveltekg";
  let { nodes, edges } = $props();
  let graph = $state();
</script>

<button onclick={() => graph.relayout()}>Lay out again</button>
<button onclick={() => graph.fit()}>Show all</button>
<GraphView bind:this={graph} {nodes} {edges} label="Anatomy" />
```

Another method, `toPng({ whole, scale, surface })`, promises a `Blob`, a PNG picture of the drawing with its labels: of what is in view, or
with `whole: true` of the whole graph. `scale` is the picture's pixels to one of the page, 2 if it is not given, and
`surface: false` leaves the background out. Asked for while the drawing is loading or the notice `messages.arranging`
stands, the picture comes with the end of that. Where there can be none, as without WebGL2, while the browser has taken the drawing away, without nodes or in a size
that the browser cannot make, the promise is rejected with an `Error` that says why. Saving the picture is yours:

```js
const picture = await graph.toPng({ whole: true });
const link = document.createElement("a");
link.href = URL.createObjectURL(picture);
link.download = "graph.png";
link.click();
URL.revokeObjectURL(link.href);
```

### A layout of your own

```svelte
<script module>
  import dagre from "@dagrejs/dagre";

  // Any layout library, or code of your own. `y` grows upwards here, and downwards in many libraries
  const layered = ({ nodes, edges }) => {
    const graph = new dagre.graphlib.Graph({ multigraph: true });
    graph.setGraph({}).setDefaultEdgeLabel(() => ({}));
    for (const { id } of nodes) graph.setNode(id, { width: 120, height: 30 });
    edges.forEach(({ source, target }, at) =>
      graph.setEdge(source, target, {}, `${at}`),
    );
    dagre.layout(graph);
    return new Map(
      nodes.map(({ id }) => [
        id,
        { x: graph.node(id).x, y: -graph.node(id).y },
      ]),
    );
  };
</script>

<GraphView {nodes} {edges} label="Anatomy" layout={layered} />
```

The function is given the nodes and edges, hidden ones too, and `layoutOptions`. It answers a `Map` from node id to
`{ x, y }`, or a promise of one, from a worker or a server for example. It is asked again when the graph, the options or the
function change, and by `relayout()`; so keep one function while the layout stays. Only the latest answer counts. While a
first answer is awaited, a notice stands in place of the graph; while one for a graph that has grown is, the picture
stays. A node without a usable place, two numbers of at most a thousand million, goes near its neighbours, and where the function fails, `force` stands in: both are
told to `ondataissue`. The package does not test or maintain other layouts.

## Planned

- Minimap, context menus and export.
- Trying the drawing with screen readers by hand. Until that is done, the package makes no claim for them.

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
