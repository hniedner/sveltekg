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

  // A hierarchy with room below and beside, so that what an expansion adds and moves stays in view
  const tree = {
    nodes: ["top", "parent", "child", "fourth", "beside", "deep"].map(node),
    edges: [
      link("parent", "top"),
      link("child", "top"),
      link("fourth", "parent"),
      link("beside", "parent"),
      link("deep", "fourth"),
    ],
  };

  // A star with a long tail for the force layout: without the tail it takes a small part of the room
  const star = {
    nodes: ["top", "parent", "child", "fourth"].map(node),
    edges: ["parent", "child", "fourth"].map((id) => link(id, "top")),
  };
  const tail = Array.from({ length: 40 }, (_, i) => `tail${i}`);
  const tailed = {
    nodes: [...star.nodes, ...tail.map(node)],
    edges: [
      ...star.edges,
      ...tail.map((id, i) => link(id, tail[i - 1] ?? "fourth")),
    ],
  };

  const start = {
    "layout-expand": tree,
    "layout-force": tailed,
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
  const layouts: Record<string, "force" | "hierarchy"> = {
    "layout-hierarchy": "hierarchy",
    "layout-expand": "hierarchy",
    "layout-force": "force",
  };
  let layout = $state<"force" | "grid" | "hierarchy">(layouts[page] ?? "grid");
  let graph = $state<{ relayout(): void; fit(): void }>();

  // New children of one node, and nodes without an edge, which go below the hierarchy and so make it lopsided
  function expand(ids: string[], loose: string[] = []): void {
    // Each new child has one of its own, so that they stand side by side and what is around them makes way
    const below = ids.map((id) => `${id} below`);
    nodes = [...nodes, ...[...ids, ...below, ...loose].map(node)];
    edges = [
      ...edges,
      ...ids.map((id) => link(id, "child")),
      ...ids.map((id) => link(`${id} below`, id)),
    ];
  }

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
  {#if page === "layout-force"}
    <button type="button" onclick={() => ({ nodes, edges } = star)}>
      Cut the tail
    </button>
  {/if}
  {#if page === "layout-expand"}
    <button
      type="button"
      onclick={() =>
        expand(["added", "lone", "e1", "e2", "e3", "e4"], ["stray"])}
    >
      Expand
    </button>
    <button type="button" onclick={() => expand(["more", "most"])}>
      Expand further
    </button>
  {/if}
  <GraphView
    bind:this={graph}
    {nodes}
    {edges}
    label="Layouts"
    {layout}
    layoutOptions={{ hierarchyTypes: ["is_a"], direction: "BT" }}
    graphStyle={{ node: { size: 15 }, edge: { color: "#999999", width: 2 } }}
    nodeStyle={({ id }: GraphNode) => ({ color: COLOURS[id] })}
  />
</main>
