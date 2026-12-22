<script lang="ts">
  import {
    GraphView,
    type GraphViewMessages,
    type GraphNode,
  } from "../src/lib/index.ts";

  // An application whose predicate reads its own state
  const { messages }: { messages?: Partial<GraphViewMessages> } = $props();
  let hidden = $state<string>();
  const showNode = (node: GraphNode) => node.id !== hidden;
</script>

<button type="button" onclick={() => (hidden = "b")}>Hide the organ</button>
<button type="button" onclick={() => (hidden = undefined)}>Show all</button>
<GraphView
  nodes={[
    { id: "a", label: "Heart" },
    { id: "b", label: "Organ" },
    { id: "c", label: "Chest" },
  ]}
  edges={[
    { source: "a", target: "b", type: "is_a" },
    { source: "a", target: "c", type: "part_of" },
  ]}
  label="Anatomy"
  {messages}
  {showNode}
/>
