<script lang="ts">
  import { GraphView } from "../src/lib/index.ts";

  // An application that holds what is hidden in its state, and changes the lists in place
  const hidden = $state({ node: [] as string[], edge: [] as string[] });
</script>

<button type="button" onclick={() => hidden.node.push("organ")}>
  Hide organs
</button>
<button type="button" onclick={() => hidden.node.splice(0)}>Show organs</button>
<button type="button" onclick={() => hidden.edge.push("part_of")}>
  Hide parts
</button>
<button type="button" onclick={() => hidden.edge.splice(0)}>Show parts</button>
<GraphView
  nodes={[
    { id: "a", label: "Heart", type: "organ" },
    { id: "b", label: "Chest", type: "region" },
    { id: "c", label: "Back", type: "region" },
  ]}
  edges={[
    { source: "a", target: "b", type: "is_in" },
    { source: "c", target: "b", type: "part_of" },
  ]}
  label="Anatomy"
  layout="grid"
  {hidden}
/>
