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
    back: { color: "#00a000", line: "dashed" },
  };
  const ids = ["all", "one", "two", "dashed", "dotted", "back"];
  const nodes = ids.map((id) => ({ id, label: "" }));
  const under = (source: string, target: string) => ({
    source,
    target,
    type: "is_a",
  });
  // The one that goes back is no part of the hierarchy: it is straight for long at its target
  const edges: GraphEdge[] = [
    under("one", "all"),
    under("two", "one"),
    ...["dashed", "dotted", "back"].map((id) => under(id, "two")),
    { source: "dashed", target: "all", type: "dashed" },
    { source: "dotted", target: "all", type: "dotted" },
    { source: "all", target: "back", type: "back" },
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
    layoutOptions={{ hierarchyTypes: ["is_a"] }}
    {graphStyle}
  />
</main>
