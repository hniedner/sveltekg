<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import * as kit from "../src/lib/index.ts";

  // An application that lays the overview map and words of its own over the drawing
  const { nodes }: { nodes: kit.GraphNode[] } = $props();
  // As the package is to be, whose types may not say so yet
  const Graph = kit.GraphView as unknown as Component<
    kit.GraphViewProps & { children?: Snippet }
  >;
  const { GraphMinimap } = kit as unknown as { GraphMinimap?: Component };
</script>

<Graph {nodes} edges={[]} label="Anatomy">
  {#if GraphMinimap}<GraphMinimap />{/if}
  <p>Words of its own</p>
</Graph>
