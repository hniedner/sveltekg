<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // Synthetic data, for what the view does when the data change. ?case=keep-open opens a node by a press on it,
  // ?case=keep-few shows a part of a large graph. Each node that a spec looks for has a colour of its own.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  const page = untrack(() => props.page);

  const CHILDREN = [
    ...["#d00000", "#00a000", "#d000d0", "#00a0a0", "#806040", "#ff8000"],
    ...["#8000ff", "#006000", "#ff0080", "#a0a000", "#800000"],
  ];
  const node = (id: string, label = id): GraphNode => ({ id, label });
  const link = (source: string, target: string): GraphEdge => ({
    source,
    target,
    type: "is_a",
  });

  interface Data {
    nodes: GraphNode[];
    edges: GraphEdge[];
  }
  // Each node but the first below the one that `above` names
  const tree = (ids: string[], above: (index: number) => string): Data => ({
    nodes: ids.map((id) => node(id)),
    edges: ids.slice(1).map((id, i) => link(id, above(i + 1))),
  });

  const top = tree(
    ["Anatomy", "Organ", "Tissue", "Cell", "Fluid"],
    () => "Anatomy",
  );
  const parts = CHILDREN.map((_, i) => `Part of the organ ${i + 1}`);
  const opened: Data = {
    nodes: [...top.nodes, ...parts.map((id) => node(id))],
    edges: [...top.edges, ...parts.map((id) => link(id, "Organ"))],
  };

  // A root, and below it so many branches of so many
  const ids = Array.from({ length: 400 }, (_, i) => `Concept ${i}`);
  const large = tree(ids, (i) => ids[Math.floor((i - 1) / 4)]);
  // The first of them, which hang together
  const few = tree(ids.slice(0, 21), (i) => ids[Math.floor((i - 1) / 4)]);

  let data = $state.raw(page === "keep-few" ? large : top);
  const colour = (id: string) =>
    id === "Organ" ? "#0000d0" : CHILDREN[parts.indexOf(id)];
</script>

<main>
  <h1>SvelteKG test site: keeping the graph whole</h1>
  {#if page === "keep-few"}
    <button type="button" onclick={() => (data = few)}>Show a part</button>
  {/if}
  <GraphView
    nodes={data.nodes}
    edges={data.edges}
    label="Keeping"
    layout={page === "keep-few" ? "hierarchy" : "radial"}
    layoutOptions={{ hierarchyTypes: ["is_a"] }}
    graphStyle={{ node: { size: 12 }, edge: { color: "#999999" } }}
    nodeStyle={({ id }: GraphNode) => ({ color: colour(id) })}
    onnodeclick={(clicked: GraphNode) => {
      if (clicked.id === "Organ") data = opened;
    }}
  />
</main>
