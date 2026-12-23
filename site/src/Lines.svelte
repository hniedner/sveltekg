<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
    type LayoutFunction,
  } from "@coding_doc/sveltekg";

  // The pages about the lines of a graph that changes, synthetic data. ?case=lines-… chooses one. Each node has a
  // colour of its own, by which the browser specs find it, and no label but in one column.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);

  const COLOURS: Record<string, string> = {
    top: "#00a000",
    left: "#d00000",
    right: "#0000d0",
    added: "#00a0a0",
    alone: "#806000",
    n29: "#d00000",
  };
  const node = (id: string): GraphNode => ({ id, label: "" });
  const link = (source: string, target: string, type = "is_a"): GraphEdge => ({
    source,
    target,
    type,
  });

  // With names too long for ranks side by side, so in one column, where the third node's line to the top goes round
  const column = {
    nodes: ["top", "left", "right", "fourth", "fifth"].map((id) => ({
      id,
      label: `A name of quite some length, as the node ${id} has it`,
    })),
    edges: [
      link("left", "top"),
      link("right", "left"),
      link("fourth", "right"),
      link("fifth", "fourth"),
      link("right", "top"),
    ],
  };
  const small = {
    nodes: ["top", "left", "right"].map(node),
    edges: [link("left", "top"), link("right", "top")],
  };
  // Thirty, each under one of the first few
  const thirty = {
    nodes: Array.from({ length: 30 }, (_, i) => node(`n${i}`)),
    edges: Array.from({ length: 29 }, (_, i) =>
      link(`n${i + 1}`, `n${Math.floor(i / 4)}`),
    ),
  };
  const many = Array.from({ length: 12 }, (_, i) => `leaf${i}`);
  const large = {
    nodes: [...small.nodes, ...many.map(node)],
    edges: [...small.edges, ...many.map((id) => link(id, "left"))],
  };

  const start: Record<string, typeof small> = {
    "lines-column": column,
    "lines-hidden": column,
    "lines-opening": column,
    "lines-ground": large,
    "lines-far": thirty,
    "lines-own": thirty,
    "lines-own-hidden": thirty,
    "lines-own-opening": thirty,
  };
  let { nodes, edges } = $state.raw(start[page] ?? small);
  let isDark = $state(false);
  let isHidden = $state(
    [
      "lines-hidden",
      "lines-opening",
      "lines-far",
      "lines-own-hidden",
      "lines-own-opening",
    ].includes(page),
  );
  let graph = $state<{ flyTo(id: string): void }>();

  // The application's own layout: six in a row
  const inRows: LayoutFunction = (data) =>
    new Map(
      data.nodes.map(({ id }, i) => [
        id,
        { x: 100 * (i % 6), y: -100 * Math.floor(i / 6) },
      ]),
    );
  const layout = page.startsWith("lines-own")
    ? inRows
    : page === "lines-radial"
      ? "radial"
      : "hierarchy";

  // Two relations between each new node and the one it comes to
  function grow(): void {
    const added = {
      added: "left",
      second: "left",
      third: "left",
      alone: "right",
    };
    nodes = [...nodes, ...Object.keys(added).map(node)];
    edges = [
      ...edges,
      ...Object.entries(added).flatMap(([id, to]) => [
        link(id, to),
        link(id, to, "part_of"),
      ]),
    ];
  }
</script>

<main class={[start[page] === column && "narrow", isDark && "dark-drawing"]}>
  <h1>SvelteKG test site: lines</h1>
  <button type="button" onclick={grow}>Grow</button>
  <button
    type="button"
    onclick={() => {
      isDark = true;
      ({ nodes, edges } = small);
    }}
  >
    Dark and smaller
  </button>
  <button type="button" onclick={() => (isHidden = false)}>
    Show the graph
  </button>
  <button type="button" onclick={() => graph?.flyTo("n29")}>
    Fly to the last
  </button>
  <div
    hidden={isHidden}
    class={[
      page === "lines-opening" && !isHidden && "opening",
      page === "lines-own-opening" && "sliding",
    ]}
  >
    <GraphView
      bind:this={graph}
      {nodes}
      {edges}
      label="Lines"
      controls={false}
      {layout}
      graphStyle={{ node: { size: 12 } }}
      nodeStyle={({ id }: GraphNode) => ({ color: COLOURS[id] ?? "#d000d0" })}
    />
  </div>
</main>
