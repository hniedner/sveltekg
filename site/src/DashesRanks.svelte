<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphStyle,
  } from "@coding_doc/sveltekg";

  // Lines with gaps that a layout by ranks bends, each in a colour of its own, synthetic data. They pass by two ranks, so
  // that they run straight for long before they bend
  const EDGE_TYPES: GraphStyle["edgeTypes"] = {
    dashed: { color: "#d00000", line: "dashed" },
    dotted: { color: "#0000d0", line: "dotted" },
  };
  const ids = ["all", "one", "two", "dashed", "dotted"];
  const nodes = ids.map((id) => ({ id, label: "" }));
  const edges: GraphEdge[] = [
    { source: "one", target: "all" },
    { source: "two", target: "one" },
    ...["dashed", "dotted"].flatMap((type) => [
      { source: type, target: "two" },
      { source: type, target: "all", type },
    ]),
  ];
  const graphStyle: GraphStyle = {
    node: { color: "#808080", size: 6 },
    edge: { color: "#808080", width: 3 },
    edgeTypes: EDGE_TYPES,
  };
</script>

<main>
  <h1>SvelteKG test site: dashes along ranks</h1>
  <GraphView
    {nodes}
    {edges}
    label="Dashes"
    controls={false}
    layout="hierarchy"
    {graphStyle}
  />
</main>
