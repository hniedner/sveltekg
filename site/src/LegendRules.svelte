<script lang="ts">
  import {
    GraphLegend,
    GraphView,
    type GraphStyle,
  } from "@coding_doc/sveltekg";

  // A legend with rules by column beside the graph they are for, synthetic data
  const graphStyle: GraphStyle = {
    nodeTypes: { organ: { shape: "square" }, bone: { shape: "diamond" } },
    edgeTypes: { excludes: { line: "dashed" } },
    nodeRules: [
      { by: "count", domain: [0, 500], range: { size: [6, 20] } },
      {
        by: "status",
        label: "Status",
        values: {
          draft: { color: { light: "#a16207", dark: "#facc15" } },
          final: { color: { light: "#15803d", dark: "#4ade80" } },
        },
      },
    ],
    edgeRules: [
      {
        by: "evidence",
        label: "Evidence",
        values: { weak: { line: "dotted" } },
      },
    ],
  };
  const nodes = [
    { id: "a", label: "Heart", type: "organ", count: 0, status: "draft" },
    { id: "b", label: "Lung", type: "organ", count: 500, status: "final" },
    { id: "c", label: "Rib", type: "bone", count: 250, status: "final" },
  ];
  const edges = [
    { source: "a", target: "b", type: "excludes" },
    { source: "c", target: "b", type: "near", evidence: "weak" },
  ];
</script>

<main>
  <h1>SvelteKG test site: a legend with rules</h1>
  <GraphView {nodes} {edges} {graphStyle} label="Rules" />
  <GraphLegend {graphStyle} ontoggle={() => undefined} />
</main>
