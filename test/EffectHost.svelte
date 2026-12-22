<script lang="ts">
  import { GraphView } from "../src/lib/index.ts";

  // An application that calls the graph's methods from an effect
  let graph = $state<{
    relayout(): void;
    fit(): void;
    zoomIn(): void;
    zoomOut(): void;
  }>();
  let runs = 0;
  $effect(() => {
    if (!graph) return;
    runs += 1;
    graph.relayout();
    graph.fit();
    graph.zoomIn();
    graph.zoomOut();
    document.title = `effect ran ${runs}`;
  });
</script>

<GraphView
  bind:this={graph}
  nodes={[{ id: "a", label: "Heart" }]}
  edges={[]}
  label="Anatomy"
/>
