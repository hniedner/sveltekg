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

  // What it has set itself since, as in a handler of its own
  let own = $state.raw<Partial<GraphViewProps<GraphNode>>>({});

  export const graph = () => view;
  export const set = (more: typeof own) => void (own = more);
</script>

<GraphView
  edges={[]}
  label="Anatomy"
  {...others}
  {nodes}
  {...own}
  bind:this={view}
>
  <GraphMinimap />
  <p>Words of its own</p>
</GraphView>
