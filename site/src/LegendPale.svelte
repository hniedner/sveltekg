<script lang="ts">
  import {
    GraphLegend,
    GraphView,
    type GraphStyle,
  } from "@coding_doc/sveltekg";

  // One node at a time, whose fill or rim lets the drawing's ground through, and an edge type without a width.
  // Another type has a long name. Synthetic data.
  const graphStyle: GraphStyle = {
    node: { shape: "square", size: 40, borderWidth: 12 },
    nodeTypes: {
      "Pale fill": { color: "rgba(255, 0, 0, 0.3)", borderColor: "#0000ff" },
      "Pale rim": { color: "#ff0000", borderColor: "rgba(0, 0, 255, 0.4)" },
      // As an ontology's types without a label are
      "https://example.org/anatomy/terms#PartOfAStructureWithoutANameOfItsOwn":
        {},
    },
    edgeTypes: { thin: { width: 0, color: "#000000" } },
  };
  let type = $state("Pale fill");
</script>

<main>
  <h1>SvelteKG test site: a legend of pale colours</h1>
  {#each Object.keys(graphStyle.nodeTypes!) as one (one)}
    <button type="button" onclick={() => (type = one)}>Show</button>
  {/each}
  <GraphLegend {graphStyle} />
  <GraphView
    nodes={[{ id: type, label: "", type }]}
    edges={[]}
    label="Types"
    layout="grid"
    controls={false}
    {graphStyle}
  />
</main>
