<script lang="ts">
  import {
    GraphLayoutChooser,
    GraphLegend,
    GraphMinimap,
    GraphSearch,
    GraphView,
    type GraphEdge,
    type GraphLayout,
    type GraphNode,
    type GraphStyle,
  } from "@coding_doc/sveltekg";

  // ?case=readme is the page in the picture docs/images/graph.png, which the README had up to 0.2.1 and npm still shows: the parts together, on a small terminology
  const terms: [string, string, string?][] = [
    ["Organ system", "system"],
    ["Circulatory system", "system", "Organ system"],
    ["Respiratory system", "system", "Organ system"],
    ["Heart", "organ", "Circulatory system"],
    ["Blood vessel", "organ", "Circulatory system"],
    ["Lung", "organ", "Respiratory system"],
    ["Trachea", "organ", "Respiratory system"],
    ["Heart valve", "part", "Heart"],
    ["Left ventricle", "part", "Heart"],
    ["Aorta", "part", "Blood vessel"],
    ["Pulmonary vein", "part", "Blood vessel"],
    ["Bronchus", "part", "Lung"],
    ["Alveolus", "part", "Lung"],
  ];
  const nodes: GraphNode[] = terms.map(([label, type]) => ({
    id: label,
    label,
    type,
  }));
  const edges: GraphEdge[] = [
    ...terms.flatMap(([source, , target]) =>
      target ? [{ source, target, type: "part of" }] : [],
    ),
    {
      source: "Pulmonary vein",
      target: "Lung",
      type: "drains",
    },
  ];
  const graphStyle: GraphStyle = {
    nodeTypes: {
      system: { color: "#1d4ed8", shape: "square" },
      organ: { color: "#b91c1c" },
      part: { color: "#b45309", shape: "diamond", size: 11 },
    },
    edgeTypes: {
      "part of": { color: "#6b7280" },
      drains: { color: "#15803d" },
    },
  };

  let graph = $state<{ flyTo(id: string): void }>();
  let layout = $state<GraphLayout>("hierarchy");
  let selected = $state<string[]>(["Heart"]);

  function choose({ id }: GraphNode): void {
    selected = [id];
    graph?.flyTo(id);
  }
</script>

<main class="readme">
  <h1>Anatomy</h1>
  <div class="readme-bar">
    <GraphSearch {nodes} onchoose={choose} />
    <GraphLayoutChooser
      layouts={["hierarchy", "radial", "force"]}
      {layout}
      onchoose={(chosen: GraphLayout) => (layout = chosen)}
    />
  </div>
  <GraphView
    bind:this={graph}
    {nodes}
    {edges}
    {graphStyle}
    {layout}
    layoutOptions={{ hierarchyTypes: ["part of"] }}
    {selected}
    label="Anatomy"
    onnodeclick={choose}
  >
    <GraphMinimap />
  </GraphView>
  <GraphLegend {graphStyle} />
</main>
