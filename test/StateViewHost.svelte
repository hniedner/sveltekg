<script lang="ts">
  import { GraphView } from "../src/lib/index.ts";

  // An application that holds its nodes in a deep state and writes a new label into one
  const nodes = $state([{ id: "a", label: "Heart" }]);
  export const relabel = (label: string) => (nodes[0].label = label);
</script>

<GraphView {nodes} edges={[]} label="Anatomy" />
