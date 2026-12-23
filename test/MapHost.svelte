<script lang="ts">
  import { GraphMinimap, GraphView, type GraphNode } from "../src/lib/index.ts";

  // An application that lays the overview map and words of its own over the drawing
  const { nodes }: { nodes: GraphNode[] } = $props();
</script>

<GraphView {nodes} edges={[]} label="Anatomy">
  <GraphMinimap />
  <p>Words of its own</p>
</GraphView>
