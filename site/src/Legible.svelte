<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
    type NodeStyle,
  } from "@coding_doc/sveltekg";

  // The pages about how large things are drawn, synthetic data: a grid whose middle node has a border and an edge
  // upwards. ?case=legible-small has three rows of three, legible-large 41 of 41 in a narrow drawing, about 6 px apart
  // when shown whole, and legible-middle 25 of 25, about 10 px apart. The nodes in between are transparent, so that the browser specs can measure the others. No colour
  // here has any blue, by which the specs tell what is drawn from the white.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);
  const small = page === "legible-small";

  const side = small ? 3 : page === "legible-middle" ? 25 : 41;
  const middle = (side - 1) / 2;
  // How many rows above the middle: far enough that the edge between them shows, and one of every fourth
  const above = small ? 1 : side === 25 ? 8 : 12;
  const NAMES: Record<string, string> = {
    [`${middle} ${middle}`]: "middle",
    [`${middle + 1} ${middle}`]: "below",
    [`${middle - above} ${middle}`]: "far",
    ...(!small && { [`0 ${middle}`]: "top" }),
  };
  const LOOKS: Record<string, Partial<NodeStyle>> = {
    middle: {
      color: "#d00000",
      size: 20,
      borderColor: "#00a000",
      borderWidth: 6,
    },
    below: { color: "#808000" },
    far: { color: "#c86400" },
  };
  const rows = Array.from({ length: side ** 2 }, (_, i) => {
    const [row, column] = [Math.floor(i / side), i % side];
    const id = NAMES[`${row} ${column}`] ?? `${row} ${column}`;
    return { row, column, node: { id, label: "" } };
  });
  const all: GraphNode[] = rows.map(({ node }) => node);
  // The node below the middle, and every so many-th of every so many-th row, of which the middle is one: in the middle
  // graph every second, which leaves more nodes than are drawn smaller so that names have room
  const every = page === "legible-middle" ? 2 : 4;
  const thin = rows
    .filter(
      ({ row, column, node }) =>
        node.id === "below" || (row % every === 0 && column % every === 0),
    )
    .map(({ node }) => node);
  const edges: GraphEdge[] = [
    { source: "middle", target: "far", type: "wide" },
    ...(small ? [] : [{ source: "far", target: "top", type: "usual" }]),
  ];

  let nodes = $state.raw(all);
  let selected = $state.raw<string[]>([]);
  let spotlight = $state<string>();
  let graph = $state<{ zoomIn(): void }>();
  const events = $state<string[]>([]);
  const words = {
    zoomIn: "Closer",
    zoomOut: "Further",
    fit: "All of it",
  };

  const buttons: [string, () => void][] = [
    ["Select below", () => (selected = ["below"])],
    ["Select nothing", () => (selected = [])],
    ["Spotlight below", () => (spotlight = "below")],
    ["No spotlight", () => (spotlight = undefined)],
    ["Thin out", () => (nodes = thin)],
    ["Fill", () => (nodes = all)],
    [
      "Another graph",
      () =>
        (nodes = all
          .slice(0, 9)
          .map(({ id }) => ({ id: `other ${id}`, label: "" }))),
    ],
    ["Call zoomIn()", () => graph?.zoomIn()],
  ];
</script>

<main>
  <h1>SvelteKG test site: sizes</h1>
  {#each buttons as [name, act] (name)}
    <button type="button" onclick={act}>{name}</button>
  {/each}
  <div class={{ narrow: !small }}>
    <GraphView
      bind:this={graph}
      {nodes}
      edges={edges.filter(({ target }) =>
        nodes.some(({ id }) => id === target),
      )}
      label="Sizes"
      layout="grid"
      graphStyle={{
        node: { color: "#00000000" },
        edge: { color: "#000000" },
        edgeTypes: { wide: { width: 6 } },
        states: { node: { muted: { color: "#00000000" } } },
      }}
      nodeStyle={({ id }: GraphNode) => LOOKS[id]}
      {selected}
      {spotlight}
      messages={words}
      onnodeclick={({ id }: GraphNode) => events.push(`click ${id}`)}
    />
  </div>
  <ul aria-label="Events">
    {#each events as event, index (index)}
      <li>{event}</li>
    {/each}
  </ul>
</main>
