# Guide

How to use the parts of `@coding_doc/sveltekg`. The [README](../README.md) has the first steps.

- [Data](#data)
- [Styles](#styles)
- [Layouts](#layouts) and [a layout of your own](#a-layout-of-your-own)
- [State and events](#state-and-events)
- [Opening nodes and other data](#opening-nodes-and-other-data)
- [Parts](#parts) and [all of them together](#all-parts-together)
- [Methods](#methods)
- [Keyboard and text](#keyboard-and-text)
- [What it costs](#what-it-costs) and [where it was tried](#where-it-was-tried)
- [Where a browser draws slowly or not at all](#where-a-browser-draws-slowly-or-not-at-all)
- [Size, tokens and classes](#size-tokens-and-classes)
- [Words](#words)
- [Content-security policy and server render](#content-security-policy-and-server-render)

## Data

Nodes need `id` and `label`, edges `source` and `target`; both may have a `type`, and an edge a `label` and an `id`. Pass objects of your
own types: `GraphView<Concept, Relation>` hands them back as they are. An `id` or a `type` that is a number, as from a database, is taken
too, and stays another than the same as a text: 1 is not `"1"`, neither in an edge's `source` nor in `selected`. Only a [type that is hidden](#hiding-types) as a text goes for the number too. 0 and -0 are one. The types ask for texts, so in TypeScript it needs a cast.

Another array is other data. Keep one array while the data stays: an inline `[]` is another on every update. The same holds
for `graphStyle` and the functions that answer for a node or an edge.

`ondataissue` hears of what is not drawn as given: a record without an id that is a text or a number, or with a field of which no text can be made, one whose `id`, `type` or, of an edge, `label` has 16,384 letters or more, a
repeated id of a node or of an edge, the `id` of an edge that cannot be used, an edge without both its nodes, a style value that cannot be used, a style function or a layout that failed. Without it a development build warns in the console.
Where an edge has `"1"` and the node has 1, or the other way round, the warning says so: write the id the same way in both.
The `field` of an `unusable-style` names its place in the style of a type, as `nodeTypes.organ.color` or `edgeTypes.part_of.width`.

Where others decide how much data there is, limit the nodes and edges before you hand them over. The package draws all it is
given, and the page stands still while it does: with 4,000 nodes and 79,000 edges one to two seconds on a fast Mac, in
`hierarchy` up to 6, more than twice that where the Mac is busy, and 16 where there is no graphics card.

Two edges with the same ends, `type` and `label` are drawn as one line, in the style of the first, also where the one type is 1 and the other `"1"`; the text and the counts
have both.

An edge's `id` is a text or a number; it names the line, as for [`selectedEdges`](#state-and-events). Two edges that differ in
their `id` alone are two lines, side by side, and a search finds both. Edges with the same `id`, ends, `type` and `label` are
one line. An `id` of another kind, or with 16,384 letters or more, counts as none. An `id` that another edge had is told too,
and both edges are drawn. An `id` changes nothing about where the nodes stand.

## Styles

`graphStyle` sets the look of nodes (`shape`, `color`, `size`, `borderColor`, `borderWidth`) and edges (`color`, `width`,
`path`, `line`) for all (`node`, `edge`) and by type (`nodeTypes`, `edgeTypes`). `nodeStyle` and `edgeStyle` are functions that
answer for a single one, [rules](#by-the-columns-of-your-data) make a look of a column of your data, and `graphStyle.states` sets how muted, hovered and selected ones look. Field by field the later of these wins: for all, by type, the rules from first to last, the function's answer, then muted, hovered and selected. A chosen line (`states.edge.selected`, its `color` and `width`) is amber and 4 pixels wide unless you say otherwise.

- Shapes are `circle`, `square`, `diamond`, `triangle`, `octagon` and `rectangle`.
- `size` is a node's radius. It and `borderWidth` are used from 0.01 to 200 pixels, the `width` of an edge to 50, and both widths also as 0: a border is gone then, and an edge is as thin as a line can be drawn.
- `line` is `solid`, `dashed` or `dotted`, which tells edges apart also where colours do not. The head of the arrow is whole, and a loop is always solid.
  The wider the line, the longer its dashes, from a width of 1 pixel up to one of 4.
  On a page zoomed out to 50 % on an ordinary screen a thin solid line can look broken too, so tell the types apart by colour as well.
  What it [costs](#what-it-costs) counts only without a graphics card.
- `path` is [the way of an edge's line](#the-way-of-a-line).
- A type of edge can also have a `mark`, for [a relation that does not hold](#a-relation-that-does-not-hold).
- Colours are hex, or `rgb()` with commas: the drawing is no HTML and knows no CSS variable. A pair of them, as
  `{ light: "#1d4ed8", dark: "#93c5fd" }`, is one [for a light and one for a dark ground](#a-colour-for-light-and-one-for-dark).
- Sizes are pixels where there is room. In a crowd all things are drawn smaller together, down to dots, and grow to
  their size as the view comes closer. Hovered, selected and spotlit nodes stay large.
- A graph with more than a few and up to 150 nodes is drawn smaller while it is seen whole, so that more names have room: nodes and lines at about 60 %, names
  at 85 %. This begins with 14 nodes in a drawing of 800 by 384 pixels, and with 41 in one of 1280 by 720. Zoomed in 1.7 times,
  the graph has its full sizes where there is room. If its nodes look too small and there is room between them, give them a larger `size`.
  A graph with [boxes](#boxes-with-their-names-inside) is not drawn smaller for this reason.
- What a colour says must also be in the data as text. A style reaches neither the graph as text nor a reader who cannot
  tell the colours apart. A `type` does: see below.

### A colour for light and one for dark

Wherever a style takes a colour it also takes a pair: for all, by type, in a rule, at an end of a scale, in `states`, and in
what `nodeStyle` and `edgeStyle` answer.

```svelte
<script lang="ts">
  import { GraphLegend, GraphView } from "@coding_doc/sveltekg";

  let { nodes, edges } = $props();
  const graphStyle = {
    nodeTypes: { organ: { color: { light: "#1d4ed8", dark: "#93c5fd" } } },
    edge: { color: { light: "#4b5563", dark: "#d1d5db" } },
  };
</script>

<GraphView {nodes} {edges} label="Anatomy" {graphStyle} />
<GraphLegend {graphStyle} />
```

- Which one is drawn goes by what the drawing stands on, not by the reader's system: a white drawing on a dark page takes `light`. When
  that changes, the drawing, the map and the legend change at once, and no node moves.
- What stands on a drawing that lets the page through is reckoned from the colour of the names: under white names it is dark.
- A pair with one colour alone, or with one that cannot be used, is told to `ondataissue` as `unusable-style`, and the
  style under it stays: the package guesses no colour.
- A legend that a server has rendered shows `light` until the page runs.

### Types in words

`typeLabels` says what the types are called. Give the same object to the legend:

```svelte
<script lang="ts">
  import { GraphLegend, GraphView } from "@coding_doc/sveltekg";

  let { nodes, edges } = $props();
  const graphStyle = {
    nodeTypes: { organ: { shape: "square" }, region: { shape: "diamond" } },
    edgeTypes: { part_of: { width: 3 } },
  } as const;
  const typeLabels = {
    node: { organ: "Organ", region: "Body region" },
    edge: { part_of: "part of" },
  };
</script>

<GraphView {nodes} {edges} label="Anatomy" {graphStyle} {typeLabels} />
<GraphLegend {graphStyle} {typeLabels} />
```

- They stand on the edge that is hovered, in the name of the button over the current node, and in the graph as text, before the
  nodes that an edge leads to and after the name of each node: "Heart, Organ". A type without words is called as it is.
- Where all nodes have one type, or none has any, the entries of the text leave it out. What `showNode` hides counts too, so that
  hiding changes no name.
- An edge with a `label` of its own keeps that.
- `messages.node`, `messages.leaving` and `messages.arriving` are given these words, not the type itself.

### A relation that does not hold

The name of a relation that does not hold must itself say "not", as `typeLabels` with
`edge: { excludes: "does not have the finding" }` does: a reader who hears the graph, or searches it, has no more than the
name. `mark: "struck"` in `graphStyle.edgeTypes` then shows it to the eye too, for colour alone does not say it:

```svelte
<script lang="ts">
  import { GraphLegend, GraphView } from "@coding_doc/sveltekg";

  let { nodes, edges } = $props();
  const graphStyle = {
    edgeTypes: { excludes: { color: "#b91c1c", mark: "struck" } },
  } as const;
  const typeLabels = { edge: { excludes: "does not have the finding" } };
</script>

<GraphView {nodes} {edges} label="Findings" {graphStyle} {typeLabels} />
<GraphLegend {graphStyle} {typeLabels} />
```

Wrong: `mark: "struck"` on a type that is called "has the finding". The strokes are seen only, so whoever hears the graph
takes the relation to hold. Call it "does not have the finding".

- Each line of the type has two short slanted strokes across it, in the colour that the line has at the moment, also on a
  dashed or dotted line. They are near its arrow head. Where other lines join it there, as in a hierarchy, they are at its
  beginning, and where it is joined at both ends, between them, where the others are furthest (in a graph of many hundred
  lines, half way). In a crowd that can still be close to another line: give the type a colour of its own,
  which its strokes have too, and point at a line to read its name. A line that is too short for the strokes has them in its middle. Zoomed out, or in a crowd, they
  are smaller, as the arrow heads are.
- They are in the pictures of [`toPng`](#methods) and in the sample of the legend, not on the overview map. The names of
  nodes keep off them; the name of a line that is chosen or pointed at may cover strokes, also those of
  another line.
- A mark is one of a type: `edge`, a rule, `states` and `edgeStyle` have none. Another value than `"struck"` is told to
  `ondataissue` as `unusable-style` and counts as none. `writeLook` and `readLook` keep it.

### The way of a line

`path` in the style of edges says how a line runs from one node to the other. Say nothing, and the layout decides, which is best in
most graphs. What you say goes before the layout, in each of them, and in one of your own, whose lines are straight otherwise:

| `path`         | The line                                                                                                    | In other libraries                                                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `"straight"`   | goes the shortest way                                                                                       | `straight` in React Flow and Cytoscape.js, `line` in Graphviz and G6                                                                 |
| `"curved"`     | is bent to one side                                                                                         | `curved` in Graphviz, `curvedCW` in vis-network, `unbundled-bezier` in Cytoscape.js                                                  |
| `"horizontal"` | leaves a node level at the side that faces the other one, and comes to that one level: for nodes in columns | the default edge of React Flow, `cubicBezier` with `forceDirection` in vis-network, `linkHorizontal` in D3, `cubic-horizontal` in G6 |
| `"vertical"`   | does the same from above to below, or from below to above: for nodes in rows                                | the default edge of React Flow, `cubicBezier` with `forceDirection` in vis-network, `linkVertical` in D3, `cubic-vertical` in G6     |

If you know the default edge of React Flow and want that, take `"horizontal"` or `"vertical"`, not `"curved"`.

Lines of one node that go the same way run together for a short piece and then fan out, with room for each arrow head. Here the mills stand in a
column and what they make in another one, placed by the application:

```svelte
<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
    type LayoutFunction,
  } from "@coding_doc/sveltekg";

  let { nodes, edges }: { nodes: GraphNode[]; edges: GraphEdge[] } = $props();

  const graphStyle = {
    nodeTypes: { mill: { box: {} }, product: { box: {} } },
    edge: { path: "horizontal" },
    edgeTypes: { replaces: { path: "curved", line: "dashed" } },
  } as const;

  // The mills in a column, and their products in another one, 80 pixels beside the widest of them
  const columns: LayoutFunction = ({ nodes }, _options, { sizeOf }) => {
    const mills = nodes.filter(({ type }) => type === "mill");
    const widest = Math.max(0, ...mills.map(({ id }) => sizeOf(id).width));
    const ends = { mill: 0, product: 0 };
    return new Map(
      nodes.map(({ id, type }) => {
        const column = type === "mill" ? "mill" : "product";
        const { width, height } = sizeOf(id);
        const left = column === "mill" ? 0 : widest + 80;
        const y = ends[column] - height / 2;
        ends[column] -= height + 16;
        return [id, { x: left + width / 2, y }];
      }),
    );
  };
</script>

<GraphView {nodes} {edges} label="Mills" {graphStyle} layout={columns} />
```

- It can be said for all edges, by type, by a [rule](#by-the-columns-of-your-data) and by `edgeStyle`. `writeLook` keeps it. Another word is told to `ondataissue`
  as `unusable-style` and counts as none.
- `"horizontal"` and `"vertical"` need room between the facing sides: 64 pixels among boxes are enough for a straight piece at both ends. With
  less the pieces get shorter, and where neither side faces the other, as for two boxes over each other and `"horizontal"`,
  the line is straight. When a node is dragged its lines follow, without a leap. Between dots leave about 60 pixels between columns, or between
  rows for `"vertical"`, or the heads of arrows get small.
- **A chosen way goes round no node.** Only `hierarchy` keeps its lines clear of other boxes, as long as you leave the way to it. In a layout of your
  own leave free lanes between the columns or rows. In `force` and `radial` a chosen way works, but is seldom good: their lines bend round what is in the
  way, and a chosen one does not.
- A line from a node to itself stays a loop, and several lines between two nodes stay beside each other.
- `curved: true` is the same as `path: "curved"`, and the older way to say it. It still works, also in saved looks, and is to go in a later major version.
- Where both are said, `path` counts, wherever each is said: `path` for all edges also goes before `curved` of one type. To keep the bend of that type, give it
  a `path` of its own:

  ```ts
  const graphStyle = {
    edge: { path: "horizontal" },
    edgeTypes: {
      // Level as all others: `path` for all edges counts
      replaces: { curved: true },
      // Bent
      follows: { path: "curved" },
    },
  } as const;
  ```

### Boxes with their names inside

`box` in the style of a type of nodes makes its nodes boxes: rounded rectangles with their names inside. `{}` is enough,
and `color`, `borderColor` and `borderWidth` hold as for any node:

```svelte
<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
    type LayoutFunction,
  } from "@coding_doc/sveltekg";

  let { nodes, edges }: { nodes: GraphNode[]; edges: GraphEdge[] } = $props();

  const graphStyle = {
    nodeTypes: { term: { color: "#1d4ed8", box: { noteBy: "code" } } },
  };

  // In rows as wide as the view, by the sizes of the boxes: places are pixels at 1:1, and `y` grows upwards
  const rows: LayoutFunction = ({ nodes }, _options, room) => {
    let [x, y, high] = [0, 0, 0];
    const places = new Map<string, { x: number; y: number }>();
    for (const { id } of nodes) {
      const { width, height } = room.sizeOf(id);
      if (x > 0 && x + width > room.view.width)
        [x, y, high] = [0, y - high - 16, 0];
      places.set(id, { x: x + width / 2, y: y - height / 2 });
      [x, high] = [x + width + 16, Math.max(high, height)];
    }
    return places;
  };
</script>

<GraphView {nodes} {edges} label="Terms" {graphStyle} layout={rows} />
```

| Field of `box` | What it does                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| `maxWidth`     | The widest a box is, in pixels at 1:1 with its padding: 40 to 400, 180 by default                        |
| `maxLines`     | The most lines that the name may have, 1 to 50; by default as many as it needs, so that it stands whole  |
| `noteBy`       | A column whose text or number stands on a line of its own under the name, not cut up to 1,000 characters |
| `textColor`    | The colour of the text, also a pair; by default black or white, whichever stands out more on `color`     |

- The name is broken at white space. A word wider than a line continues on the next line: it is broken after a "/" or "-" if one fits on the line, else
  between two characters. The box is as high as that needs, for names of up to 1,000 characters. With `maxLines`, what is over is cut with "…" on the last line;
  a number that must never be cut belongs in `noteBy`. The whole of a cut name, up to 1,000 characters, is shown off the box while its node is hovered, selected or current. Where 200 characters follow each other without a space or a slash, only the beginning is shown there too. The graph as text
  and the button of the keyboard say the whole name, with the note after it; the search goes by the name.
- A box is as large as its text: `shape` and `size` do nothing for it. A box belongs to a type: `node`, a rule, `states`
  and `nodeStyle` have none. States change its colours and border, never its size. A muted box gets a pale fill and keeps the colour of its
  border: for a pale one too, set `borderColor` in `graphStyle.states.node.muted`.
- **A graph whose data have a node with a box, hidden ones too, is drawn to scale as a whole**: boxes, their letters,
  dots, selected ones too, lines and arrow heads grow and shrink with the distances, from at most 1:1 where the whole graph is seen to 4:1
  closest up. What does not overlap at 1:1 overlaps at no zoom. Letters under 5 pixels are left out. Names beside dots
  and names of lines keep their size. A graph without a box is drawn as ever, so the first box that comes into a graph
  changes how all of it is drawn.
- `color: "#00000000"` with `borderWidth: 0` is text alone. A fill that is not opaque is drawn over the colour of the
  drawing, so no line shows through a box. Lines, arrow heads and the strokes of a relation that does not hold end at its
  edge.
- Where lines of different colours or dashes leave a box at the same place, or come to it there, the piece that they have in common is solid
  and has the plain colour of edges, that of `graphStyle.edge`. Each has its own look from where it parts from those that look different.
  A short line in one column may have it only at the head of its arrow.
- **`hierarchy` gives boxes their room with `direction: "LR"` or `"RL"`**: no two overlap, every line leaves a box at the
  middle of its side and comes to the next box there, none runs behind another box. A line
  between two boxes of one rank leaves and comes at their left, and runs before the rank. The nodes under the same one stand in
  the order of your data where no lines cross for it. In a view that is too narrow for two ranks beside each other, as on a phone,
  use `direction: "TB"`: all boxes then stand in one column, each under its parent and a step further in, with the lines beside them.
  A graph that is higher than the drawing is shown smaller: with [`height="content"`](#size-tokens-and-classes) the drawing is as high as it needs.
- **Of the built-in layouts only `hierarchy` gives boxes room**: with `LR` or `RL` in any view, and with `TB` or `BT` where the view is so narrow
  that all stand in one column. With `TB` or `BT` in a wider view, and under every other layout, they may overlap. A [layout of your own](#a-layout-of-your-own)
  is told each size by `room.sizeOf(id)`, and `room.view`: what can be seen whole at 1:1. Its places are pixels at 1:1.
  It is asked again when the size of a box changes, as with another name, note or font, and when the view gets another
  width, not another height, so that you may set the height by what you answered. The view then shows the whole graph
  again, unless the user has moved it.
- On the first view and after `fit`, a box that would lie under the graph's own buttons keeps clear of them, if need be
  with the graph drawn smaller, by a fifth at most: in a view that is too low for that the box stays under them. Once the user zooms or moves the view, boxes can pass under them;
  `controls="below"` puts the buttons under the drawing, where they never cover anything.
- The overview map has each box as a rectangle to scale, the legend's sample is a rounded rectangle, and pictures of
  [`toPng`](#methods) have the boxes with their text.
- A field that cannot be used, also a `noteBy` that no node of the type has, is told to `ondataissue` as
  `unusable-style` with the field `nodeTypes.<type>.box.<field>`, and the default is used. `writeLook` and `readLook` keep
  a box. A development build warns once when most boxes overlap where your layout put them, and when a `textColor` is
  under 4.5:1 on its fill.

### By the columns of your data

A rule makes a look of a column, without a function. `nodeRules` and `edgeRules` in `graphStyle` are lists of rules: `by` names the
column, and then either `values` has a style for each value, or `domain` and `range` are a scale from numbers to `size`, `width` or `color`:

```svelte
<script lang="ts">
  import { GraphView, type GraphStyle } from "@coding_doc/sveltekg";

  const nodes = [
    {
      id: "heart",
      label: "Heart (approved)",
      type: "organ",
      data: { status: "approved", uses: 420 },
    },
    {
      id: "valve",
      label: "Heart valve (draft)",
      type: "part",
      data: { status: "draft", uses: 35 },
    },
  ];
  const edges = [
    { source: "valve", target: "heart", type: "part of", data: { sources: 7 } },
  ];

  const graphStyle: GraphStyle = {
    nodeTypes: { organ: { shape: "square" }, part: { shape: "diamond" } },
    nodeRules: [
      {
        by: "status",
        values: {
          approved: { color: "#15803d" },
          draft: { color: "#b45309" },
        },
      },
      { by: "uses", domain: [0, 500], range: { size: [6, 18] } },
    ],
    edgeRules: [{ by: "sources", domain: [1, 20], range: { width: [1, 5] } }],
  };
</script>

<GraphView {nodes} {edges} label="Anatomy" {graphStyle} />
```

Here the type gives the shape, the status the colour and the uses the size. Give each field to one of them: two rules for one field hide each other, for the later one wins.

- **A column** is a field of your node or edge if that is a text, a number, a boolean or a BigInt, else the field of that name in its `data`. So an `id`, `label` or `type`
  in `data` is not reached where the node has its own. A field that is there with `null` counts as missing, and `data` is asked. The component reads the columns that a rule or the `noteBy` of a box names, and no other.
- **Values** are compared as text: 1 and `"1"` are one, and `true` is `"true"`. A value without a style, a missing one, a date, an object or a list leaves the style that is there. For a node with
  several values make a column of your own, say `several`.
- **A scale** takes numbers and texts such as `"12"`, `"-0.5"` or `"1e5"`. Beyond its ends it holds the end. Colours are mixed in between.
- A rule that cannot be used, or one for a column that no node or edge has, is told to `ondataissue` as `unusable-style` with its place, as `nodeRules 2: domain`. A value that fits nothing is not told.
- For thousands of nodes with many rules hold the data in `$state.raw`: in a deep `$state` Svelte watches each column of each node on its own, and styling takes many times as long.
- `GraphLegend` lists each rule under its `label`, or the name of its column: every value with a sample, and a scale with one of each end. Also one for a column that your data do not have. Its samples of lines are 12 pixels wide at most. Its entries hide nothing:
  `hidden` knows types only.
- Say what a rule shows as text too, as the labels do here: a style reaches neither the graph as text nor a reader who cannot tell the colours apart.

### By the properties of nodes and edges

What no rule says, as a shape that follows a condition or two columns at once, `nodeStyle` and `edgeStyle` do: functions that read whatever your nodes and edges carry. Here a category becomes a colour and a shape, a number
a size, and an edge is the wider the more it rests on:

```svelte
<script>
  import { GraphView } from "@coding_doc/sveltekg";

  let { nodes, edges } = $props();

  const LOOKS = {
    approved: { color: "#15803d", shape: "circle" },
    draft: { color: "#b45309", shape: "diamond" },
  };
  // From one range to another, and never beyond it
  const scale = (value, [from, to], [least, most]) =>
    least +
    (most - least) * Math.min(1, Math.max(0, (value - from) / (to - from)));

  const nodeStyle = (node) => ({
    ...LOOKS[node.data.status],
    size: scale(node.data.uses, [0, 500], [6, 18]),
  });
  const edgeStyle = (edge) => ({
    width: scale(edge.data.sources, [1, 20], [1, 5]),
  });
</script>

<GraphView {nodes} {edges} label="Terms" {nodeStyle} {edgeStyle} />
<ul>
  {#each Object.entries(LOOKS) as [status, { color, shape }] (status)}
    <li>
      <svg width="12" height="12" aria-hidden="true">
        {#if shape === "circle"}
          <circle cx="6" cy="6" r="5" fill={color} />
        {:else}
          <path d="M6 0 12 6 6 12 0 6Z" fill={color} />
        {/if}
      </svg>
      {status}
    </li>
  {/each}
</ul>
```

- The list below the graph is the application's own: `GraphLegend` explains the types and the rules of `graphStyle`, and no function.
- Keep one function while it says the same, as here. Another function is another look, and all is styled again.
- Say the status and the number as text too, in the label or beside the graph: the look alone does not reach everybody.

### Saving a look

A look is plain data: the style, the layout, what is hidden, the words for types. `writeLook` makes a text of it for a store, and `readLook` reads such a text with all checks.

```svelte
<script lang="ts">
  import {
    GraphView,
    readLook,
    writeLook,
    type GraphLook,
  } from "@coding_doc/sveltekg";

  let { nodes, edges } = $props();
  let look = $state<GraphLook>({
    layout: "hierarchy",
    graphStyle: { edgeTypes: { excludes: { line: "dashed" } } },
    hidden: { node: ["bone"] },
  });
  let notice = $state("");

  function save() {
    localStorage.setItem("look", writeLook(look));
  }

  function load() {
    const text = localStorage.getItem("look");
    if (text === null) return;
    try {
      const read = readLook(text);
      look = read.look;
      notice = read.issues.map(({ field }) => `Left out: ${field}`).join(", ");
    } catch (error) {
      notice = String(error);
    }
  }
</script>

<button type="button" onclick={save}>Save</button>
<button type="button" onclick={load}>Load</button>
<p role="status">{notice}</p>
<GraphView {nodes} {edges} label="Anatomy" {...look} />
```

- **A look has** `layout`, `layoutOptions`, `labels`, `graphStyle`, `hidden`, `typeLabels`, `gestures`, `controls` and `draggable`, as the props of `GraphView`.
  Ids and places are not in it, for they belong to the data: `center`, `selected`, dragged nodes. What stands after `{...look}` goes over it.
- **`readLook` throws** where the rest would show more than was saved or mean something else: at a `hidden` that is unclear, another version, no JSON,
  more than 50 rules in a list, 1,000 styles by type or value in all, 100 faults, or 262,144 letters. Keep the look you have then, and do not draw without `hidden`.
- **Else it leaves out** what cannot be used, and tells it in `issues`, each with its `field` and `value`. Look at them: a field with a wrong name does nothing, so a `hiden` hides nothing.
- **`writeLook` throws** where something would not come back the same, as a layout function, a `Set` or `center`.
- Types and values that your data do not have are kept. What nobody may see must not be in `nodes` and `edges`: a look is no protection. It can also make nodes invisible without hiding them, by a colour that lets all through.

### Labels

Labels have the font of the element around the graph and the colour of `--skg-label`. `labels` says how the names of the nodes
are written:

| `labels` | What is written                                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `plain`  | the default: a name stands where nothing else is, beside, over or under its node, or else on a ground over a few lines               |
| `pills`  | each name on a tint of its node's colour, which may cover up to eight lines of other nodes where nothing free is left                |
| `off`    | the shape of the graph alone; only nodes that are hovered, selected, spotlit or current have their name. Boxes keep the text in them |

- In `radial`, a node with three or more under it is read by all that hangs on it. Where nothing else is free its name covers
  a part of any number of lines, on a ground, those of other nodes too. The same holds in every layout for the root and for
  nodes that you draw larger. With `pills` it holds for such families in `hierarchy` too. No name covers a node or another
  name, and the head of an arrow only where a name that is to be there in any case has no other place.
- With `plain`, a dozen names at most, those that matter most of the ones that find no free ground where the whole graph is
  seen, stand over up to three lines each, also over those of their own node. The others show as the view comes closer.
- `pills` name more nodes where lines are in the way, in a small graph as in a large one, and most in `hierarchy`. Where
  every name finds free ground they bring nothing, and under `force` little, since there nodes are in the way, which no name
  covers.
- A pill has a soft tint of its node's own colour and a fine border, on a light and on a dark page: a name is seen over dense
  lines, and to which node it belongs, as in the legend. The tint gives way to the letters, which keep a contrast of 4.5 to 1
  wherever the labels have it on the drawing. Where a tint would not be seen, as at a white node on white, it is a quiet grey.
  The name of a node that is hovered, selected or current is turned round: dark on a light page, light on a dark one.
  `--skg-pill` gives all pills one ground of your own, and `--skg-pill-text` their letters.
- `--skg-pill-text` is your own colour on light and on dark pages: give it one for each, as `light-dark(#1f2937, #ffffff)`, or the
  letters are hard to read on one of them.
- A change of `labels` moves nothing in the drawing, and leaves the graph as text and the names for assistive technology as
  they are. A PNG shows what the drawing shows.
- A name is on up to three lines. The nodes that matter most in the layout have theirs first, and more appear as the view
  comes closer. Hovered, selected, spotlit and current nodes always have theirs. A name that is too long is cut, and whole
  on a node that is hovered, selected or current.
- An edge shows its label, or its type without one, while it is hovered: slanted, on a ground with square corners, which no
  name of a node has. Where many edges share a line, as in a large hierarchy, the pointer often meets another one than you
  meant; the one it met is drawn over the others from node to node. Closer up they can be told apart. The keyboard does not
  reach edges; the graph as text tells every relation.
- A chosen edge and the one of `pointedEdge` show their names in the same way, whatever `labels` says. Where several are
  chosen, no name lies over another one: that of the line under the pointer is written first, then that of `pointedEdge`,
  then the others in the order of `selectedEdges`, and one without room is left out. Of very
  many, only the first 200 are tried.
- When a token changes its colour, the labels take it by themselves.

## Layouts

| `layout`     | What it is for                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| `auto`       | the one of the next three that fits the data, see below                                              |
| `force`      | any graph; it settles before the user's eyes, about three seconds for 2,000 nodes on a fast computer |
| `hierarchy`  | ranks, each parent beyond its children, with the edges led between the nodes                         |
| `radial`     | one node in the middle and the others around it by their steps, children beside their parent         |
| `concentric` | the nodes with the most edges in the middle                                                          |
| `grid`       | rows and columns                                                                                     |

`auto` is the default, also for a name that is none of these, and chooses by the data alone:

1. Where one node is joined to more than half of the others, three at least, it is `radial`.
2. Otherwise it is `hierarchy` where most edges are of the `hierarchyTypes` or all of them are nearly a tree, and `force`
   for everything else.
3. The view only turns the picture, and one too narrow for two columns of names gets a single column.

`onlayout` tells which layout `auto` stands for, by the same name in a wide view and in a narrow one, and
`GraphLayoutChooser` shows it. The same data in the same view give the same picture where a graph is laid out from the start.
One that grows or shrinks keeps the layout that `auto` chose at first, or each node that is opened might turn the whole picture;
`relayout()` has it choose again.

`radial` is for one node and its surroundings, and at its best up to about 100 nodes. Up to 100 nodes, the middle
among them, each neighbour has a row of its own in a column at the left or at the right, with what ranks above the middle over it, unless
more nodes hang on those alone than there are of them, as with siblings of the middle, or more than 40 rank above it: then these stand in the columns too. They also do where you
name no `hierarchyTypes` and the row above the middle has no room for its names, or leaves too little for two columns and a
single one would be too high for the view: nothing tells parents from other neighbours then. In a graph that changes they stay
in the columns until it is laid out anew. Where the view would cut more than seven of ten names in two columns, the same stands in one, and what ranks above the middle in
steps that lead down to it; without `hierarchyTypes` that is so for up to eight nodes that the middle leads to, and more of
them stand below it with the others, if names have room there. With more than 100 in all that can be reached from the middle, they stand on rings around it, and
the whole view is an overview. The larger a branch is, the more of the circle it has, and the rings are as large as it takes
for no two lines of a tree to cross. There are two exceptions. Where a node has several parents, the lines to those that do
not lead to the middle first may cross others. And where a node far out has a very large family, so that the rings would have
to be more than two and a half times as large for it, its lines may run across the middle. A graph that grows keeps its rings
as large as they are while there is room, and its columns up to 120 nodes; one that shrinks keeps its rings down to 80, and
may stay up to half as large again as it has to be, so that one node more or less does not turn the picture.

In its two columns each name needs a row. With letters of 16 pixels allow 80 pixels and 7 more for each neighbour, so 360
for 40 of them, and with letters of 12 pixels 80 and 6 more for each, so 320. That is where all neighbours are related in
the same way and the columns are about equally long. With several relations one column can be longer, and each relation
after the first in a column takes a row of its own: allow 80 pixels and twice as much for each name and each further
relation in the longer one. A drawing that is a little lower leaves out many names at once, and more height or a smaller
`font-size` of the element around the graph brings them back.

`layoutOptions` has:

- `hierarchyTypes`: the types of the edges that rank. Without it both `hierarchy` and `radial` rank along every edge, and with an
  empty list along none.
- `direction`: where an edge leads, from its source to its target. With edges from child to parent `BT`, bottom to top, has the
  parents on top, and `RL` has them at the left. The default, `auto`, goes by the shape of the view that the graph is laid out
  in: it is the one of these two in which the whole graph with room for its names is seen larger there, and `RL` where they
  are alike. A low and wide view so rather has the parents on top. With edges from parent to child take `TB` or `LR`.
- `center`: the ids in the middle of `radial`; without it the node with the most edges. Another `center` has the graph laid out
  from the start, and `auto` chooses its layout again: name `radial` yourself where the middle moves with your user.

Which way your edges lead decides `direction`. Both of these draw the organ above the heart or at its left:

| Your edge says       | `source` | `target` | `direction`          |
| -------------------- | -------- | -------- | -------------------- |
| heart is an organ    | `heart`  | `organ`  | `BT`, `RL` or `auto` |
| organ has part heart | `organ`  | `heart`  | `TB` or `LR`         |

A `hierarchy` of more than about 150 nodes is an overview when it is whole: many edges share a line, and who belongs to whom
is read closer up. A node with several parents hangs by a strong line under one of them; thin lines lead to the others. In a view too narrow for
the ranks side by side, all nodes stand in one column, each some steps in under the parent it hangs by, as in an outline;
another of its parents may stand further down there.

A graph that grows or shrinks keeps its picture, also where its nodes and edges come in another order, as long as at least two of its nodes stay: else it is another graph, which is laid out from the start. `hierarchy` and `radial` are laid out again around the node that got the most
new neighbours, or else lost the most: it stays where it is, and the others glide to their places. In a `hierarchy` of boxes the rows in view stay instead:
the last one under that node that stands before all that came or went, so that new rows follow below. If none of those is in view, as where a group comes back above the others, the node itself stays, or else another row in view. Of a list that is closed with nothing left in view its parent comes there. `force` settles from
where the nodes are. In `radial` what ranks above the middle stays in its rows when the graph grows, however many come: where a
parent is opened and its children crowd one row, call `relayout()`, or make that parent the `center`. Under `concentric` and `grid` the nodes stay, and new ones go near their neighbours. `relayout()` lays
all out from the start. While `force` settles for the first time, nodes that are added start it again, so pass a graph that
arrives in parts in few steps. While the graph is hidden, as by `display: none`, `force` waits, and goes on when it is shown.

## A layout of your own

```svelte
<script module>
  // npm install @dagrejs/dagre
  import dagre from "@dagrejs/dagre";
  import { GraphView } from "@coding_doc/sveltekg";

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

<script>
  let { nodes, edges } = $props();
</script>

<GraphView {nodes} {edges} label="Anatomy" layout={layered} />
```

In TypeScript the function's type is `LayoutFunction`. The function is given the nodes and edges, hidden ones too, `layoutOptions`, and as a third argument the [room](#boxes-with-their-names-inside): the size of each node and of the view. It answers a `Map` from node id to
`{ x, y }`, or a promise of one, from a worker or a server for example. It is asked again when the graph, the
function or one of the three `layoutOptions` (`hierarchyTypes`, `direction`, `center`) changes, and by `relayout()`; so keep one function while the layout stays. The graph changes with its nodes, its edges and
their ends and types: when only other fields of yours have changed, such as places from a server, call `relayout()`. Call it too when options of your own or the order of the nodes have changed. Only the latest answer counts. While a
first answer is awaited, a notice stands in place of the graph; while one for a graph that has grown is, the picture
stays. A node without a usable place, two numbers of at most a thousand million, goes near its neighbours, and where the function fails, `force` stands in, or the last picture where that cannot be loaded: both are
told to `ondataissue`. The package does not test or maintain other layouts.

## State and events

The application owns the state and passes it in: `selected` (ids; a node that is out of sight stays so, and `fitNodes` or `flyTo` brings it into view), `spotlight` (the id of a node: all but it and its
neighbours is muted; or a list of ids: all but these nodes and the lines among them is muted), `pointedNode` (the id of a node that looks as if the pointer were over it), `showNode` and `showEdge` (what they hide keeps its place; they answer true or false at once, and protect nothing, since the page has all the data). It hears of `onnodeclick`,
`onnodedblclick` and `onbackgroundclick`. The second argument of a click on a node says whether it is `additive`, with Ctrl, Cmd or Shift: for a selection of several. On a Mac a click with Ctrl is the secondary one, which asks for a menu: there it is Cmd or Shift. A node can be dragged and stays there until the next layout, unless `draggable={false}`. `controls={false}` takes the buttons to zoom away,
and `controls="below"` puts them in a line under the drawing, where they cover nothing.

Lines are chosen and pointed at as nodes are. `selectedEdges` takes the `id`s of the chosen edges, and `pointedEdge` the `id`
of one whose line looks as if the pointer were over it. Both lines are drawn over the others, with their names. Neither
moves anything, and an `id` that is unknown or hidden does nothing. `onedgeclick` hears of a click or a tap on a line, with your
edge and `additive` as for a node. A click on a line is no click on the background, and a double click on it zooms. With
`onedgeclick` the lines have the pointer cursor.

A finger has room. A tap or a long press up to 22 pixels from the middle of a node is on the nearest node. With `onedgeclick`, one up to about 12 pixels beside a line is else on the line, unless a larger node is nearer. The middle of a line is always the line's, so a short one between two nodes can be chosen there, or after zooming in, or by its button in the graph as text. A long press on a line near a node asks for the line's menu in the middle of the line, and elsewhere where nodes have no menu, also without `onedgeclick`. A finger that moves from beside a node moves the view.

`onedgepoint` hears of the line that the mouse or a pen is on, and of
`undefined` when none is. Where a line stands for several edges that are alike, it hears of the first, and of the next one
once that is hidden. A node over a line wins. A finger does not count, and the keyboard does not reach lines: it has the
buttons in the [graph as text](#keyboard-and-text).

`showNode` and `showEdge` answer `true` or `false`; `null` and nothing hide. With any other answer nothing of the graph is shown,
as it is not known what is to be hidden, nor where one of them throws: a sentence stands in its place, on a server too, and
`ondataissue` hears of `failed-filter`. Of a number, as `node.count`, make `Boolean(node.count)`.

To hide whole types there is `hidden`, `{ node, edge }` with lists of types, the same object that `GraphLegend` takes. It works beside `showNode` and `showEdge`: what one of
them hides is hidden. A field of another name, as `nodes`, or anything but an array or a `Set` of types is unclear, and nothing of the graph is shown then either. Missing or `null`, it hides nothing. The page has all the data here too:
`hidden` protects nothing.

What `hidden`, `showNode` or `showEdge` hides keeps its place, so a hole stays where it was, also after `relayout()`. To close it, hand in fewer nodes and edges.

Over the drawing the wheel zooms and one finger moves the view, and the page does not scroll. Where the view lies in a page
that scrolls, above all on a phone, give it `gestures="shared"`, or a finger that comes down on the drawing never gets past
it. The wheel, one finger and a pen then scroll the page; the wheel zooms with Ctrl or Cmd held, two fingers move and zoom the view,
and nodes are dragged with the mouse only. The buttons, the keyboard, a tap and a long press do what they do in any case.

`onnodecontextmenu`, `onedgecontextmenu` and `onbackgroundcontextmenu` ask for a menu, by a secondary click or a long press, and
on a node also by the menu key, Shift+F10 or its button in the graph as text. They hand over your object and the point in the
window. The browser's own menu then stays away.

Two callbacks tell of the node a user is at, and they are not the same:

- `oncurrent` hears of the node that the keys act on. It stays that when the focus leaves the drawing. A press tells of it too,
  before its click. The click, or the menu it asks for, is that of what was pressed, also when what you show then moves the drawing.
- `onnodepoint` hears of the node that is pointed at by now, and of `undefined` when none is: the one that the mouse or a pen
  has come to, or that got the visible focus of the keyboard, whichever was last, and the other one when that ends. It is for a
  passing mark in another view, which hands its own to `pointedNode`. `pointedNode` mutes nothing, moves no view, and
  `onnodepoint` hears nothing of it.

A finger points at nothing, nor does a pen that scrolls the page, so let nothing depend on `onnodepoint`. It also hears of a node without a move of the user: when
a layout or a move of the view has ended with another node under a pointer that rests, and of none when the node goes. So do
not move the view from it.

## Opening nodes and other data

A graph that changes more often than about twice a second in `force`, `hierarchy` or `radial` shows the names of new nodes once it
rests: gather what comes that fast.

An explorer starts small and adds what the user asks for. Change the data and, in the same step, say what is to be in view:
nothing has to be awaited. The methods act on the data as they are once your change is on the page, and wait for a drawing
that is still loading.

```svelte
<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  let { load } = $props();
  // `.raw`: another array is other data, and your objects stay yours
  let nodes = $state.raw<GraphNode[]>([{ id: "heart", label: "Heart" }]);
  let edges = $state.raw<GraphEdge[]>([]);
  let graph = $state<GraphView>();

  const keyOf = ({ id, source, target, type, label }: GraphEdge) =>
    JSON.stringify([id, source, target, type, label]);

  async function open({ id }: GraphNode) {
    const more: { nodes: GraphNode[]; edges: GraphEdge[] } = await load(id);
    // A node may be opened twice, and a neighbour be there already
    const ids = new Set(nodes.map((node) => node.id));
    const keys = new Set(edges.map(keyOf));
    nodes = [...nodes, ...more.nodes.filter((node) => !ids.has(node.id))];
    edges = [...edges, ...more.edges.filter((edge) => !keys.has(keyOf(edge)))];
    graph?.fitNodes([id, ...more.nodes.map((node) => node.id)]);
  }
</script>

<GraphView
  bind:this={graph}
  {nodes}
  {edges}
  label="Anatomy"
  onnodedblclick={open}
/>
```

As long as the view shows the whole graph it goes on doing so by itself. Once the user has moved it, or a node in it, or `flyTo` or
`fitNodes` has moved it, it stays where it is when the graph changes, and what is new may be out of sight: that is what `fitNodes` is for.
There are exceptions, where the picture takes another form and the graph is shown whole once more: for example where a long row above the middle of a growing `radial` graph goes into the columns beside it, where such columns become rings or rings become columns, or where only one node of the graph is left.

**Only a node and its neighbours.** There are two ways, and they keep different things:

|                       | Hide the others: `showNode`                             | Hand in fewer nodes and edges                                                                                  |
| --------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| The nodes that remain | stay where they are, so they may be far apart           | come close together, as the layout is made again; with `concentric` and `grid` they stay                       |
| In view               | call `fitNodes(ids)` with the change                    | happens by itself, or `fit()` if the view has been moved                                                       |
| On the way back       | the picture is as before; call `fit()` to see all of it | the graph has grown, and its picture is another one than before; `relayout()` makes it as if it were the first |

To point the neighbours out and leave the rest there, `spotlight` is enough. To keep a whole way in sight, as from a node up to
the top of a `hierarchy`, give it the ids of all nodes on that way. Each node of the list has its name and stays large, as a selected one does, so names can lie
over each other where many stand close. An empty list, or one of which no node is shown, mutes nothing.

**Another data set.** When two or more nodes are in both, as in another extract of the same terminology, the graph takes it for
one that has grown or shrunk, and keeps its picture and the layout that `auto` has chosen. Call `relayout()` in the same step as
you hand it in: it is then laid out as if it were the first. A `{#key}` around `GraphView` does so too, and makes everything
anew: the drawing, the focus in it and whether the text is open. An answer that is still on its way then, as in `open` above,
belongs to the data before: leave it out.

**What is hidden or gone** stays in what you hold. A node in `selected` or `spotlight` that is hidden or no longer there is
passed over, and is marked again when it is back. Clear it yourself where a panel beside the graph would go on showing it.

## Parts

- **`GraphSearch`** finds nodes by label or id as the user types and hands the chosen one to `onchoose`. Enter takes the only
  match without an arrow key, but none that has come to its place since. It shows `limit` matches at first, ten by default, and
  its last entry shows more, up to all of them. It can [find edges too](#a-search-for-edges), and
  offer [two switches](#exact-and-case-sensitive) to find less.
  `findNodes(nodes, query, limit)` is the search for nodes alone. Both find what is in the `nodes` they are given: where `showNode` hides
  some in the graph, pass them `nodes.filter(isShown)`. A type that is no text is read as one, so in data that nobody has checked compare `String(node.type)`.
- **`GraphLegend`** lists the types and the [rules](#by-the-columns-of-your-data) with samples from the same `graphStyle`. With `ontoggle` the entries of types are buttons; you hold
  what is hidden, and pass it to `hidden` of the legend and [of the graph](#hiding-types). `typeLabels` gives the types [other words](#types-in-words), and `nodeTypes` and `edgeTypes` say which are listed.
- **`GraphLayoutChooser`** is a select of the `layouts` you offer. Pass what `onlayout` reports as `resolved`, and it names the layout that `auto` stands for.
- **`GraphMinimap`**, between the tags of `GraphView`, is an overview in the corner of the drawing: each node is a dot, and a
  frame shows what is in view. A press or a drag in it moves the view: with it a view that has come closer can be moved
  without dragging, by one click or tap.
- **`GraphMenu`** is a menu with the keys that assistive technology expects. You hold where it is open:

  ```svelte
  <script lang="ts">
    import {
      GraphMenu,
      GraphView,
      type GraphNode,
      type MenuPoint,
    } from "@coding_doc/sveltekg";

    let { nodes, edges, expand } = $props();
    // `.raw`, so that it is your object and no copy
    let about = $state.raw<GraphNode>();
    let at = $state.raw<MenuPoint>();

    function open(node: GraphNode, point: MenuPoint) {
      about = node;
      at = point;
    }
  </script>

  <GraphView {nodes} {edges} label="Anatomy" onnodecontextmenu={open} />
  <GraphMenu
    {at}
    label={about?.label ?? ""}
    items={[{ label: "Expand", onselect: () => expand(about) }]}
    onclose={() => (at = undefined)}
  />
  ```

  Its items may change while it is open. What is pressed or has the focus then stays what it was; where that item goes, the
  menu itself has the focus, and Enter runs nothing. Items with one label cannot be told apart, so give each its own.

- **What else you put between the tags** of `GraphView` lies over the drawing, positioned by your own rules.

### Hiding types

```svelte
<script lang="ts">
  import {
    GraphLegend,
    GraphSearch,
    GraphView,
    type GraphEdge,
    type GraphHiddenTypes,
    type GraphLegendEntry,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  let { nodes, edges }: { nodes: GraphNode[]; edges: GraphEdge[] } = $props();
  const graphStyle = {
    nodeTypes: { organ: { shape: "square" }, region: { shape: "diamond" } },
    edgeTypes: { part_of: { width: 3 } },
  } as const;

  let hidden = $state<GraphHiddenTypes>({});
  let graph = $state<GraphView>();

  function toggle({ kind, type }: GraphLegendEntry) {
    const types = hidden[kind] ?? [];
    const others = types.filter((one) => String(one) !== String(type));
    const wasHidden = others.length < types.length;
    hidden = { ...hidden, [kind]: wasHidden ? others : [...types, type] };
  }

  // The search finds what is in the nodes it is given. A type may be a number, which the legend has as a text
  const isHidden = ({ type = "" }: GraphNode) =>
    (hidden.node ?? []).some((one) => String(one) === String(type));
  const shown = $derived(nodes.filter((node) => !isHidden(node)));
</script>

<GraphSearch nodes={shown} onchoose={({ id }) => graph?.flyTo(id)} />
<GraphView
  bind:this={graph}
  {nodes}
  {edges}
  label="Anatomy"
  {graphStyle}
  {hidden}
/>
<GraphLegend {graphStyle} {hidden} ontoggle={toggle} />
```

- `hidden` is plain data, which your application can store. Check what comes back from a store before your own code reads it, as the search does here: the graph shows nothing where
  it is unclear, but the legend and the search do not know that.
- A text hides what has a style by it in `graphStyle`: `"1"` also the type 1, and an empty one what has no type. The number 1 hides only the number.
  A type that is `null`, as databases have it, is one of its own: `null` in the list hides it, and with it what has no type.
- An entry of the legend that comes from `graphStyle` stands for the text and the number, and is marked as hidden where the text is in the list. For types that are numbers pass them to
  the legend as `nodeTypes` or `edgeTypes`.
- What nobody may see must not be in `nodes` and `edges`: hiding takes it from view, not from the page.

### All parts together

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

### A search for edges

Give `GraphSearch` the `edges` and `onchooseedge` too, and it finds both. An edge is found by its `label` and by its `type`, in
the words of `typeLabels` where there are some, and by a query that runs on from one part of its line to the next: "part of
hea" finds "Heart valve → part of → Heart". A node's name alone does not bring the node's edges. You get
your own object.

```svelte
<script lang="ts">
  import {
    GraphSearch,
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  let { nodes, edges }: { nodes: GraphNode[]; edges: GraphEdge[] } = $props();

  let graph = $state<GraphView>();
  let selected = $state<string[]>([]);

  function show(...ids: string[]) {
    selected = ids;
    graph?.fitNodes(ids);
  }
</script>

<GraphSearch
  {nodes}
  {edges}
  onchoose={({ id }) => show(id)}
  onchooseedge={({ source, target }) => show(source, target)}
/>
<GraphView bind:this={graph} {nodes} {edges} {selected} label="Anatomy" />
```

Both nodes are then marked and in view. To mark the line itself, give the edges an `id` and pass that as `selectedEdges`. Where there is no drawing `fitNodes` does nothing: the
two are marked in the text, and the focus stays in the field. Where `showEdge` hides some edges, pass
`edges.filter(isEdgeShown)`; those of a node that is not in `nodes` are left out by themselves.

A list with nodes and edges shows five of each at first, and more of one where there are less of the other.

The field keeps the name that was chosen last. Where other data take the place of these, as those of another user, put a `{#key}`
around the search too.

### Exact and case sensitive

With `switches` the user has two checkboxes under the field, both off at first:

- **Exact** finds only what is the query as a whole: a node by its label or its id, an edge by its label or its type. A part of
  them, or a piece of an edge's line, finds nothing then, and so does an edge without a label and a type.
- **Case sensitive** finds only what has the capital and small letters, and the accents, of the query.

Spaces around the query never count, and several in a row are as one. Of each text the first 1,000 characters are compared, and
200 of an edge's type: two longer labels that begin alike are the same to Exact, and a longer type is not found by it.
`findNodes` has no switches.

## Beside a table

A graph and a table often show the same records. Neither needs to know the other: the application holds what is selected and
what is shown, and gives it to both. With [SvelteDT](https://github.com/hniedner/sveltedt), a data table by the same author
(`npm install @coding_doc/sveltedt`):

```svelte
<script lang="ts">
  import {
    DataTable,
    Pagination,
    type DataTableColumn,
  } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import { GraphView, type GraphNode } from "@coding_doc/sveltekg";
  import "@coding_doc/sveltedt/styles.css";
  import "@coding_doc/sveltekg/styles.css";

  const nodes: GraphNode[] = [
    { id: "heart", label: "Heart", type: "organ" },
    { id: "valve", label: "Heart valve", type: "part" },
    { id: "chest", label: "Chest", type: "region" },
  ];
  const edges = [
    { source: "valve", target: "heart", type: "part of" },
    { source: "heart", target: "chest", type: "located in" },
  ];

  // What both show and what is selected in both: ids, held once
  let withParts = $state(true);
  let selected = $state<string[]>([]);
  const isShown = ({ type }: GraphNode) => withParts || type !== "part";

  function toggle(id: string) {
    selected = selected.includes(id)
      ? selected.filter((one) => one !== id)
      : [...selected, id];
  }

  // The box in the table's head stands for the rows of its page
  function selectPage(all: boolean) {
    const page = (source.table.rows ?? []).map(({ id }) => id);
    const others = selected.filter((id) => !page.includes(id));
    selected = all ? [...others, ...page] : others;
  }

  const columns: DataTableColumn<GraphNode>[] = [
    { id: "label", label: "Name", value: ({ row }) => row.label },
    { id: "type", label: "Type", value: ({ row }) => row.type ?? "" },
  ];
  const source = createLocalSource<GraphNode>({
    rows: () => nodes.filter(isShown),
    columns: { label: {}, type: {} },
    tableColumns: columns,
    locale: "en",
    query: { limit: 10 },
  });
</script>

<label><input type="checkbox" bind:checked={withParts} /> Parts</label>
<DataTable
  {...source.table}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Anatomy"
  regionLabel="Anatomy, as a table"
  selection={{
    isSelected: ({ row }) => selected.includes(row.id),
    name: ({ row }) => row.label,
  }}
  onselectrow={({ rowId }) => toggle(String(rowId))}
  onselectpage={selectPage}
/>
{#if source.pager}
  <Pagination {...source.pager} label="Pages of the table" />
{/if}
<GraphView
  {nodes}
  {edges}
  {selected}
  showNode={isShown}
  label="Anatomy"
  onnodeclick={({ id }) => toggle(id)}
/>
```

A box in the table marks its node, and a click on a node checks the box of its row, also on another page of the table. What
`isShown` leaves out is gone from both, and the other nodes keep their places. The ids are compared as text, so they must be the
same in both.

What the user points at in one can be marked in the other. Hold it once, as the last that either has told:

```svelte
<script lang="ts">
  let pointed = $state<string>();
</script>

<DataTable
  onpointrow={(id) => (pointed = id === null ? undefined : String(id))}
  pointedRow={pointed}
/>
<GraphView onnodepoint={(node) => (pointed = node?.id)} pointedNode={pointed} />
```

Neither calls back when it is set from outside, so this goes round in no circle. The two callbacks differ: the graph's gives
your node or `undefined`, the table's the id of the row or `null`; and the graph tells the last of the pointer and the
keyboard's focus that has changed, while SvelteDT 1.3 stays with the row under a mouse that rests while the keys move.
With `spotlight={pointed}` in place of `pointedNode` all but the node and its neighbours is muted, which is much movement
for a mouse that runs down a table.

A mouse that leaves the table clears what both share, also the mark of a node that the keyboard is on. Where your users work
with both at once, keep one variable for what each side has told, and give each side the other's.

SvelteDT's guide [Link the table with a second view](https://github.com/hniedner/sveltedt/blob/main/docs/guides/linked-views.md)
goes on from here, with a server's rows and a search that both follow.

**Lines and their rows.** A table may list relations instead. Give each edge an `id`, hold the chosen ones and the one that
is pointed at once, and both sides show them:

```svelte
<script lang="ts">
  import { GraphView, type GraphNode } from "@coding_doc/sveltekg";
  import "@coding_doc/sveltekg/styles.css";

  const nodes: GraphNode[] = [
    { id: "heart", label: "Heart" },
    { id: "valve", label: "Heart valve" },
    { id: "chest", label: "Chest" },
  ];
  const edges = [
    { id: "r1", source: "valve", target: "heart", label: "part of" },
    { id: "r2", source: "heart", target: "chest", label: "located in" },
  ];
  const names = new Map(nodes.map(({ id, label }) => [id, label]));

  let chosen = $state<string[]>([]);
  let pointed = $state<string>();

  function toggle(id: string) {
    chosen = chosen.includes(id)
      ? chosen.filter((one) => one !== id)
      : [...chosen, id];
  }
</script>

<table>
  <caption>Relations</caption>
  <tbody>
    {#each edges as { id, source, target, label } (id)}
      <tr
        aria-current={pointed === id}
        onpointerenter={() => (pointed = id)}
        onpointerleave={() => (pointed = undefined)}
      >
        <td>
          <button
            type="button"
            aria-pressed={chosen.includes(id)}
            onclick={() => toggle(id)}
          >
            {names.get(source)}, {label}, {names.get(target)}
          </button>
        </td>
      </tr>
    {/each}
  </tbody>
</table>
<GraphView
  {nodes}
  {edges}
  label="Anatomy"
  selectedEdges={chosen}
  pointedEdge={pointed}
  onedgeclick={({ id }) => toggle(id)}
  onedgepoint={(edge) => (pointed = edge?.id)}
/>
```

A button in the table chooses its line, and a click on a line presses the button of its row. The row and the line that are
pointed at are marked on both sides.

## Methods

They are reached through `bind:this`, in TypeScript with `let graph = $state<GraphView<Concept, Relation>>()`.

- `fit()` shows the graph whole, `zoomIn()` and `zoomOut()` go a step, `flyTo(id)` goes to a node, `fitNodes(ids)` has some nodes in view, and `relayout()` lays the
  graph out anew. While the drawing is loading or taken away they wait for it. Where there is none `flyTo(id)` goes to the
  node's entry in the text and the others do nothing. `relayout()` takes the size that the drawing has at that moment: where a
  CSS transition changes it, call it at the end.
- `fitNodes(ids)` has these nodes in view with room for their names, no closer than `flyTo` goes to one. Where they lie far
  apart in a large graph the view is hardly closer than the whole, and as there, not every node has its name: pass the ids as
  `selected` too where all of them are to have theirs. It keeps the nodes in view while a layout moves them and when the
  drawing gets another size, until the user moves the view, something else is asked for, or the graph gets other nodes or
  edges: then call it again, which may be at once with the change.
  It goes by what is shown when the view moves, so change `showNode` and call it at once. Ids that are hidden or unknown
  are passed over; without any other nothing moves. The ids of all nodes are what `fit()` shows. A node with its neighbours:

  ```js
  const around = edges.filter(
    (edge) => edge.source === id || edge.target === id,
  );
  graph.fitNodes([id, ...around.flatMap((edge) => [edge.source, edge.target])]);
  ```

- `toPng({ whole, scale, surface })` promises a `Blob`, a PNG picture of what is in view with its labels, or with `whole: true`
  of the whole graph. `scale` is its pixels to one of the page, before any CSS `zoom` or `transform`, 2 if it is not given, and `surface: false` leaves the
  background out. With `whole: true` a graph without a box is as large as `fit()` shows it in the drawing, and one with a box as large as at 1:1, as told below. It is rejected with an `Error` that says why where there can be none: without WebGL2, without nodes, while the graph has no size as under `display: none`, where the
  drawing could not be loaded or a filter failed, while the browser has taken the drawing away, once the graph has left the page, or in a size
  that the browser cannot make. So await it before you take the graph away. While the notice stands that the
  graph is being arranged it waits for the end of that, which for a graph that is hidden comes only once it is shown.
  In rare cases Chromium was asked for a picture and it never came. So after ten seconds, or later for more than 24 million pixels, it is written another way,
  for which the page stands still: about a tenth of a second for a usual picture, and up to some seconds for a very large one.

```js
const picture = await graph.toPng({ whole: true });
const link = document.createElement("a");
link.href = URL.createObjectURL(picture);
link.download = "graph.png";
link.click();
URL.revokeObjectURL(link.href);
```

**A picture of a graph of boxes.** With `whole: true` the picture of a graph with a box shows all of it at 1:1, so that every name can be read:

- Its size comes from the graph and not from the drawing on the page: a tall graph gives a tall picture, and a small one may
  give a picture that is smaller than the drawing. 30 pixels of the page stay free around it, more where a name beside a dot
  needs them. Nodes that are hidden keep their places, so there is room for them too.
- It has at most about 33 million pixels, as 2,000 by 4,000 of the page at scale 2, and fewer where the browser or the graphics card
  cannot make so many, as Safari on an iPhone, or has a limit for the longer side, often 8,192 or 16,384. Where the graph needs more at the `scale` you ask for, the picture
  gets the largest scale that fits, and a development build says so once in the console. The names of a very large graph may then be too small to read.

The view goes with the graph while it settles, until the user presses the drawing or the overview map, or zooms, and again
after `fit()`. When it has settled, or has grown or shrunk, a view that showed all of it and in which nobody has moved anything since glides to
the whole again if some of the graph is out of sight by then, or if it takes up less than a quarter of the room it could have.
Otherwise the view stays where it is, as it does when nodes are hidden.

## Keyboard and text

The drawing is one Tab stop. Arrow keys go to the nearest node that way. Space is a click. With Shift, Ctrl or Cmd held it is one that adds to a
selection (`additive`); a Mac may keep Space with Ctrl or Cmd for itself, so name Shift to your users. Enter is a double click,
without the clicks that come before one of the mouse: where a click selects and a double click opens, let the double click
select too. `+`, `-` and
`0` zoom, `+` and `-` with the current node in view, and Shift with an arrow key moves the view. The focus is on a button over the current node, and `oncurrent` hears
which that is. Where that node goes, the one nearest to it has the focus: Space, Enter and the keys for a menu then do nothing
for half a second, as they may have been meant for the one that is gone, or until the next arrow key or a press on a node.

"Graph as text" under the drawing lists every node with its [type](#types-in-words) and the edges that leave it and those that arrive, by relation. What has a frame chooses
in the drawing: the name of a node, and the arrow → of an edge. What is blue and underlined goes to another entry of the text and chooses nothing. A
small arrow after it says where that entry stands: ↓ further down, ↑ further up. Safari before 17.4 does not show these small arrows, and a
screen reader does not read them.

The node at the other end of an edge is such a blue button. It is called by that node alone, in a group that is called by the relation. Each
of these buttons is a Tab stop, so a text with more than 20 has one before it that leads past them all, and one after it that
leads back to the summary, which opens and closes the text. Where the entry that has the focus goes, the entry in its place
has it, and no button there: Enter and Space do nothing until the user goes on with Tab. A type, the label of an edge and a name at the other end of one are
written with their first 200 letters, a name in its own entry with its first 1,000. With `onnodeclick` a node's name is a button with a frame; without it the entry of a
node that is `selected` says so in words. With `onedgeclick` each edge has its framed arrow after the name of its target, in the
entry of its source. The two stay together where a line breaks. The arrow is called by the whole statement, as "Heart, part of, Chest", which the message `edge`
words, and with `selectedEdges` it says whether the edge is chosen. Without `onedgeclick` a chosen edge says so in words,
by the message `selected` with the name of its target. A double click has no
counterpart there, so offer what it does in another way as well, as in the menu.

The open text is as long as it takes, so that the page's own search and scrolling work as in any text; it is closed at first where
there is a drawing. Where that makes a page too long, `--skg-text-height`, such as `24rem`, is the largest height of its list,
which then scrolls in itself. On paper it is whole, but in a pane that the graph fills.

With `prefers-reduced-motion` nodes do not glide to their places: a notice stands until a `force` layout is at its end. All that moves the view does so at once, but for the wheel, with which it still glides for up to a quarter of a second.

## What it costs

`GraphView` adds about 31 kB to a small page that is built with Svelte (compressed), and `GraphLegend` 2 more. The drawing,
about 158 kB, is loaded when a graph is shown, and with it the layout that the graph needs: about 9 kB for `radial` or
`hierarchy` and 6 for `force`, which `auto` may stand for, and which also takes over from a layout of your own that fails.
`grid` and `concentric` come with the drawing. A layout is loaded once for all graphs of the page. What
[boxes](#boxes-with-their-names-inside) need, about 3 kB, is loaded the same way when a graph's data first have one, and
a first picture waits for it.
Unlike a layout's, this request is waited for by everything, new data, filters and styles too: until the answer the
picture of before stands, marked as busy, and a click on it hands over what it shows. Where other data are those of another
user, put a `{#key}` around the graph. Where it fails, the graph says that it could not be drawn, since that picture may
show what is gone or hidden by now. The graph as text has the new data, `toPng()` is rejected, and a development build tells
of the failure in the console. The next change of the data, the styles or the layout, or `relayout()`, asks again. The text, which is open by then, stays open.

**In an application that Vite builds, 15 kB less.** The drawing library carries the programs that the graphics card runs with all
their comments, which no minifier takes out of a text. A plugin of this package does:

```js
import { shortShaders } from "@coding_doc/sveltekg/vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

export default { plugins: [shortShaders(), svelte()] };
```

The drawing then takes about 143 kB in place of 158. It looks the same, and nothing else changes. With SvelteKit, `sveltekit()` stands there in place of `svelte()`.
The plugin works in a build alone, not while you develop.

In Safari there is one failure that no later request mends. Your bundler may put a module that two of these files share
into a third file. If that third one fails to load once, as in a moment without a connection, Safari does not fetch it
again until the page is loaded anew, while Chrome and Firefox do. With a layout, the graph that is shown stays; with boxes,
it says that it could not be drawn. The same holds for two
components of your own that both load `GraphView` later, by `import()`: put them into one file, or have your message
offer to load the page anew.

A change to a layout that the page has not loaded yet takes a request. Only the arrangement waits for it: new data,
filters and styles are drawn at once, by the layout and options that drew last, or where those would need another one too,
by the layout that the nodes stand in. Meanwhile the drawing has `aria-busy="true"`, `onlayout` hears nothing, and what
you ask of the view (`fit`, `fitNodes`, `flyTo`, zooming, `relayout`, `toPng`) is done once the layout is there. A page's
first picture has nothing to stand in for it and comes with the layout.

Where a layout cannot be loaded, as offline or on an old page after a new deployment has removed its files, a development
build tells once in the console, the graph goes on in the layout that stood in, and what was asked of the view is done on
it. The layout is asked for again when you give another layout or other options, or call `relayout()`; not by data,
filters, styles or a resize. A layout of your own that fails where `force` cannot be loaded leaves the last picture, and
`ondataissue` hears of `failed-layout`. Without any picture the graph says that it could not be drawn, and the next change of the data, the styles or the layout, or `relayout()`, asks again, also from within that handler. Limit how often a handler calls `relayout()`: offline, each call fails anew. In Safari perhaps only a page loaded anew helps. So that pages that
are open can still load a layout, keep the files of the last deployment for a while.

It is drawn with WebGL2 by [sigma](https://www.sigmajs.org/), for graphs of a few thousand nodes. On a fast Mac 2,000 are on the screen
with their labels in less than half a second, 5,000 in less than one. On Windows the first graph that a browser shows takes longer,
about 1.4 seconds without a graphics card, since the drawing's programs are made for it first. `force` then goes on settling, for
about 3 seconds at 2,000 and 7.5 at 5,000, and the names come at its end: until then only nodes that are hovered, selected, in the spotlight or current have theirs. The view moves smoothly at both. While the wheel zooms 5,000 nodes
in `hierarchy` or `force`, about 4 % of the frames come late on that Mac; on a machine slowed six times, tried in `hierarchy`, a quarter to somewhat more than a half.

A graph with a dashed or dotted line costs more to draw, which counts only without a graphics card, and one without any pays nothing. Tried in December 2026 on
Windows without a card: the first picture came 2 to 4 % later. While the view was dragged there were 16 to 19 % fewer pictures a second in
`hierarchy`, at 500 and at 2,000 nodes, up to 22 % in single runs, and at most 10 % fewer in `force`. Where the first such line comes into a graph that is
shown already, the page stands still for about 0.9 seconds there, once.

## Where it was tried

It supports Chrome and Edge 114, Firefox 128 and Safari 17 or later. That floor is held by a lint rule and the type check's library
level only; the tests run the current Chromium, Firefox and WebKit. By hand it was tried with one screen reader, VoiceOver on a Mac, on
a build of 22 December 2026, and not with NVDA or JAWS; and in Safari on a Mac and on an iPhone on 26 December 2026.

## Where a browser draws slowly or not at all

Without a graphics card some browsers draw WebGL2 in software. Where they tell of it, as Chrome and Edge do and Firefox does not,
the graph is drawn without animation, as with [reduced motion](#keyboard-and-text), and a sentence says so. Only the wheel's short glide remains.
A headless Chromium that a test tool starts may draw in software too and not tell.
Where there is no WebGL2 there is no drawing. The text is then open from the start, up to 10,000 nodes and edges together, and
the search and the legend work with it.

Which of the two a machine without a graphics card gets depends on its browser. As they come, tried in December 2026 on the
hosted machines of GitHub, with the pictures a second while the view was dragged:

| Browser     | Windows                                 | Linux                                   |
| ----------- | --------------------------------------- | --------------------------------------- |
| Chrome 159  | drawn: 46 with 500 nodes, 16 with 2,000 | text                                    |
| Edge 159    | drawn: as Chrome                        | not tried                               |
| Firefox 162 | text                                    | drawn: 59 with 500 nodes, 20 with 2,000 |

For those who look after such machines, as virtual desktops often are:

- On Windows, Chrome and Edge draw without any setting.
- Chrome's policies [`Disable3DAPIs`](https://chromeenterprise.google/policies/#Disable3DAPIs), and
  [`HardwareAccelerationModeEnabled`](https://chromeenterprise.google/policies/#HardwareAccelerationModeEnabled) when it is set
  to false, take WebGL away: the graph is then text.
- Chrome's policy [`EnableUnsafeSwiftShader`](https://chromeenterprise.google/policies/enable-unsafe-swift-shader/) brings the
  drawing back where Chrome gives none, as on Linux. Chrome calls it unsafe and is going to remove it, so weigh that first.
- Products that show a remote desktop have settings of their own and were not tried. Where the graph is text, a sentence
  over it says so.

A page can have 16 graphs drawn at once in Chromium and WebKit, and in Firefox at least 20, as tried in December 2026. With more
of them the browser stops the drawing of the oldest. A sentence in its place says so, and its text can be read.

Browsers write some warnings about the drawing to their console, which change nothing in it: Firefox "WebGL context was lost",
once for a trial whether there is WebGL2 and again when a page is left, and "Drawing without vertex attrib 0 array enabled";
Chromium "GPU stall due to ReadPixels". WebKit wrote "There are too many active WebGL contexts on this page" in a test with
sixteen graphs on a page, after others; all of them were drawn.

In the tests of your application Firefox on Linux gives no WebGL without a display, also when it is headless: the graph is then
text. Start them with `xvfb-run -a`, as in `xvfb-run -a npx playwright test`.

A drawing that could not be loaded, as when the network failed for a moment, is not tried again by itself. It is when the
component is mounted anew, by a `{#key}` around it for example. In Safari that may not be enough, and the page has to be
loaded anew: see [What it costs](#what-it-costs).

## Size, tokens and classes

Import the stylesheet once, in the layout of your application for example:

```js
import "@coding_doc/sveltekg/styles.css";
```

Import it there also where you load the graph itself later, by `import()`. In an application whose styles came with that part
WebKit wrote "ResizeObserver loop completed with undelivered notifications" into the console, and no longer once they were there first.

`--skg-height` is the height of the drawing; it is as wide as the element around it. As a percentage it is the height of the
graph with the line of its text, as a share of the element around it.
Set the tokens on `:root` for all graphs, or
on an element that holds the other parts of the graph too: the samples of `GraphLegend` stand on `--skg-drawing`, and on another
surface than the drawing's they may not be seen.

| Token                              | What it colours                                | Default                           |
| ---------------------------------- | ---------------------------------------------- | --------------------------------- |
| `--skg-height`                     | nothing: the height of the drawing, or a share | `24rem`                           |
| `--skg-max-height`                 | nothing: the limit of `height="content"`       | `80vh`                            |
| `--skg-drawing`                    | the drawing's surface                          | `#ffffff`, dark on a dark page    |
| `--skg-label`                      | the labels, and the frame of the overview map  | `#1f2937`, white on a dark page   |
| `--skg-pill`                       | the ground of all names with `labels="pills"`  | a tint of each node's colour      |
| `--skg-pill-text`                  | their letters                                  | from `--skg-pill`, or the labels' |
| `--skg-surface`                    | the surface of buttons, fields and menus       | the page's (`Canvas`)             |
| `--skg-text`                       | their text                                     | the page's (`CanvasText`)         |
| `--skg-border`                     | their borders                                  | from the text and the surface     |
| `--skg-hover`                      | a button or an item under the pointer          | from the text and the surface     |
| `--skg-link`                       | the buttons in the text                        | the page's (`LinkText`)           |
| `--skg-focus`, `--skg-focus-inner` | the two lines of the focus ring in the drawing | `#000000`, `#ffffff`              |

**As high as the graph.** A graph of boxes has a size of its own, which depends on its names. With `height="content"` on `GraphView`
the drawing has the height that all of it needs at 1:1, so you reckon nothing. A graph that is wider than the drawing is shown as large as
its width allows:

- **The limit** is `--skg-max-height`, a length as `600px` or `70vh`, and 80 % of the window by default, also where you set what is no length, as `none` or a percentage. For no limit set a large length. A graph that needs more begins
  at 1:1 or as large as its width allows, with its root at the middle of the height, or as near to that as the graph reaches: with `TB` that is its top. Where no node, or more than one, stands
  under no other, it begins at its top. The user moves the view. The button that shows the whole graph, and `fit()`, show all of it smaller.
- On a phone keep the limit well under the height of the screen, so that there is page beside the drawing to scroll by. With
  `gestures="shared"` one finger scrolls the page, also from the drawing, and two fingers move the view.
- The height follows the graph: names that get longer, nodes that come and go. The page below moves with it, once for each change.
- **What the reader looks at stays** where nodes come or go, whether they have moved the view or not. Where only names change, the middle of the graph stays. When the rest of a long list comes, the
  rows that were there stay where they are on the screen and the new ones follow below. When a group comes back above the others, the node it hangs by stays, if that is in view. A view that the user has moved keeps its zoom. One that nobody has moved has all of the width in it, so its letters get smaller when wide ranks come; it shows nothing beyond the graph, and the
  whole again where there is room for it. After `fit()` it shows the whole at each change. To show new nodes call `fitNodes` or `flyTo`, and for the beginning `relayout()`.
- A printed page shows the part of the graph that is in view: for all of it print a picture of `toPng({ whole: true })`.
- Nodes that are hidden count for the height, since they keep their places.
- Until the graph is laid out, and on a server's page, the height is `--skg-height`. Set that near to what you expect, and the page moves less
  when the graph comes.
- **Only a graph with a box has such a height.** Without one the prop does nothing, nor where `--skg-height` is a percentage: there the graph fills the place around it.
- The layouts do not hear of this height. A layout of your own is told a `room.view.height` of 660 pixels each time.

**In a pane whose size the user sets**, as beside or above a table with a divider between them, give the graph all of the
pane's height:

```css
/* The divider sets the height, as one of its own, by flex or by a grid */
.pane {
  --skg-height: 100%;
  height: max(40vh, 15rem);
}
```

```svelte
<div class="pane">
  <GraphView
    bind:this={graph}
    {nodes}
    {edges}
    label="Anatomy"
    layout="hierarchy"
  />
</div>
```

- The line "Graph as text" is within the pane, and the open text takes up to half of it and scrolls there. In a flex or grid
  pane, a line of your own above the graph has its room first.
- Write the percentage alone. A share of an element that has no height of its own, or one in a `calc()` with a length, counts as
  not set: the drawing then has 24rem.
- Give the pane a least height, as the 15rem above, and the divider too: a share of the window is little on a page zoomed to 400 %.
  In a drawing lower than about 120 pixels nodes become too small to be seen, and one lower than 60 is upside down.
- With `controls="below"` the buttons have a line of their own there, and no name is covered by them.
- While the divider moves, the graph is drawn for each size and laid out for none. The whole stays in view until the user
  moves the view; then theirs is kept.
- `direction` is `auto` if you leave it out of `layoutOptions`: a hierarchy is laid out for the shape the pane has at that
  moment, and is not turned later by itself.
- When your application switches the arrangement, as from beside the table to above it, call `graph.relayout()` in the same
  step. The graph is then laid out for the new shape and shown whole. That gives up where nodes were dragged to and the
  view that the user had, so do not call it for each step of a divider.

**At another scale, and in a shadow root.** The page may be zoomed, moved to another screen, or show the graph larger or smaller by
CSS `zoom` or `transform: scale()`; a rotated one is not reckoned with. Enlarged by CSS the drawing is
a little soft; enlarged by the browser's own zoom it is sharp. Under `zoom` hand `GraphMenu` a
point that is divided by it, as it stands at its point times the zoom of what it is in. In an open shadow root, import the stylesheet there;
in a closed one clicks on the drawing do nothing.

**A graph that is hidden, or gets another shape.** Hide it by CSS, as with `display: none`, and not by `{#if}`, which forgets where
nodes were dragged to, the view, the node the keyboard was on and whether the text is open. When the drawing gets another shape, a graph
that is shown whole is so again, but its nodes keep their arrangement, and the names are chosen anew for each size that stays: some change their side, and none stays away because the last size had less room. `relayout()` makes one for the new shape, and takes
dragged nodes back.

The graph and its parts follow the page's `color-scheme`, also when it changes while they are shown; a page that sets none is
light, whatever the reader's system says. On a dark page the drawing, the overview map and the samples of the legend have a
dark surface, `#181818`, and the labels are white. The default colours of nodes and edges are the same on both: they stand
out from either by more than 3 to 1. What you set stays as you set it:

- A plain colour of `graphStyle`, `nodeStyle` or `edgeStyle` is the same on both surfaces. Choose some that show on both, or
  give [a pair](#a-colour-for-light-and-one-for-dark).
- `--skg-drawing: #ffffff` alone keeps the whole drawing light on a dark page: labels that you do not set are then black.
  They are black or white on a dark page, whichever is read better on your surface.
- `--skg-label` alone has a dark page's drawing white under dark labels and dark under light ones.
- On a light page neither token changes the other: for a dark drawing there set both.
- `--skg-drawing: Canvas` is the page's own surface. With `transparent` the drawing cannot tell what is under it, and
  goes by its labels, which are white on a dark page: nodes that are hovered or muted, the edges and the pairs then look as on a dark
  one. Where the page is otherwise than its scheme, set `--skg-label` too. A picture of `toPng` without its surface has the colours of the drawing.

In Chrome and Edge before 123 and Safari before 17.5, which lack CSS `light-dark()`, the drawing stays light. There neither token goes by the other: on a dark page
set `--skg-drawing` and `--skg-label` both, or names can have the colour of their ground, and give no token a `light-dark()` of your own.

The class `skg-minimap` is for you, to put the overview map elsewhere or give it another size. Set its width and its height: with one
of them the other goes with it, in the proportion of 20 to 13. The other `skg-*` classes are the
package's own and may change in any version.

## Words

`messages` replaces any of the component's words, each on its own, as to translate them. The defaults are English;
all of them stand in one file, to translate from: `node_modules/@coding_doc/sveltekg/dist/messages.js` of your installed version, or
[messages.ts](../src/lib/messages.ts) here. The [API reference](api/README.md#graphviewmessages) says where each is used. `GraphSearch`, `GraphLegend` and `GraphLayoutChooser` take `messages` of their
own; the name of the overview map is `overview` in those of `GraphView`, and a menu's words are its `label` and `items`.

## Content-security policy and server render

The package adds no style attribute, inline style or script, worker or `blob:` source, and its tests run under
`default-src 'self'; script-src 'self'; style-src 'self'`. SvelteKit itself has an element with a style attribute, which tells
assistive technology of a new route. This lets it have that style and no other:

```js
// vite.config.js of an application with SvelteKit 3
import adapter from "@sveltejs/adapter-node";
import { sveltekit } from "@sveltejs/kit/vite";

export default {
  plugins: [
    sveltekit({
      adapter: adapter(),
      csp: {
        directives: {
          "default-src": ["self"],
          "script-src": ["self"],
          "style-src": ["self"],
          "style-src-attr": [
            "unsafe-hashes",
            "sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=",
          ],
        },
      },
    }),
  ],
};
```

It takes both: without `unsafe-hashes` a hash holds for `<style>` elements only, and browsers go on refusing the attribute.
Tried with SvelteKit 3.7 in Chromium, Firefox and WebKit. Where another version has another style, the browser's console
names its hash. If you leave the style refused, there is a message in the console, and in Firefox the page's title stands in the
page after a change of route.

The drawing library is loaded in the browser only. **A server's page has the names and types of all nodes in its source**, but for those that `showNode` hides, and what SvelteKit's `load` answers stands there whole, the hidden ones too. So hand
over there only what the visitor may read, or render the graph in the browser only: in SvelteKit within `{#if browser}`, with
`browser` from `$app/env` (`$app/environment` in SvelteKit 2) and a height for the element around it, as the room for the drawing then comes with the script. It has the graph as text, under its summary and in words alone,
up to 5,000 nodes and edges together and up to 500,000 letters, counted as they are written there: a name in its own entry with its first
1,000 letters, and a type, the label of an edge and a name at the other end of one with their first 200. With 2,000 nodes and 3,000 edges that is about 40 kB, compressed. A larger graph has its
summary there, so put what matters of it in a `<noscript>` of your own if it is to be read without a script. The buttons over the
drawing come with the script, the room for it is kept from the start, and the drawing is `aria-busy` until it is there. Where
scripts are off the drawing, the search and the choice of layouts are hidden, and the text can be opened. Chrome and Edge before 120 leave them there, and
they do nothing. A legend
stays to be read, and where it filters its buttons do nothing.
