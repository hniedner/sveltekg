<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // The page that a server renders and the browser takes over, synthetic data: ?case=served, and served-<n> with so many
  // nodes. Its markup comes from browser/served.ts
  interface Props {
    page: string;
  }
  const props: Props = $props();
  const [, size] = untrack(() => props.page).split("-");

  const few: GraphNode[] = [
    { id: "heart", label: "Heart", type: "organ" },
    { id: "chest", label: "Chest", type: "region" },
    { id: "lung", label: "Lung", type: "organ" },
  ];
  const nodes: GraphNode[] = size
    ? Array.from({ length: Number(size) }, (_, i) => ({
        id: `n${i}`,
        label: `Synthetic concept ${i}`,
        type: i % 2 ? "organ" : "region",
      }))
    : few;
  const edges: GraphEdge[] = nodes.slice(1).map(({ id }, i) => ({
    source: id,
    target: nodes[i >> 2].id,
    type: "part_of",
  }));
</script>

<h1>SvelteKG test site: rendered by a server</h1>
<GraphView
  {nodes}
  {edges}
  label="Served"
  typeLabels={{ edge: { part_of: "part of" } }}
  onnodeclick={() => undefined}
/>
<p>After the graph</p>
