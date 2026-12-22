<script lang="ts">
  import {
    GraphLegend,
    GraphView,
    type GraphEdge,
    type GraphNode,
    type GraphStyle,
  } from "@coding_doc/sveltekg";

  // The page with a legend and the graph it is for, synthetic data: a type of node for each shape, each in a colour of
  // its own, by which the browser specs find it. The vessels' colour is one that cannot be read, so theirs is the one
  // for all. The application holds what is hidden.
  const graphStyle: GraphStyle = {
    node: { size: 20, color: "#00a000" },
    nodeTypes: {
      organ: {
        shape: "square",
        color: "#d00000",
        borderColor: "#ffd000",
        borderWidth: 4,
      },
      region: { shape: "diamond", color: "#0000d0" },
      vessel: { shape: "triangle", color: "no colour" },
      cell: { shape: "circle", color: "#d000d0" },
      tissue: { shape: "octagon", color: "#0096c8" },
      space: { shape: "rectangle", color: "#805000" },
    },
    edgeTypes: {
      is_a: { color: "#e67800", width: 8 },
      part_of: { color: "#7800d0", width: 3 },
    },
  };
  const labels = {
    nodes: {
      organ: "Organ",
      region: "Region",
      vessel: "Vessel",
      cell: "Cell",
      tissue: "Tissue",
      space: "Space",
    },
    edges: { is_a: "is a", part_of: "part of" },
  };
  const node = (id: string, type: string): GraphNode => ({
    id,
    label: "",
    type,
  });
  const nodes = [
    node("heart", "organ"),
    node("chest", "region"),
    node("aorta", "vessel"),
    node("myocyte", "cell"),
    node("muscle", "tissue"),
    node("cavity", "space"),
  ];
  const edges: GraphEdge[] = [
    { source: "aorta", target: "chest", type: "is_a" },
    { source: "heart", target: "chest", type: "part_of" },
    { source: "myocyte", target: "muscle", type: "part_of" },
  ];

  const hidden = $state({ node: [] as string[], edge: [] as string[] });
  const showNode = ({ type = "" }: GraphNode) => !hidden.node.includes(type);
  const showEdge = ({ type = "" }: GraphEdge) => !hidden.edge.includes(type);

  function ontoggle({ kind, type }: { kind: "node" | "edge"; type: string }) {
    hidden[kind] = hidden[kind].includes(type)
      ? hidden[kind].filter((one) => one !== type)
      : [...hidden[kind], type];
  }
</script>

<main>
  <h1>SvelteKG test site: legend</h1>
  <GraphLegend
    {graphStyle}
    {labels}
    hidden={{ nodes: hidden.node, edges: hidden.edge }}
    {ontoggle}
  />
  <GraphView
    {nodes}
    {edges}
    label="Types"
    layout="grid"
    controls={false}
    {graphStyle}
    {showNode}
    {showEdge}
  />
</main>
