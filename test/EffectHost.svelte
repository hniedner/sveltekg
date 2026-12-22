<script lang="ts">
  import { GraphView, type GraphNode } from "../src/lib/index.ts";

  // An application that calls the graph's methods from an effect
  const { nodes }: { nodes: GraphNode[] } = $props();
  let graph = $state<{
    relayout(): void;
    fit(): void;
    zoomIn(): void;
    zoomOut(): void;
    flyTo(id: string): void;
  }>();
  let runs = 0;
  $effect(() => {
    if (!graph) return;
    runs += 1;
    graph.relayout();
    graph.fit();
    graph.zoomIn();
    graph.zoomOut();
    graph.flyTo("a");
    document.title = `effect ran ${runs}`;
  });
</script>

<GraphView bind:this={graph} {nodes} edges={[]} label="Anatomy" />
