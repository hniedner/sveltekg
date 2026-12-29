<script lang="ts">
  import { GraphView, type GraphNode } from "@coding_doc/sveltekg";
  import { untrack } from "svelte";
  import { RESIZE } from "../../test/resize-graph.ts";

  // A crowded graph in a box whose sides the spec changes. ?case=resize-<layout>-<labels>, and -grown for one that begins
  // with half of its nodes and gets the others by the button. One node has a colour of its own, to be found by
  const props: { page: string } = $props();
  const [, layout, labels, grown] = untrack(() => props.page).split("-") as [
    string,
    "radial" | "hierarchy" | "force",
    "plain" | "pills",
    "grown"?,
  ];
  const all: GraphNode[] = RESIZE.nodes.map((node) =>
    node.id === "n5" ? { ...node, type: "found" } : node,
  );
  let graph = $state<{ fitNodes(ids: readonly string[]): void }>();
  let way = $state(labels);
  let count = $state(grown ? all.length / 2 : all.length);
  const nodes = $derived(all.slice(0, count));
  const edges = $derived(RESIZE.edges.slice(0, count - 1));
</script>

<main class="resize">
  <h1>SvelteKG test site: another size and back</h1>
  <button type="button" onclick={() => (count = all.length)}>
    Add the rest
  </button>
  <button
    type="button"
    onclick={() => (way = way === "plain" ? "pills" : "plain")}
  >
    Names in the other way
  </button>
  <button
    type="button"
    onclick={() => graph?.fitNodes(all.slice(8, 20).map(({ id }) => id))}
  >
    Some of them
  </button>
  <GraphView
    bind:this={graph}
    {nodes}
    {edges}
    {layout}
    labels={way}
    label="Resize"
    layoutOptions={{ center: ["n0"] }}
    graphStyle={{ nodeTypes: { found: { color: "#d000d0", size: 11 } } }}
    controls={false}
  />
</main>
