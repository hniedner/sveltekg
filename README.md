# SvelteKG

A graph view for Svelte 5: it draws knowledge graphs, ontologies and terminologies, any data of labelled nodes and typed
edges, and lets people search them, walk through them and read them as text.

![SvelteKG on a page: a search field and a select for the layout, below them a tree of labelled nodes in several shapes and
colours, joined by arrows, with buttons to zoom and an overview map over it, and a legend of the types](https://raw.githubusercontent.com/hniedner/sveltekg/main/docs/images/graph.png)

- **Quick.** Drawn with WebGL2: on a fast Mac 2,000 nodes with their labels are there in less than half a second.
- **Legible.** Names of nodes at rest do not lie over each other, and more of them appear as one comes closer.
- **For everyone.** The drawing works by keyboard and by touch, and the whole graph is there as text too.
- **Strict.** It needs no exception in a content-security policy of `default-src 'self'; script-src 'self'; style-src 'self'`.
- **Yours.** What a node or an edge means, what is selected and what is hidden is your application's; every callback hands
  your own objects back.

[Install](#install) · [Start](#start) · [Guide](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md) ·
[API reference](https://github.com/hniedner/sveltekg/blob/main/docs/api/README.md) · [Changelog](https://github.com/hniedner/sveltekg/blob/main/CHANGELOG.md)

## Install

```sh
npm install @coding_doc/sveltekg
```

Import the stylesheet once, in the layout of your application for example:

```js
import "@coding_doc/sveltekg/styles.css";
```

## Start

```svelte
<script>
  import { GraphView } from "@coding_doc/sveltekg";
  import "@coding_doc/sveltekg/styles.css";

  const nodes = [
    { id: "heart", label: "Heart", type: "organ" },
    { id: "valve", label: "Heart valve", type: "part" },
    { id: "chest", label: "Chest", type: "region" },
  ];
  const edges = [
    { source: "valve", target: "heart", type: "part of" },
    { source: "heart", target: "chest", type: "located in" },
  ];
</script>

<GraphView {nodes} {edges} label="Anatomy" />
```

A node needs an `id` and a `label`, an edge the ids of its `source` and `target`; `type` selects a style. Your own fields
stay on them, and every callback hands your objects back. The drawing is 24rem high unless you set `--skg-height`.

**In a page that scrolls,** above all on a phone, give it `gestures="shared"`: else the wheel and one finger zoom and move the
drawing, and the page [does not scroll](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#state-and-events) while they are over it.

## With its parts

The application holds the state and passes it in: a click selects nothing by itself.

```svelte
<script lang="ts">
  import {
    GraphLayoutChooser,
    GraphLegend,
    GraphMinimap,
    GraphSearch,
    GraphView,
    type GraphEdge,
    type GraphLayout,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  interface Concept extends GraphNode {
    code: string;
  }
  const { nodes, edges }: { nodes: Concept[]; edges: GraphEdge[] } = $props();

  const graphStyle = {
    nodeTypes: {
      organ: { color: "#b91c1c" },
      region: { color: "#1d4ed8", shape: "square" },
    },
    edgeTypes: { "part of": { color: "#15803d" } },
  } as const;

  let graph = $state<GraphView<Concept, GraphEdge>>();
  let layout = $state<GraphLayout>("hierarchy");
  let selected = $state<string[]>([]);

  function choose({ id }: Concept) {
    selected = [id];
    graph?.flyTo(id);
  }
</script>

<GraphSearch {nodes} onchoose={choose} />
<GraphLayoutChooser
  layouts={["hierarchy", "radial", "force"]}
  {layout}
  onchoose={(chosen) => (layout = chosen)}
/>
<GraphView
  bind:this={graph}
  {nodes}
  {edges}
  {graphStyle}
  {layout}
  {selected}
  label="Anatomy"
  onnodeclick={choose}
>
  <GraphMinimap />
</GraphView>
<GraphLegend {graphStyle} />
```

## What it does

- Nodes in six shapes and directed edges, also curved, parallel and to the same node, styled for all, by type or one by
  one. Drawn with WebGL2 by [sigma](https://www.sigmajs.org/), for graphs of a few thousand nodes: on a fast Mac 2,000 are
  on the screen with their labels in less than half a second, 5,000 in less than one. On Windows the first graph that a browser
  shows takes longer, about 1.4 seconds without a graphics card, since the drawing's programs are made for it first. `force` then goes on settling, for
  about 3 seconds at 2,000 and 7.5 at 5,000. The view moves smoothly at both; while it zooms, up to a third of the frames
  come late.
- Labels in every script, written by the browser: [plain, on pills tinted in the colour of their node, or none](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#labels). Those of
  nodes at rest do not lie over each other, and more appear as the view comes closer.
- Five layouts, `force`, `hierarchy`, `radial`, `concentric` and `grid`, a default, `auto`, that chooses among the first
  three by the data, or [one of your own](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#a-layout-of-your-own). A graph that grows keeps its picture.
- Selection, a spotlight on a node and its neighbours, hidden types, dragged nodes, menus by secondary click, long press
  and keyboard, and a PNG picture of the graph.
- Parts to place where you like: a search for nodes and edges, a legend, a choice of layouts and a menu; and an overview map over the drawing.
- [Linked with a table](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#beside-a-table) of the same records: the two share what is selected and what is
  shown, and the application holds it. For the table there is [SvelteDT](https://github.com/hniedner/sveltedt), a data
  table for Svelte 5 by the same author.
- The drawing works by keyboard, and below it the whole graph is there as text, also where a browser cannot draw it.
- A server render works. Every word can be replaced through `messages`.
- `GraphView` adds about 18 kB to a page (compressed, without Svelte). The drawing and the layouts, about 168 kB, are loaded
  when a graph is shown.

## When to choose something else

SvelteKG shows a graph; it does not edit one. Nodes are shapes with a label, not
components of yours: for a flow chart or an editor take [Svelte Flow](https://svelteflow.dev/). For tens of thousands of
nodes use sigma itself.

## What it needs, and where it stands

It needs Svelte 5.59.2 or a later Svelte 5, and supports Chrome and Edge 114, Firefox 128 and Safari 17 or later. That
floor is held by a lint rule and the type check's library level only; the tests run the current Chromium, Firefox and
WebKit.

Before 1.0 a minor version may change the interface; the
[changelog](https://github.com/hniedner/sveltekg/blob/main/CHANGELOG.md) says how. It was tried by hand with one screen reader, VoiceOver on a Mac, on a build of
22 December 2026, and not with NVDA or JAWS; and in Safari on a Mac and on an iPhone on
26 December 2026.

**Coming from 0.1.0?** Some things behave otherwise in 0.2.0, some are refused, and a page rendered by a server now has the names of
all nodes in its source: [what changes for you, and the known limits](https://github.com/hniedner/sveltekg/blob/main/CHANGELOG.md#020).

## More

- [The guide](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md): data, styles, layouts, state, keyboard and text, menus, pictures, tokens, content-security
  policy.
- [The API reference](https://github.com/hniedner/sveltekg/blob/main/docs/api/README.md): every component, prop and type. [The default words](https://github.com/hniedner/sveltekg/blob/main/src/lib/messages.ts).
- [Why it is built as it is](https://github.com/hniedner/sveltekg/tree/main/docs/decisions).

## Development

```sh
pnpm install
pnpm gate        # format, lint, types, the site's build, unit tests, the package check, then the browser tests
```

See [CONTRIBUTING.md](https://github.com/hniedner/sveltekg/blob/main/CONTRIBUTING.md).

## Licence

MIT, see [LICENSE](https://github.com/hniedner/sveltekg/blob/main/LICENSE).
