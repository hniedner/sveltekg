<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // The pages about layouts, synthetic data. ?case=layout-… chooses one. Each node has a colour of its own, by which
  // the browser specs find it, and no label.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);

  const COLOURS: Record<string, string> = {
    child: "#d00000",
    parent: "#0000d0",
    top: "#00a000",
    fourth: "#d000d0",
    added: "#00a0a0",
    lone: "#806040",
  };
  const node = (id: string): GraphNode => ({ id, label: "" });
  const link = (source: string, target: string): GraphEdge => ({
    source,
    target,
    type: "is_a",
  });
  const chain = [link("child", "parent"), link("parent", "top")];

  const start = {
    "layout-hierarchy": {
      nodes: ["child", "parent"].map(node),
      edges: [link("child", "parent")],
    },
    "layout-switch": {
      nodes: ["child", "parent", "top"].map(node),
      edges: chain,
    },
    "layout-grow": {
      nodes: ["child", "parent", "top", "fourth"].map(node),
      edges: [],
    },
  }[page]!;

  let { nodes, edges } = $state.raw(start);
  let layout = $state<"grid" | "hierarchy">(
    page === "layout-hierarchy" ? "hierarchy" : "grid",
  );
  let graph = $state<{ relayout(): void; fit(): void }>();

  function add(): void {
    // One on a neighbour and one without, which goes beside the graph and so widens it
    nodes = [...nodes, node("added"), node("lone")];
    edges = [...edges, link("fourth", "added")];
  }
</script>

<main>
  <h1>SvelteKG test site: layouts</h1>
  <button type="button" onclick={() => (layout = "hierarchy")}>
    Switch to the hierarchy
  </button>
  <button type="button" onclick={add}>Add a node</button>
  <button
    type="button"
    onclick={() => {
      add();
      graph?.fit();
    }}
  >
    Add and fit
  </button>
  <button type="button" onclick={() => graph?.relayout()}>Lay out again</button>
  <button type="button" onclick={() => graph?.fit()}>Show it whole</button>
  <GraphView
    bind:this={graph}
    {nodes}
    {edges}
    label="Layouts"
    {layout}
    layoutOptions={{ hierarchyTypes: ["is_a"] }}
    graphStyle={{ node: { size: 15 }, edge: { color: "#999999", width: 2 } }}
    nodeStyle={({ id }: GraphNode) => ({ color: COLOURS[id] })}
  />
</main>
