<script lang="ts">
  import {
    GraphMinimap,
    GraphView,
    type GraphNode,
    type GraphViewProps,
  } from "../src/lib/index.ts";

  // An application that lays the overview map and words of its own over the drawing
  const {
    nodes,
    ...others
  }: { nodes: readonly GraphNode[] } & Partial<GraphViewProps<GraphNode>> =
    $props();
  let view = $state<ReturnType<typeof GraphView>>();

  export const graph = () => view;
</script>

<GraphView edges={[]} label="Anatomy" {...others} {nodes} bind:this={view}>
  <GraphMinimap />
  <p>Words of its own</p>
</GraphView>
