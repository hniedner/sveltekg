<script lang="ts">
  import { GraphView, type GraphStyle } from "../src/lib/index.ts";

  // An application that holds its records in a deep state and writes new values into one
  const nodes = $state([
    { id: "a", label: "Heart", status: "draft", data: { count: 0 } },
  ]);
  const graphStyle: GraphStyle = {
    nodeRules: [
      {
        by: "status",
        values: { draft: { color: "#a16207" }, final: { color: "#15803d" } },
      },
      { by: "count", domain: [0, 10], range: { size: [6, 20] } },
    ],
  };
  export const publish = () => {
    nodes[0].status = "final";
    nodes[0].data.count = 10;
  };
</script>

<GraphView {nodes} edges={[]} label="Anatomy" {graphStyle} />
