<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // Synthetic data
  const nodes: GraphNode[] = [
    { id: "heart", label: "Heart", type: "concept" },
    { id: "organ", label: "Organ", type: "concept" },
    { id: "chest", label: "Chest", type: "concept" },
  ];
  const edges: GraphEdge[] = [
    { source: "heart", target: "organ", type: "is_a" },
    { source: "heart", target: "chest", type: "part_of" },
  ];
</script>

<main>
  <h1>SvelteKG test site</h1>
  <GraphView {nodes} {edges} label="Anatomy sample" />
</main>
