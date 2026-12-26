<script lang="ts">
  import type { GraphNode } from "../src/lib/index.ts";

  // Another page of an application, with no graph
  const { nodes }: { nodes: readonly GraphNode[] } = $props();
</script>

<p>Another page, about {nodes.length} nodes</p>
